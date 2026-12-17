// Draws every car: a bouncy chassis on soft springs, a bobble-headed driver with eyes, a whippy antenna,
// smoke, sparks and backfires. It reads the simulated state and never writes it, so every machine can
// animate every car its own way.
//
// All cars share one InstancedMesh per model part, so a full grid costs the same draw calls as one car.
// Springs run in the sim's fixed tick; poses are interpolated between ticks when drawn.

import * as THREE from 'three';
import { hex, teamColors } from '#lib/sim/config.ts';
import {
	Effect,
	EFFECT_TIME,
	Surface,
	TOP_SPEED,
	isOffRoad,
	wheelAngle
} from '#lib/sim/physics.ts';
import { TAU, clamp, lerp, lerpAngle, rand, smooth } from '#lib/sim/math.ts';
import type { Car, CarListener } from '#lib/sim/car.ts';
import { instances, paint, shared } from './materials.ts';
import type { ParticleKind, Particles } from './particles.ts';

const WHEEL_RADII = [0.46, 0.46, 0.56, 0.56]; // FL, FR, RL, RR: cartoon balloon tyres
/** Chassis springs (heave m, pitch rad, roll rad) in rad/s: lively, but settled after a bounce or so. */
const SPRING = [2.2 * TAU, 1.7 * TAU, 1.5 * TAU] as const;
const SPRING_DAMPING = 0.45;
const HEAD_DAMPING = 0.3;
const WHIP_DAMPING = 0.125;
/** Height the body pitches, rolls and squashes about. */
const CHASSIS_PIVOT = 0.55;
const HEAD_SPRING = TAU * 2.6;
const WHIP_SPRING = TAU * 2.1;
const FLAME_TIME = 0.16;
/** How high a spring hops the car, in metres. */
const HOP_HEIGHT = 2.4;
const LABEL_RANGE = 80;
/** Metres over which they fade out, so a distant pack isn't a smear of names. */
const LABEL_FADE = 35;
const WHEELS = ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR'];
/** Too small or too bright to cast a shadow. */
const NO_SHADOW = new Set(['Eyes', 'Pupils', 'Flame']);
/** Emitted per second while on. */
const RATE = { dust: 24, smoke: 22, sparks: 70, boost: 64, slip: 26 };
type Rate = keyof typeof RATE;

/** A spring's acceleration at `x` moving at `v`. `w` is how fast it is in rad/s; `damping` of 1 stops dead. */
const spring = (x: number, v: number, target: number, w: number, damping: number): number =>
	(target - x) * w * w - v * w * 2 * damping;

/** One car's animation state and its part hierarchy. The parts are only used for their matrices. */
export class CarAnim implements CarListener {
	readonly car: Car;
	/** Interpolated pose, as last drawn. */
	x = 0;
	z = 0;
	/** How far off the ground a spring has the car, in metres. */
	y = 0;
	heading = 0;
	visible = true;
	onImpact: ((strength: number) => void) | null = null;

	readonly parts = new Map<string, THREE.Object3D>();
	private readonly root = new THREE.Object3D();
	private readonly chassis = new THREE.Object3D();
	private readonly head: THREE.Object3D;
	private readonly eyes: THREE.Object3D;
	private readonly pupils: THREE.Object3D;
	private readonly antenna: THREE.Object3D;
	private readonly flame: THREE.Object3D;
	private readonly wheels: THREE.Object3D[];
	private readonly pupilRest = new THREE.Vector3();
	private readonly wheelRest: number[];

	private prevX = 0;
	private prevZ = 0;
	private prevHeading = 0;
	private lastVX = 0;
	private lastVY = 0;
	private accF = 0; // smoothed forward and leftward acceleration
	private accL = 0;
	private readonly sway = [0, 0, 0]; // heave, pitch, roll
	private readonly prevSway = [0, 0, 0];
	private readonly swayV = [0, 0, 0];
	private nod = 0;
	private lean = 0;
	private nodV = 0;
	private leanV = 0;
	private whipX = 0;
	private whipZ = 0;
	private whipXV = 0;
	private whipZV = 0;
	private look = 0;
	private clock = Math.random() * 100;
	private blink = rand(0.5, 4);
	private surprise = 0;
	private dizzy = 0;
	private backfire = 0;
	private backfireSize = 1;
	private sparking = 0;
	private bump = 0;
	private hop = 0;
	private lastGear = 1;
	private lastThrottle = 0;
	/** What the powerups were doing last tick, to notice when one starts or ends. */
	private airborne = false;
	private bubble = false;
	private readonly spin = [0, 0, 0, 0];
	private readonly owed: Record<Rate, number> = { dust: 0, smoke: 0, sparks: 0, boost: 0, slip: 0 };

	constructor(car: Car, model: THREE.Object3D) {
		this.car = car;
		car.listener = this;
		this.root.rotation.order = 'YXZ';
		this.root.add(this.chassis);
		this.chassis.rotation.order = 'YXZ';
		this.chassis.position.y = CHASSIS_PIVOT;
		// Same places as in the model, re-parented: eyes on the head, head and body on the chassis.
		const rest = (name: string) => model.getObjectByName(name)!.position;
		const add = (name: string, parent: THREE.Object3D, origin: THREE.Vector3) => {
			const node = new THREE.Object3D();
			node.rotation.order = 'YXZ';
			node.position.copy(rest(name)).sub(origin);
			parent.add(node);
			this.parts.set(name, node);
			return node;
		};
		const pivot = new THREE.Vector3(0, CHASSIS_PIVOT, 0);
		add('Body', this.chassis, pivot);
		this.head = add('Driver', this.chassis, pivot);
		this.antenna = add('Antenna', this.chassis, pivot);
		this.flame = add('Flame', this.chassis, pivot);
		this.eyes = add('Eyes', this.head, rest('Driver'));
		this.pupils = add('Pupils', this.eyes, rest('Eyes'));
		this.pupilRest.copy(this.pupils.position);
		this.wheels = WHEELS.map((name) => add(name, this.root, new THREE.Vector3()));
		this.wheelRest = this.wheels.map((w) => w.position.y);
		this.snap();
	}

	/** Forget the previous pose, after the car was moved rather than driven. */
	snap(): void {
		this.x = this.prevX = this.car.x;
		this.z = this.prevZ = this.car.y;
		this.heading = this.prevHeading = this.car.heading;
	}

	impact(strength: number): void {
		// Squash, a jolt, sparks, and wide (or, after a big one, spinning) eyes.
		this.swayV[0]! -= strength * 0.035;
		this.swayV[1]! += rand(-1, 1) * strength * 0.03;
		this.swayV[2]! += rand(-1, 1) * strength * 0.04;
		this.nodV += rand(-1, 1) * strength * 0.25;
		this.leanV += rand(-1, 1) * strength * 0.25;
		this.sparking = Math.max(this.sparking, 0.12);
		this.surprise = 0.6;
		if (strength > 9) this.dizzy = 1.6;
		this.onImpact?.(strength);
	}

	scrape(): void {
		this.sparking = Math.max(this.sparking, 0.06);
	}

	/** Remember where the car was, before the sim moves it. */
	beforeTick(): void {
		this.prevX = this.car.x;
		this.prevZ = this.car.y;
		this.prevHeading = this.car.heading;
		for (let k = 0; k < 3; k++) this.prevSway[k] = this.sway[k]!;
	}

	tick(dt: number, particles: Particles): void {
		const car = this.car;
		if (car.retired) return;
		if (Math.hypot(car.x - this.prevX, car.y - this.prevZ) > 5) this.snap(); // teleported
		this.clock += dt;
		const vx = car.forwardSpeed();
		const spd = car.speed();
		for (let k = 0; k < 4; k++) this.spin[k] = (this.spin[k]! - (vx / WHEEL_RADII[k]!) * dt) % TAU;

		const ax = (car.velX - this.lastVX) / dt;
		const ay = (car.velY - this.lastVY) / dt;
		this.lastVX = car.velX;
		this.lastVY = car.velY;
		const s = smooth(12, dt);
		this.accF = lerp(this.accF, ax * car.fwdX + ay * car.fwdY, s);
		this.accL = lerp(this.accL, ax * car.leftX + ay * car.leftY, s);
		this.bounce(dt, spd, vx);
		this.animateDriver(dt, spd);
		this.effects(dt, spd, vx, particles);
		// A bubble popping, and a spring coming back down, leave a puff behind.
		const air = car.has(Effect.AIR);
		const bubble = car.has(Effect.BUBBLE);
		if (this.bubble && !bubble) this.popBubble(particles);
		if (this.airborne && !air) this.land(particles);
		this.bubble = bubble;
		this.airborne = air;
	}

	private popBubble(particles: Particles): void {
		const car = this.car;
		const r = 1.1 * car.size;
		for (let k = 0; k < 8; k++) {
			const a = (k / 8) * TAU + this.clock;
			particles.emit(
				'smoke',
				car.x + Math.cos(a) * r,
				(1.0 + Math.sin(a * 2) * 0.4) * car.size + this.y,
				car.y + Math.sin(a) * r,
				Math.cos(a),
				0.4,
				Math.sin(a)
			);
		}
	}

	private land(particles: Particles): void {
		this.swayV[0]! -= 1.8; // squash as it lands
		const car = this.car;
		for (let k = 0; k < 8; k++) {
			const a = (k / 8) * TAU;
			particles.emit(
				'smoke',
				car.x + Math.cos(a) * 1.1 * car.size,
				0.25,
				car.y + Math.sin(a) * 1.1 * car.size,
				Math.cos(a),
				0.2,
				Math.sin(a)
			);
		}
	}

	/**
	 * The chassis on soft springs: it squats and rears under power, dives under braking, leans out of
	 * corners, rattles over kerbs and squashes when it lands.
	 */
	private bounce(dt: number, spd: number, vx: number): void {
		const car = this.car;
		const avx = Math.abs(vx);
		const flying = car.has(Effect.BOOST) || car.has(Effect.AIR) || car.has(Effect.GIANT);
		let heave = -0.05 * clamp(spd / TOP_SPEED, 0, 1); // downforce squat
		let pitch = clamp(this.accF * 0.004, -0.09, 0.09);
		let roll = clamp(-this.accL * 0.003, -0.1, 0.1);
		if (car.has(Effect.SLIP)) {
			// A slide is a wobble: the body rocks and the nose bobs like a wet dog.
			heave += Math.sin(this.clock * 19) * 0.035;
			pitch += Math.sin(this.clock * 17) * 0.03;
			roll += Math.sin(this.clock * 21) * 0.075;
		}
		if (car.locked || avx < 2) {
			// Revving on the spot shakes the whole car.
			const rev = car.throttle * (car.locked ? 0.6 : 0.3);
			heave += Math.sin(this.clock * 47) * 0.012 * rev;
			pitch += Math.sin(this.clock * 31) * 0.01 * rev;
			roll += Math.sin(this.clock * 39) * 0.03 * rev;
		}
		const onKerb = car.surface === Surface.KERB;
		const v = this.swayV;
		if (!flying && car.surface !== Surface.ASPHALT && avx > 4) {
			// A kick every kerb stripe (or every bump in the grass), on the side that's off the road.
			this.bump += avx * dt;
			const spacing = onKerb ? 4 : 2.5;
			if (this.bump > spacing) {
				this.bump %= spacing;
				const kick = clamp(avx / 30, 0.3, 1) * (onKerb ? 1 : rand(0.4, 1));
				v[0]! += 0.2 * kick;
				v[1]! += rand(-0.12, 0.12) * kick;
				v[2]! += Math.sign(car.lateral) * 0.2 * kick;
			}
		}
		if (car.finished) {
			// Past the flag: hops for joy.
			this.hop -= dt;
			if (this.hop <= 0 && spd < 30) {
				this.hop = rand(0.6, 0.9);
				v[0]! += 1.4;
				v[1]! += rand(-0.6, 0.6);
				v[2]! += rand(-0.8, 0.8);
			}
		}
		const target = [heave, pitch, roll];
		for (let k = 0; k < 3; k++) {
			v[k]! += spring(this.sway[k]!, v[k]!, target[k]!, SPRING[k]!, SPRING_DAMPING) * dt;
			this.sway[k]! += v[k]! * dt;
		}
		this.sway[0] = clamp(this.sway[0]!, -0.2, 0.45);
		this.sway[1] = clamp(this.sway[1]!, -0.3, 0.35);
		this.sway[2] = clamp(this.sway[2]!, -0.3, 0.3);
	}

	/** The driver leans, nods, looks into the turn and blinks; the antenna wobbles. */
	private animateDriver(dt: number, spd: number): void {
		const car = this.car;
		const v = this.swayV;
		let nod = clamp(this.accF * 0.01, -0.3, 0.2) - v[1]! * 0.1;
		const lean = clamp(-this.accL * 0.009, -0.35, 0.35) - v[2]! * 0.12;
		if (car.finished) nod += Math.sin(this.clock * 9) * 0.25;
		this.nodV += spring(this.nod, this.nodV, nod, HEAD_SPRING, HEAD_DAMPING) * dt;
		this.leanV += spring(this.lean, this.leanV, lean, HEAD_SPRING, HEAD_DAMPING) * dt;
		this.nod = clamp(this.nod + this.nodV * dt, -0.6, 0.6);
		this.lean = clamp(this.lean + this.leanV * dt, -0.6, 0.6);
		this.look = lerp(this.look, car.steer * 0.45, smooth(6, dt));

		this.blink -= dt;
		if (this.blink < -0.12) this.blink = Math.random() < 0.85 ? rand(1.5, 5) : 0.15; // some double blinks
		this.surprise = Math.max(this.surprise - dt, 0);
		this.dizzy = Math.max(this.dizzy - dt, 0);

		// The antenna leans back with speed, swings with every push and wobbles on its own.
		const tx = clamp(this.accF * 0.015 + spd * 0.006, -0.7, 0.8) - v[1]! * 0.4;
		const tz = clamp(-this.accL * 0.015, -0.6, 0.6) - v[2]! * 0.4;
		this.whipXV += spring(this.whipX, this.whipXV, tx, WHIP_SPRING, WHIP_DAMPING) * dt;
		this.whipZV += spring(this.whipZ, this.whipZV, tz, WHIP_SPRING, WHIP_DAMPING) * dt;
		this.whipX += this.whipXV * dt;
		this.whipZ += this.whipZV * dt;
	}

	private effects(dt: number, spd: number, vx: number, particles: Particles): void {
		const car = this.car;
		const avx = Math.abs(vx);
		// Backfire: a pop of flame on every upshift and when the throttle snaps shut at high revs.
		if (car.gear > this.lastGear) {
			this.pop(rand(0.8, 1.2));
			this.swayV[1]! -= 0.15; // the shift kicks the nose
		} else if (this.lastThrottle > 0.7 && car.throttle < 0.2 && car.rpm > 8000)
			this.pop(rand(1, 1.5));
		else if (car.locked && car.throttle > 0.9 && Math.random() < dt * 1.5) this.pop(rand(0.6, 1));
		this.lastGear = car.gear;
		this.lastThrottle = car.throttle;
		this.backfire = Math.max(this.backfire - dt, 0);

		const boost = car.has(Effect.BOOST);
		const slip = car.has(Effect.SLIP);
		const flying = boost || car.has(Effect.AIR) || car.has(Effect.GIANT);
		const offTrack = isOffRoad(car.surface);
		// Tyre smoke: sliding sideways, spinning the rears off the line, or a burnout on the grid.
		const wheelspin = car.throttle > 0.9 && avx < 14 && this.accF > 5;
		const smoking =
			(!offTrack && spd > 8 && Math.abs(car.sideSpeed()) > spd * 0.14) ||
			wheelspin ||
			(car.locked && car.throttle > 0.95);
		this.sparking = Math.max(this.sparking - dt, 0);
		this.emit('dust', 'dust', offTrack && avx > 6 && !flying, dt, particles, 0.3, 0.3, 1.8, 1);
		this.emit('smoke', 'smoke', smoking, dt, particles, 0.9, 0.3, 1.5, 0.6);
		this.emit('sparks', 'sparks', this.sparking > 0, dt, particles, 0.6, 0.4, 0, 0);
		// Boost: a jet of embers out of the exhausts. A slide: smoke off the tyres.
		this.emit('sparks', 'boost', boost && spd > 4, dt, particles, 0.55, 0.5, 2.0, 5);
		this.emit(
			'smoke',
			'slip',
			slip && spd > 8 && !car.has(Effect.AIR),
			dt,
			particles,
			0.85,
			0.25,
			1.3,
			0.5
		);
	}

	/**
	 * Emit into the `pool` of particles at `RATE[key]` per second while `on`. Spread over `wide` metres
	 * either side, `back` metres behind the car, heading up and `lean` backwards.
	 */
	private emit(
		pool: ParticleKind,
		key: Rate,
		on: boolean,
		dt: number,
		particles: Particles,
		wide: number,
		height: number,
		back: number,
		lean: number
	): void {
		if (!on) return void (this.owed[key] = 0);
		const car = this.car;
		const l = Math.hypot(1, lean);
		this.owed[key] += RATE[key] * dt;
		while (this.owed[key] >= 1) {
			this.owed[key]--;
			const side = rand(-wide, wide);
			const x = car.x - car.fwdX * back + car.leftX * side;
			const z = car.y - car.fwdY * back + car.leftY * side;
			particles.emit(pool, x, height, z, (-car.fwdX * lean) / l, 1 / l, (-car.fwdY * lean) / l);
		}
	}

	private pop(size: number): void {
		this.backfire = FLAME_TIME;
		this.backfireSize = size;
	}

	/** Pose every part for drawing, `alpha` of the way from the previous tick to the current one. */
	pose(alpha: number, hideDriver: boolean): void {
		const car = this.car;
		this.x = lerp(this.prevX, car.x, alpha);
		this.z = lerp(this.prevZ, car.y, alpha);
		this.heading = lerpAngle(this.prevHeading, car.heading, alpha);
		this.visible = !car.retired && (car.ghost <= 0 || car.ghost % 0.25 < 0.17);
		if (!this.visible) {
			this.y = 0;
			return;
		}
		const spd = car.speed();
		const vx = car.forwardSpeed();
		// A spring hops the whole car in an arc: up off the ground and down again.
		const air = car.effects[Effect.AIR]!;
		const hop = air > 0 ? Math.sin(Math.PI * clamp(1 - air / EFFECT_TIME[Effect.AIR]!, 0, 1)) : 0;
		this.y = hop * HOP_HEIGHT;
		this.root.position.set(this.x, this.y, this.z);
		this.root.rotation.y = this.heading;
		this.root.scale.setScalar(car.size); // a giant is a big car

		// Squash when it sits down, stretch when it springs up, and a touch longer at speed.
		const heave = lerp(this.prevSway[0]!, this.sway[0]!, alpha);
		const stretch = clamp(1 + heave * 1.4, 0.88, 1.15);
		const thin = 1 / Math.sqrt(stretch);
		this.chassis.position.y = CHASSIS_PIVOT + Math.max(heave, -0.12);
		this.chassis.rotation.x = lerp(this.prevSway[1]!, this.sway[1]!, alpha);
		this.chassis.rotation.z = lerp(this.prevSway[2]!, this.sway[2]!, alpha);
		this.chassis.scale.set(thin, stretch, thin * (1 + 0.06 * clamp(spd / TOP_SPEED, 0, 1)));

		const { head, flame } = this;
		head.rotation.set(this.nod, this.look, this.lean);
		// A squash pushes the head out.
		head.scale.setScalar(hideDriver ? 0 : 1 + Math.max(-heave, 0) * 0.6);

		// Eyes: blink now and then, widen on a hit, narrow at full speed, roll round after a big crash.
		let open = this.blink < 0 ? 0.12 : 1;
		open *= lerp(1, 0.6, clamp((spd - 60) / 30, 0, 1));
		if (car.finished && this.clock % 1.6 < 1.2) open = 0.35; // happy squint
		let wide = 1 + this.surprise * 0.5;
		if (this.airborne) wide += 0.45; // wheee
		if (car.has(Effect.SLIP)) wide += 0.35; // whoa
		this.eyes.scale.set(wide, open * wide, wide);
		const pupils = this.pupils.position.copy(this.pupilRest);
		if (this.dizzy > 0) {
			pupils.x += Math.cos(this.clock * 15) * 0.03;
			pupils.y += Math.sin(this.clock * 15) * 0.03;
		} else pupils.x -= this.look * 0.09;

		this.antenna.rotation.set(this.whipX, 0, this.whipZ);

		const boosting = car.has(Effect.BOOST);
		if (this.backfire > 0 || boosting) {
			// A backfire pops; a boost is a steady roar of flame that flickers every frame.
			const life = boosting ? 0.85 + Math.sin(this.clock * 50) * 0.12 : this.backfire / FLAME_TIME;
			const size = boosting ? Math.max(this.backfireSize, 1.3) : this.backfireSize;
			const f = life * (boosting ? 1 : rand(0.8, 1.2)) * size;
			flame.scale.set(f, (0.4 + life) * size * size, f);
		} else flame.scale.setScalar(0);

		const steerAngle = wheelAngle(car.steer, Math.abs(vx));
		const onKerb = car.surface === Surface.KERB && Math.abs(vx) > 4;
		for (let k = 0; k < 4; k++) {
			const wheel = this.wheels[k]!;
			wheel.rotation.set(this.spin[k]!, k < 2 ? steerAngle : 0, 0);
			// Wheels on the kerb side chatter up and down with the stripes.
			const chatter = onKerb && wheel.position.x < 0 === car.lateral > 0;
			wheel.position.y =
				this.wheelRest[k]! +
				(chatter ? 0.05 * Math.abs(Math.sin((car.trackS * Math.PI) / 4 + k)) : 0);
		}
		this.root.updateMatrixWorld(true);
	}
}

let livery: THREE.MeshToonMaterial | null = null;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export class CarsView {
	readonly group = new THREE.Group();
	readonly anims: CarAnim[];
	/** A draw call per mesh of a part, and each car's place for that part. */
	private readonly batches: { mesh: THREE.InstancedMesh; nodes: THREE.Object3D[] }[] = [];
	private readonly labels: THREE.Sprite[] = [];

	constructor(model: THREE.Object3D, cars: readonly Car[], labels: boolean) {
		this.anims = cars.map((car) => new CarAnim(car, model));
		livery ??= paint(0xffffff);
		for (const name of this.anims[0]?.parts.keys() ?? []) {
			const nodes = this.anims.map((a) => a.parts.get(name)!);
			model.getObjectByName(name)!.traverse((node) => {
				if (!(node instanceof THREE.Mesh)) return;
				const source = node.material as THREE.Material;
				const slot = source.name === 'Paint' ? 0 : source.name === 'Accent' ? 1 : null;
				const mesh =
					slot === null
						? instances(node, shared(source, true), cars.length)
						: instances(node, livery!, cars.length, (i, out) =>
								out.setHex(teamColors(cars[i]!.team)[slot])
							);
				mesh.name = `${name}/${source.name}`;
				mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
				mesh.frustumCulled = false; // the cars are spread over the track and move every frame
				mesh.castShadow = !NO_SHADOW.has(name);
				mesh.receiveShadow = name !== 'Flame';
				this.group.add(mesh);
				this.batches.push({ mesh, nodes });
			});
		}
		if (labels)
			for (const car of cars) {
				const sprite = nameTag(car.name, teamColors(car.team)[0]);
				this.labels.push(sprite);
				this.group.add(sprite);
			}
	}

	beforeTick(): void {
		for (const a of this.anims) a.beforeTick();
	}

	tick(dt: number, particles: Particles): void {
		for (const a of this.anims) a.tick(dt, particles);
	}

	/** `followed` is the camera's car: no name tag over it, and no driver when seen from the cockpit. */
	pose(alpha: number, followed: Car | null, cockpit: boolean): void {
		for (const a of this.anims) a.pose(alpha, cockpit && a.car === followed);
		for (const { mesh, nodes } of this.batches) {
			for (let i = 0; i < nodes.length; i++)
				mesh.setMatrixAt(i, this.anims[i]!.visible ? nodes[i]!.matrixWorld : HIDDEN);
			mesh.instanceMatrix.needsUpdate = true;
		}
	}

	/** Place the name tags, once the camera has moved. */
	tags(camera: THREE.Camera, followed: Car | null): void {
		this.labels.forEach((tag, i) => {
			const a = this.anims[i]!;
			tag.position.set(a.x, 2.15 * a.car.size + a.y, a.z);
			const away = tag.position.distanceTo(camera.position);
			tag.material.opacity = Math.min((LABEL_RANGE - away) / LABEL_FADE, 1);
			tag.visible = !a.car.retired && a.car !== followed && away < LABEL_RANGE;
		});
	}

	dispose(): void {
		for (const { mesh } of this.batches) mesh.dispose();
		for (const tag of this.labels) {
			tag.material.map?.dispose();
			tag.material.dispose();
		}
		for (const a of this.anims) a.car.listener = null;
	}
}

/** A driver's name, the same size on screen at any distance. */
function nameTag(name: string, color: number): THREE.Sprite {
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d')!;
	const font = '600 40px "Fredoka Variable", system-ui, sans-serif';
	ctx.font = font;
	canvas.width = Math.ceil(ctx.measureText(name).width) + 24;
	canvas.height = 60;
	ctx.font = font; // resizing the canvas reset it
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.lineJoin = 'round';
	ctx.lineWidth = 10;
	ctx.strokeStyle = 'rgba(10, 12, 18, 0.85)';
	ctx.strokeText(name, canvas.width / 2, 31);
	const c = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55);
	ctx.fillStyle = hex(c.getHex());
	ctx.fillText(name, canvas.width / 2, 31);
	const map = new THREE.CanvasTexture(canvas);
	map.colorSpace = THREE.SRGBColorSpace;
	const sprite = new THREE.Sprite(
		new THREE.SpriteMaterial({
			map,
			sizeAttenuation: false,
			depthWrite: false,
			fog: false,
			toneMapped: false
		})
	);
	const height = 0.042;
	sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
	sprite.center.set(0.5, 0);
	sprite.renderOrder = 3;
	return sprite;
}
