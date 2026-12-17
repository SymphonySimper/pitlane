// One race: the grid, the start lights, every car each tick, contacts, lap and split times, ranking.
//
// Every peer simulates the cars it has authority over (its player; the server also runs the bots) and
// follows the rest from their snapshots. Timing is worked out on each peer from the cars' race distance;
// the host (the server, or this machine in solo play) decides when the race is over.
// Nothing here draws or plays anything: it reports through `events`.

import { AIDriver } from './ai.ts';
import { Car, Driver } from './car.ts';
import { MAX_CARS } from './config.ts';
import { Item, Items, isItem, type ItemUse } from './items.ts';
import { STATE_SIZE } from './physics.ts';
import { clamp, moveToward, rand, wrap } from './math.ts';
import type { RaceConfig } from './setup.ts';
import type { Track } from './track.ts';

export const Phase = { LOADING: 0, LIGHTS: 1, RACING: 2, OVER: 3 } as const;
export type Phase = (typeof Phase)[keyof typeof Phase];

export const SEND_INTERVAL = 1 / 30;
/** Metres between timing splits, used for the gaps in the timing tower. */
export const SPLIT = 50;
/** Seconds after the winner before the race is called. */
export const FINISH_TIMEOUT = 45;
/** Seconds between two items from the same car, at the least. Nobody can pick another up that fast. */
const ITEM_INTERVAL = 1;
/** Metres from where this machine sees a car that it can use an item. */
const ITEM_RANGE = 80;

export type ResultRow = {
	name: string;
	team: number;
	/** Race time at the flag, or -1. */
	time: number;
	/** Best lap, or -1. */
	best: number;
	/** "" when finished, else "DNF" or "+N LAP". */
	status: string;
	human: boolean;
};

export interface RaceEvents {
	message?(text: string, seconds: number): void;
	lights?(lit: number): void;
	go?(): void;
	lap?(car: Car, lapTime: number): void;
	sound?(name: 'light' | 'lap' | 'pickup' | 'slip', pitch: number): void;
	/** A car used an item. `local` ones have to be sent to the other machines. */
	item?(use: ItemUse, local: boolean): void;
	/** Host only: the race is decided. Send `classification` to everyone (and call `finish`). */
	decided?(results: ResultRow[]): void;
	over?(results: ResultRow[]): void;
}

export class Timing {
	/** Completed laps. */
	laps = 0;
	lapStart = 0;
	last = 0;
	best = Infinity;
	/** Race time at the flag, or -1. */
	finish = -1;
	/** Last split passed. */
	split = -1;
	splitTime = 0;
	prevDistance = 0;
}

export type PlayerInput = { steer: number; throttle: number; brake: number };

export type RaceOptions = {
	/** This machine's peer id. Cars of this peer are simulated here. */
	me: number;
	/** The server, or solo: decides when the race is over. */
	host: boolean;
	random?: () => number;
	/** Clock in seconds, for snapshot interpolation. */
	now?: () => number;
	events?: RaceEvents;
};

export class Race {
	readonly track: Track;
	readonly config: RaceConfig;
	readonly laps: number;
	readonly cars: Car[] = [];
	readonly timing: Timing[] = [];
	/** Current running order, leader first. */
	order: Car[];
	readonly player: Car | null = null;
	phase: Phase = Phase.LOADING;
	/** Seconds since the lights went out. */
	clock = 0;
	/** Start lights lit. */
	lights = 0;
	fastest = Infinity;
	fastestCar: Car | null = null;
	results: ResultRow[] = [];
	readonly input: PlayerInput = { steer: 0, throttle: 0, brake: 0 };
	paused = false;
	events: RaceEvents;

	/** Null in a race without powerups. */
	readonly items: Items | null;

	readonly ais = new Map<Car, AIDriver>();
	private readonly humans = new Set<Car>();
	private readonly me: number;
	private readonly host: boolean;
	private readonly random: () => number;
	private readonly now: () => number;
	private readonly hold: number;
	private lightTime = 0;
	private readonly splitTimes = new Map<number, number>();
	private winnerTime = -1;
	private steer = 0;
	private wrongWay = 0;
	/** When each car last used an item, by this race's clock. */
	private readonly lastItem: number[];

	constructor(track: Track, config: RaceConfig, opts: RaceOptions) {
		this.track = track;
		this.config = config;
		this.laps = config.laps;
		this.hold = config.hold;
		this.me = opts.me;
		this.host = opts.host;
		this.random = opts.random ?? Math.random;
		this.now = opts.now ?? (() => performance.now() / 1000);
		this.events = opts.events ?? {};
		let player: Car | null = null;
		config.entries.slice(0, Math.min(MAX_CARS, track.grid.length)).forEach((e, k) => {
			const mine = e.peer === this.me;
			const driver = !mine ? Driver.REMOTE : e.bot ? Driver.AI : Driver.PLAYER;
			const car = new Car(track, k, e.name, e.team, driver, e.peer);
			const slot = track.grid[k]!;
			car.place(slot.pos.x, slot.pos.y, slot.dir.x, slot.dir.y);
			const t = new Timing();
			t.prevDistance = car.distance;
			this.cars.push(car);
			this.timing.push(t);
			if (!e.bot) this.humans.add(car);
			if (driver === Driver.AI)
				this.ais.set(
					car,
					new AIDriver(car, rand(0.9, 0.98, this.random), rand(-0.8, 0.8, this.random))
				);
			else if (driver === Driver.PLAYER) player = car;
		});
		this.player = player;
		this.order = [...this.cars];
		this.items = config.items ? new Items(track, this.cars, this.random) : null;
		this.lastItem = this.cars.map(() => -Infinity);
	}

	isHuman(car: Car): boolean {
		return this.humans.has(car);
	}

	// --- Start ----------------------------------------------------------------

	/** Start the light sequence, `elapsed` seconds in (for a peer that loaded late). */
	beginLights(elapsed = 0): void {
		if (this.phase !== Phase.LOADING) return;
		this.phase = Phase.LIGHTS;
		this.lightTime = elapsed;
	}

	/** Seconds into the light sequence, for a peer that joins it late. */
	get lightsElapsed(): number {
		return this.lightTime;
	}

	private advanceLights(dt: number): void {
		this.lightTime += dt;
		const lit = clamp(Math.floor(this.lightTime), 0, 5);
		if (lit !== this.lights) {
			this.lights = lit;
			this.events.lights?.(lit);
			this.events.sound?.('light', 1);
		}
		if (this.lightTime >= 5 + this.hold) {
			this.lights = 0;
			this.events.lights?.(0);
			this.phase = Phase.RACING;
			this.clock = 0;
			for (const car of this.cars) car.locked = false;
			this.events.go?.();
			this.events.message?.('GO GO GO', 1.5);
		}
	}

	// --- Tick -----------------------------------------------------------------

	tick(dt: number): void {
		if (this.phase === Phase.LIGHTS) this.advanceLights(dt);
		else if (this.phase !== Phase.LOADING) this.clock += dt;

		this.controlPlayer(dt);
		for (const [car, ai] of this.ais) {
			if (car.retired) continue;
			ai.drive(dt, this.cars, this.items);
			if (this.items && ai.wantsToUse(dt, this.cars, this.items)) this.useItem(car);
		}
		this.slipstream();
		const now = this.now();
		for (const car of this.cars) {
			if (car.retired) continue;
			if (car.isLocal) car.simulate(dt);
			else car.followSnapshots(now, dt);
		}
		this.contacts();
		this.items?.tick(dt, this.order, this.pickedUp, this.slipped);
		this.timingTick(dt);
		this.rank();
		if (this.host && this.phase === Phase.RACING) this.checkFinish();
	}

	private controlPlayer(dt: number): void {
		const p = this.player;
		if (!p || p.driver !== Driver.PLAYER) return;
		if (this.paused) {
			p.throttle = 0;
			p.brake = 1;
			return;
		}
		const want = clamp(this.input.steer, -1, 1);
		this.steer = moveToward(
			this.steer,
			want,
			dt * (Math.abs(want) > Math.abs(this.steer) ? 9 : 14)
		);
		p.steer = this.steer;
		p.throttle = clamp(this.input.throttle, 0, 1);
		p.brake = clamp(this.input.brake, 0, 1);

		if (this.phase === Phase.RACING && p.speed() > 5) {
			const i = p.trackIndex;
			const along = p.velX * this.track.tx[i]! + p.velY * this.track.ty[i]!;
			this.wrongWay = along < -2 ? this.wrongWay + dt : 0;
			if (this.wrongWay > 1.5) {
				this.wrongWay = -3;
				this.events.message?.('WRONG WAY', 2);
			}
		}
	}

	/** The player asked to be put back on the track. */
	respawnPlayer(): boolean {
		const p = this.player;
		if (!p || p.driver !== Driver.PLAYER || this.phase !== Phase.RACING || p.ghost > 0)
			return false;
		p.respawn();
		return true;
	}

	private readonly pickedUp = (car: Car): void => {
		if (car === this.player) this.events.sound?.('pickup', 1);
	};

	private readonly slipped = (car: Car): void => {
		if (car === this.player) this.events.sound?.('slip', 1);
	};

	private useItem(car: Car): boolean {
		if (!this.items || this.phase !== Phase.RACING) return false;
		const use = this.items.use(car);
		if (!use) return false;
		this.items.apply(use);
		this.events.item?.(use, true);
		return true;
	}

	/** The player pressed the button. */
	usePlayerItem(): boolean {
		const p = this.player;
		return !!p && p.driver === Driver.PLAYER && !this.paused && this.useItem(p);
	}

	/** Another machine's car used an item. */
	itemUsed(use: ItemUse): void {
		if (!this.items || !this.cars[use.car]) return;
		this.items.apply(use);
		this.events.item?.(use, false);
	}

	/** What a peer says its car used, checked. Null if it can't be true. */
	checkItem(peer: number, item: unknown, x: unknown, y: unknown): ItemUse | null {
		const car = this.cars.find((c) => c.authority === peer && !c.retired && !c.finished);
		if (!car || !this.items || this.phase !== Phase.RACING) return null;
		if (!isItem(item) || typeof x !== 'number' || typeof y !== 'number') return null;
		if (!(Math.hypot(x - car.x, y - car.y) < ITEM_RANGE)) return null;
		if (this.clock - this.lastItem[car.index]! < ITEM_INTERVAL) return null;
		this.lastItem[car.index] = this.clock;
		return { car: car.index, item, x, y };
	}

	private slipstream(): void {
		const len = this.track.length;
		for (const car of this.cars) {
			car.slipstream = 0;
			if (!car.isLocal || car.retired) continue;
			for (const other of this.cars) {
				if (other === car || other.retired) continue;
				const gap = wrap(other.trackS - car.trackS, -len * 0.5, len * 0.5);
				if (gap > 4 && gap < 30 && Math.abs(other.lateral - car.lateral) < 1.6)
					car.slipstream = Math.max(car.slipstream, 1 - gap / 30);
			}
		}
	}

	private contacts(): void {
		const cars = this.cars;
		for (let i = 0; i < cars.length; i++) {
			const a = cars[i]!;
			if (a.untouchable) continue;
			for (let j = i + 1; j < cars.length; j++) {
				const b = cars[j]!;
				if (b.untouchable || !(a.isLocal || b.isLocal)) continue;
				const dx = a.x - b.x;
				const dy = a.y - b.y;
				if (dx * dx + dy * dy < 64) Car.collide(a, b); // as far as two giants reach
			}
		}
	}

	// Lap and split crossings, timed between ticks from the distance travelled.
	private timingTick(dt: number): void {
		for (const car of this.cars) {
			const t = this.timing[car.index]!;
			const d = car.distance;
			if (this.phase >= Phase.RACING && !car.retired && t.finish < 0 && d > t.prevDistance) {
				const split = Math.floor(d / SPLIT);
				if (d >= 0 && split > t.split) {
					t.split = split;
					t.splitTime = this.crossing(t.prevDistance, d, split * SPLIT, dt);
					if (!this.splitTimes.has(split)) this.splitTimes.set(split, t.splitTime);
				}
				const done = Math.floor(d / this.track.length);
				if (done > t.laps)
					this.completeLap(
						car,
						t,
						done,
						this.crossing(t.prevDistance, d, done * this.track.length, dt)
					);
			}
			t.prevDistance = d;
		}
	}

	private crossing(from: number, to: number, mark: number, dt: number): number {
		return this.clock - dt * clamp((to - mark) / Math.max(to - from, 1e-4), 0, 1);
	}

	private completeLap(car: Car, t: Timing, done: number, at: number): void {
		const lapTime = at - t.lapStart;
		t.lapStart = at;
		t.laps = done;
		t.last = lapTime;
		t.best = Math.min(t.best, lapTime);
		this.events.lap?.(car, lapTime);
		if (lapTime < this.fastest) {
			this.fastest = lapTime;
			this.fastestCar = car;
			if (done > 1 || this.laps === 1)
				this.events.message?.(`FASTEST LAP  ${car.name}  ${formatTime(lapTime)}`, 2.5);
		}
		if (t.laps >= this.laps) {
			t.finish = at;
			car.finished = true;
			car.item = Item.NONE;
			if (this.winnerTime < 0) this.winnerTime = at;
			if (car === this.player) {
				this.rank();
				this.events.message?.(`FINISHED  P${this.order.indexOf(car) + 1}`, 4);
				this.events.sound?.('lap', 1);
				this.handToAI(car);
			}
		} else if (car === this.player) {
			this.events.sound?.('lap', 1.3);
			this.events.message?.(
				t.laps === this.laps - 1 ? 'FINAL LAP' : `LAP ${t.laps + 1} / ${this.laps}`,
				2
			);
		}
	}

	private handToAI(car: Car): void {
		if (car.driver === Driver.PLAYER) {
			car.driver = Driver.AI;
			this.ais.set(car, new AIDriver(car, 0.8, 0));
		}
	}

	rank(): void {
		this.order.sort((a, b) => this.compare(a, b));
	}

	private compare(a: Car, b: Car): number {
		if (a.retired !== b.retired) return a.retired ? 1 : -1;
		const fa = this.timing[a.index]!.finish;
		const fb = this.timing[b.index]!.finish;
		if (fa >= 0 && fb >= 0) return fa - fb;
		if (fa >= 0 || fb >= 0) return fa >= 0 ? -1 : 1;
		if (a.distance !== b.distance) return b.distance - a.distance;
		return a.index - b.index;
	}

	/** Seconds behind the leader at the last split both have passed, or -1 when unknown. */
	gapToLeader(car: Car): number {
		const t = this.timing[car.index]!;
		const lead = this.splitTimes.get(t.split);
		return t.split < 0 || lead === undefined ? -1 : t.splitTime - lead;
	}

	// --- Network --------------------------------------------------------------

	/** Snapshots of the cars simulated here: [car index, Car.snapshot()...] repeated, or null. */
	writeStates(): Float32Array | null {
		const local = this.cars.filter((c) => c.isLocal && !c.retired);
		if (local.length === 0) return null;
		const stride = STATE_SIZE + 1;
		const out = new Float32Array(local.length * stride);
		local.forEach((car, k) => {
			out[k * stride] = car.index;
			car.snapshot(out, k * stride + 1);
		});
		return out;
	}

	receiveStates(sender: number, time: number, data: Float32Array): void {
		const stride = STATE_SIZE + 1;
		const now = this.now();
		for (let o = 0; o + stride <= data.length; o += stride) {
			const car = this.cars[data[o]! | 0];
			if (car && car.authority === sender && !car.isLocal)
				car.pushSnapshot(now, time, data.slice(o + 1, o + stride));
		}
	}

	/** Everyone a peer drove leaves the race. */
	retirePeer(peer: number): void {
		for (const car of this.cars) {
			if (car.authority === peer && !car.retired) {
				car.retired = true;
				this.events.message?.(`${car.name} LEFT`, 2.5);
			}
		}
	}

	// --- Finish ---------------------------------------------------------------

	private checkFinish(): void {
		const allIn = this.cars.every((c) => c.retired || this.timing[c.index]!.finish >= 0);
		if (allIn || (this.winnerTime >= 0 && this.clock - this.winnerTime > FINISH_TIMEOUT)) {
			const rows = this.classification();
			this.events.decided?.(rows);
			this.finish(rows);
		}
	}

	classification(): ResultRow[] {
		this.rank();
		return this.order.map((car) => {
			const t = this.timing[car.index]!;
			const status = car.retired
				? 'DNF'
				: t.finish >= 0
					? ''
					: `+${Math.max(this.laps - t.laps, 1)} LAP`;
			return {
				name: car.name,
				team: car.team,
				time: t.finish,
				best: Number.isFinite(t.best) ? t.best : -1,
				status,
				human: this.humans.has(car)
			};
		});
	}

	finish(results: ResultRow[]): void {
		if (this.phase === Phase.OVER) return;
		this.phase = Phase.OVER;
		this.results = results;
		if (this.player) this.handToAI(this.player);
		this.events.over?.(results);
	}
}

export function formatTime(seconds: number): string {
	if (!Number.isFinite(seconds) || seconds < 0) return '--:--.---';
	const ms = Math.round(seconds * 1000);
	const m = Math.floor(ms / 60000);
	const s = Math.floor(ms / 1000) % 60;
	return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
}
