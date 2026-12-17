// A race car on the flat circuit, with arcade handling: it goes where you point it, and drifts when you
// brake in a corner (see step()).
//
// No physics engine: the car asks the Track for its surface and barriers, and the race resolves contacts
// between cars. A car is simulated on exactly one machine (its `authority`); everywhere else it is remote
// and follows the snapshots that machine sends, drawn INTERP_DELAY seconds in the past.
// Steering is -1 (right) .. 1 (left), matching yaw: a positive yaw rate turns left.
// Heading is the three.js rotation.y: forward is (-sin h, -cos h) on the (x, z) ground plane.

import {
	BOOST_ACCEL,
	BOOST_SPEED,
	BRAKE_ACCEL,
	CONTACT_OFFSET,
	CONTACT_RADIUS,
	CONTACT_TWIST,
	DRAG,
	DRIFT_ANGLE,
	DRIFT_RATE,
	DRIFT_SPEED,
	DRIFT_TURN,
	EFFECT_TIME,
	Effect,
	GEAR_TOP,
	GIANT_SIZE,
	GRIP_MARGIN,
	GRIP_RATE,
	HALF_WIDTH,
	IDLE_RPM,
	INTERP_DELAY,
	LAUNCH_ACCEL,
	LIFT_TURN,
	POWER,
	REDLINE,
	REEL_ACCEL,
	REVERSE_ACCEL,
	REVERSE_SPEED,
	ROLLING,
	SLIP_DRAG,
	SLIP_GRIP,
	SLIP_POWER,
	SLIP_SAFE,
	STATE_SIZE,
	SUBSTEPS,
	SURFACE_DRAG,
	SURFACE_GRIP,
	Surface,
	TURN_RESPONSE,
	WALL_FRICTION,
	WALL_PIVOT,
	cornerAccel,
	maxYawRate
} from './physics.ts';
import { clamp, lerp, lerpAngle, moveToward, rotateToward, smooth, wrap } from './math.ts';
import { Item } from './items.ts';
import type { Track } from './track.ts';

export const Driver = { PLAYER: 0, AI: 1, REMOTE: 2 } as const;
export type Driver = (typeof Driver)[keyof typeof Driver];

/** What the car tells whoever draws it. None of it feeds back into the simulation. */
export interface CarListener {
	impact(strength: number): void;
	scrape(): void;
}

type Snapshot = { time: number; state: Float32Array };

export class Car {
	driver: Driver;
	/** Position in the race's car list, the same on every machine. */
	readonly index: number;
	/** Peer that simulates this car. */
	authority: number;
	readonly name: string;
	readonly team: number;
	readonly track: Track;
	listener: CarListener | null = null;

	throttle = 0;
	brake = 0;
	steer = 0;
	/** Held on the grid until the lights go out. */
	locked = true;
	retired = false;
	/** Past the flag. */
	finished = false;

	x = 0;
	y = 0;
	heading = 0;
	velX = 0;
	velY = 0;
	yawRate = 0;
	rpm = IDLE_RPM;
	gear = 1;
	/** 0..1: drag saved by following another car. */
	slipstream = 0;
	/** Seconds without car contacts, after a respawn. */
	ghost = 0;

	/** The powerup in hand. Only known on the machine that simulates the car. */
	item: Item = Item.NONE;
	/** Seconds left of each Effect. */
	readonly effects = EFFECT_TIME.map(() => 0);
	/** The car this one's plunger is stuck to. */
	reelTo: Car | null = null;
	/** Seconds it can't slide again. */
	private safe = 0;

	trackIndex = -1;
	/** Metres from the start line. */
	trackS = 0;
	lateral = 0;
	surface: Surface = Surface.ASPHALT;
	/** Race distance in metres: grows across laps, negative on the grid behind the line. */
	distance = 0;

	private hasDistance = false;
	private drifting = false;
	/** 0..1: how far into (or out of) a drift. */
	private drift = 0;
	private snapshots: Snapshot[] = []; // oldest first
	private clockOffset = Infinity;

	constructor(
		track: Track,
		index: number,
		name: string,
		team: number,
		driver: Driver,
		authority: number
	) {
		this.track = track;
		this.index = index;
		this.name = name;
		this.team = team;
		this.driver = driver;
		this.authority = authority;
	}

	get isLocal(): boolean {
		return this.driver !== Driver.REMOTE;
	}
	get fwdX(): number {
		return -Math.sin(this.heading);
	}
	get fwdY(): number {
		return -Math.cos(this.heading);
	}
	get leftX(): number {
		return -Math.cos(this.heading);
	}
	get leftY(): number {
		return Math.sin(this.heading);
	}
	speed(): number {
		return Math.hypot(this.velX, this.velY);
	}
	forwardSpeed(): number {
		return this.velX * this.fwdX + this.velY * this.fwdY;
	}
	sideSpeed(): number {
		return this.velX * this.leftX + this.velY * this.leftY;
	}

	has(effect: Effect): boolean {
		return this.effects[effect]! > 0;
	}
	get size(): number {
		return this.has(Effect.GIANT) ? GIANT_SIZE : 1;
	}
	/** Other cars drive right through it. */
	get untouchable(): boolean {
		return this.retired || this.ghost > 0 || this.has(Effect.AIR);
	}

	/** Slide for a moment, unless something saves the car from it. Says whether it slides. */
	slip(seconds = EFFECT_TIME[Effect.SLIP]!): boolean {
		if (this.safe > 0 || this.ghost > 0 || this.has(Effect.AIR) || this.has(Effect.GIANT))
			return false;
		const saved = this.has(Effect.BUBBLE);
		if (saved) this.effects[Effect.BUBBLE] = 0;
		else this.effects[Effect.SLIP] = seconds;
		this.safe = SLIP_SAFE + (saved ? 0 : seconds);
		return !saved;
	}

	/** Place the car (grid slot or respawn) at rest. */
	place(x: number, y: number, dirX: number, dirY: number): void {
		this.x = x;
		this.y = y;
		this.heading = Math.atan2(-dirX, -dirY);
		this.velX = this.velY = this.yawRate = this.drift = 0;
		this.drifting = false;
		this.effects.fill(0);
		this.reelTo = null;
		this.trackIndex = this.track.locate(x, y);
		this.updateTrackPosition();
	}

	/** Back on the track at the current distance, pointing the right way, with a moment of ghosting. */
	respawn(): void {
		const t = this.track;
		const s = this.trackS;
		const p = t.pointAt(s, clamp(this.lateral, -t.halfWidth + 2, t.halfWidth - 2));
		const d = t.tangentAt(s);
		this.place(p.x, p.y, d.x, d.y);
		this.ghost = 2.5;
	}

	// --- Simulation (local cars) ------------------------------------------------

	simulate(dt: number): void {
		this.ghost = Math.max(this.ghost - dt, 0);
		this.safe = Math.max(this.safe - dt, 0);
		for (let e = 0; e < this.effects.length; e++)
			this.effects[e] = Math.max(this.effects[e]! - dt, 0);
		const h = dt / SUBSTEPS;
		for (let k = 0; k < SUBSTEPS; k++) {
			this.step(h);
			this.updateTrackPosition();
		}
		this.hitWalls(dt);
		this.updateEngine(dt);
	}

	private step(h: number): void {
		let vx = this.forwardSpeed();
		let vy = this.sideSpeed();
		const avx = Math.abs(vx);

		const boost = this.has(Effect.BOOST);
		const slipping = this.has(Effect.SLIP);

		// Grip and drag from the surface under each side of the car. Some powerups drive over anything.
		const flying = boost || this.has(Effect.AIR) || this.has(Effect.GIANT);
		let grip = 0;
		let dragLin = 0;
		let dragConst = 0;
		for (const side of [-0.9, 0.9]) {
			const surf = flying
				? Surface.ASPHALT
				: this.track.surfaceAt(this.trackIndex, this.lateral + side);
			grip += SURFACE_GRIP[surf]! * 0.5;
			const d = SURFACE_DRAG[surf]!;
			dragLin += d[0] * 0.5;
			dragConst += d[1] * 0.5;
		}
		if (slipping) grip *= SLIP_GRIP;

		// Brake in a corner to start a drift. It holds while you steer, and straightening up ends it.
		const turning = Math.abs(this.steer);
		if (this.brake > 0.2 && turning > 0.4 && vx > DRIFT_SPEED) this.drifting = true;
		else if (turning < 0.2 || vx < DRIFT_SPEED * 0.7) this.drifting = false;
		this.drift = moveToward(this.drift, this.drifting ? 1 : 0, h * (this.drifting ? 8 : 3.5));
		const drift = this.drift;

		// Forward: engine, brakes (which mostly steer the car in a drift), reverse, drag.
		let accel = 0;
		let braking = 0;
		if (this.locked) {
			braking = BRAKE_ACCEL; // on the grid the brakes hold the car
		} else if (this.brake > 0.05 && this.throttle < 0.05 && vx < 1) {
			accel = vx > -REVERSE_SPEED ? -this.brake * REVERSE_ACCEL : 0;
		} else {
			accel = this.throttle * Math.min(POWER / Math.max(vx, 8), LAUNCH_ACCEL) * Math.sqrt(grip);
			braking = this.brake * BRAKE_ACCEL * grip * (1 - 0.6 * drift);
			if (slipping) accel = accel * SLIP_POWER - SLIP_DRAG * clamp(vx / 20, 0, 1);
			else if (vx < BOOST_SPEED && this.brake < 0.2)
				accel += boost ? BOOST_ACCEL : this.has(Effect.REEL) ? REEL_ACCEL : 0;
		}
		accel -= DRAG * (1 - 0.35 * this.slipstream) * vx * avx;
		accel -= dragLin * vx + (ROLLING * (1 - this.throttle) + dragConst) * clamp(vx * 0.5, -1, 1);
		vx += accel * h;
		vx = moveToward(vx, 0, braking * h);

		// Turning: the car follows the steering almost at once. The further a drift is round, the less more
		// steering adds, so it can't spin.
		const slide = avx > 3 ? Math.atan2(-vy, avx) * Math.sign(this.steer) : 0;
		const lift = 1 + LIFT_TURN * (1 - this.throttle);
		const more = 1 + (DRIFT_TURN - 1) * drift;
		const room = clamp((DRIFT_ANGLE - slide) / DRIFT_ANGLE, 0, 1);
		const turn = this.steer * maxYawRate(avx) * grip * lerp(lift, more * room, drift);
		this.yawRate += (turn * Math.sign(vx) - this.yawRate) * smooth(TURN_RESPONSE, h);

		// Sideways: grip swings the motion round to where the nose points.
		const turned = this.yawRate * h;
		const sideways = vy - vx * turned;
		vx += vy * turned;
		const hold = cornerAccel(avx) * grip * GRIP_MARGIN;
		const rate = lerp(GRIP_RATE * grip, DRIFT_RATE, drift);
		const caught = sideways * smooth(rate, h);
		vy = sideways - clamp(caught, -hold * h, hold * h);

		this.heading = wrap(this.heading + turned, -Math.PI, Math.PI);
		this.velX = this.fwdX * vx + this.leftX * vy;
		this.velY = this.fwdY * vx + this.leftY * vy;
		this.x += this.velX * h;
		this.y += this.velY * h;
	}

	private updateTrackPosition(): void {
		const t = this.track;
		this.trackIndex = t.locate(this.x, this.y, this.trackIndex);
		this.lateral = t.lateral(this.x, this.y, this.trackIndex);
		const s = t.distanceAlong(this.x, this.y, this.trackIndex);
		if (this.hasDistance) {
			this.distance += wrap(s - this.trackS, -t.length * 0.5, t.length * 0.5);
		} else {
			this.distance = s > t.length * 0.5 ? s - t.length : s;
			this.hasDistance = true;
		}
		this.trackS = s;
		this.surface = t.surfaceAt(this.trackIndex, this.lateral);
	}

	private hitWalls(dt: number): void {
		const t = this.track;
		const i = this.trackIndex;
		const nx = t.lx[i]!;
		const ny = t.ly[i]!;
		const limitLeft = t.wallLeft[i]! - HALF_WIDTH - 0.3;
		const limitRight = t.wallRight[i]! - HALF_WIDTH - 0.3;
		let into: number;
		let towardX = nx;
		let towardY = ny;
		if (this.lateral > limitLeft) {
			const d = this.lateral - limitLeft;
			this.x -= nx * d;
			this.y -= ny * d;
			into = this.velX * nx + this.velY * ny;
		} else if (this.lateral < -limitRight) {
			const d = -limitRight - this.lateral;
			this.x += nx * d;
			this.y += ny * d;
			towardX = -nx;
			towardY = -ny;
			into = -(this.velX * nx + this.velY * ny);
		} else {
			return;
		}
		this.lateral = t.lateral(this.x, this.y, i);
		this.pivotOffWall(towardX, towardY, dt);
		if (into <= 0) return;
		// Stop the motion into the barrier (bouncing back off a real hit) and scrape speed along it in
		// proportion, so a car leaning on the wall can still drive away along it.
		const hit = into > 2;
		const k = into * (hit ? 1.3 : 1);
		this.velX -= towardX * k;
		this.velY -= towardY * k;
		const dot = this.velX * towardX + this.velY * towardY;
		const alongX = this.velX - towardX * dot;
		const alongY = this.velY - towardY * dot;
		const alongLen = Math.hypot(alongX, alongY);
		const cut = Math.min(alongLen, into * WALL_FRICTION);
		if (alongLen > 1e-6) {
			this.velX -= (alongX / alongLen) * cut;
			this.velY -= (alongY / alongLen) * cut;
		}
		this.listener?.scrape();
		if (hit) {
			this.yawRate *= 0.5;
			this.listener?.impact(into);
		}
	}

	/**
	 * A car nosed into a barrier turns until it runs along it, so a brush with a wall costs speed, not the
	 * race.
	 */
	private pivotOffWall(towardX: number, towardY: number, dt: number): void {
		const fx = this.fwdX;
		const fy = this.fwdY;
		if (fx * towardX + fy * towardY < 0.02 || this.forwardSpeed() < -0.5) return;
		let ax = -towardY;
		let ay = towardX;
		if (ax * fx + ay * fy < 0) {
			ax = -ax;
			ay = -ay;
		}
		this.heading = rotateToward(this.heading, Math.atan2(-ax, -ay), WALL_PIVOT * dt);
	}

	/** Contact between two cars: two circles each. Only cars simulated here move, and a giant barely does. */
	static collide(a: Car, b: Car): void {
		const reach = CONTACT_RADIUS * (a.size + b.size);
		const weigh = (car: Car, other: Car): number =>
			car.size > other.size ? 0.1 : car.size < other.size ? 1.6 : 1;
		const [wa, wb] = [weigh(a, b), weigh(b, a)];
		const half = a.isLocal && b.isLocal ? 0.5 : 1;
		for (let oa = CONTACT_OFFSET * a.size, i = 0; i < 2; i++, oa = -oa) {
			for (let ob = CONTACT_OFFSET * b.size, k = 0; k < 2; k++, ob = -ob) {
				const cax = a.x + a.fwdX * oa;
				const cay = a.y + a.fwdY * oa;
				const cbx = b.x + b.fwdX * ob;
				const cby = b.y + b.fwdY * ob;
				const gx = cax - cbx;
				const gy = cay - cby;
				const dist = Math.hypot(gx, gy);
				if (dist >= reach || dist < 1e-4) continue;
				const nx = gx / dist;
				const ny = gy / dist;
				const depth = (reach - dist) * half;
				const closing = (a.velX - b.velX) * nx + (a.velY - b.velY) * ny;
				const j = closing < 0 ? -1.3 * closing * 0.5 : 0;
				if (a.isLocal) a.push(nx * wa, ny * wa, depth, j, cax - a.x, cay - a.y);
				if (b.isLocal) b.push(-nx * wb, -ny * wb, depth, j, cbx - b.x, cby - b.y);
				if (closing < -3) {
					a.listener?.impact(-closing);
					b.listener?.impact(-closing);
				}
			}
		}
	}

	/** Move `out` metres along (nx, ny) with a knock of `j` m/s, at (armX, armY) from the middle. */
	private push(nx: number, ny: number, out: number, j: number, armX: number, armY: number): void {
		this.x += nx * out;
		this.y += ny * out;
		const ix = nx * j;
		const iy = ny * j;
		this.velX += ix;
		this.velY += iy;
		// A knock at the nose or tail turns the car a little; the steering takes over again at once.
		this.yawRate += (armY * ix - armX * iy) * CONTACT_TWIST;
	}

	updateEngine(dt: number): void {
		const vx = Math.abs(this.forwardSpeed());
		if (this.gear < GEAR_TOP.length - 1 && vx > GEAR_TOP[this.gear]! * 0.97) this.gear++;
		else if (this.gear > 1 && vx < GEAR_TOP[this.gear - 1]! * 0.72) this.gear--;
		let target = IDLE_RPM + (REDLINE - IDLE_RPM) * clamp(vx / GEAR_TOP[this.gear]!, 0, 1);
		if (this.locked || vx < 3) target = lerp(IDLE_RPM, REDLINE * 0.85, this.throttle); // revving on the grid
		this.rpm = lerp(this.rpm, target, smooth(14, dt));
	}

	// --- Network (remote cars) --------------------------------------------------

	snapshot(out: Float32Array = new Float32Array(STATE_SIZE), at = 0): Float32Array {
		out[at] = this.x;
		out[at + 1] = this.y;
		out[at + 2] = this.heading;
		out[at + 3] = this.velX;
		out[at + 4] = this.velY;
		out[at + 5] = this.yawRate;
		out[at + 6] = this.steer;
		out[at + 7] = this.throttle;
		out[at + 8] = this.distance;
		let on = 0;
		for (let e = 0; e < this.effects.length; e++) if (this.effects[e]! > 0) on |= 1 << e;
		out[at + 9] = on;
		return out;
	}

	get bufferedSnapshots(): number {
		return this.snapshots.length;
	}

	/** `now` is this machine's clock in seconds, `remoteTime` the sender's. */
	pushSnapshot(now: number, remoteTime: number, state: Float32Array): void {
		// Track the smallest (local - remote) clock difference seen: it is the fastest delivery, so
		// remote time + offset is when a snapshot "should" have arrived. Creep up slowly for clock drift.
		const offset = now - remoteTime;
		this.clockOffset =
			offset < this.clockOffset
				? offset
				: this.clockOffset + Math.min(offset - this.clockOffset, 0.0005);
		const last = this.snapshots[this.snapshots.length - 1];
		if (last && remoteTime <= last.time) return;
		this.snapshots.push({ time: remoteTime, state });
		if (this.snapshots.length > 32) this.snapshots.shift();
	}

	followSnapshots(now: number, dt: number): void {
		const snaps = this.snapshots;
		if (snaps.length === 0) return;
		const renderTime = now - this.clockOffset - INTERP_DELAY;
		while (snaps.length > 2 && snaps[1]!.time <= renderTime) snaps.shift();
		const a = snaps[0]!;
		const b = snaps[1];
		const sa = a.state;
		let on: number;
		if (b && renderTime >= a.time) {
			const sb = b.state;
			const t = clamp((renderTime - a.time) / Math.max(b.time - a.time, 1e-4), 0, 1);
			if (t >= 1) {
				this.extrapolate(sb, Math.min(renderTime - b.time, 0.25));
				on = sb[9]!;
			} else {
				this.x = lerp(sa[0]!, sb[0]!, t);
				this.y = lerp(sa[1]!, sb[1]!, t);
				this.heading = lerpAngle(sa[2]!, sb[2]!, t);
				this.velX = lerp(sa[3]!, sb[3]!, t);
				this.velY = lerp(sa[4]!, sb[4]!, t);
				this.yawRate = lerp(sa[5]!, sb[5]!, t);
				this.steer = lerp(sa[6]!, sb[6]!, t);
				this.throttle = lerp(sa[7]!, sb[7]!, t);
				this.distance = lerp(sa[8]!, sb[8]!, t);
				on = sa[9]!;
			}
		} else {
			this.extrapolate(sa, clamp(renderTime - a.time, 0, 0.25));
			on = sa[9]!;
		}
		// Its own machine says when an effect starts and ends. In between, count down along with it.
		for (let e = 0; e < this.effects.length; e++) {
			const left = this.effects[e]!;
			this.effects[e] = !((on >> e) & 1)
				? 0
				: left > 0
					? Math.max(left - dt, 1e-3)
					: EFFECT_TIME[e]!;
		}
		const tr = this.track;
		this.trackIndex = tr.locate(this.x, this.y, this.trackIndex);
		this.lateral = tr.lateral(this.x, this.y, this.trackIndex);
		this.trackS = tr.distanceAlong(this.x, this.y, this.trackIndex);
		this.surface = tr.surfaceAt(this.trackIndex, this.lateral);
		this.updateEngine(dt);
	}

	private extrapolate(s: Float32Array, dt: number): void {
		this.velX = s[3]!;
		this.velY = s[4]!;
		this.x = s[0]! + this.velX * dt;
		this.y = s[1]! + this.velY * dt;
		this.heading = s[2]! + s[5]! * dt;
		this.yawRate = s[5]!;
		this.steer = s[6]!;
		this.throttle = s[7]!;
		this.distance = s[8]! + this.speed() * dt;
	}
}
