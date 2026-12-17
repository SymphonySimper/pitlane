// Powerups: gift boxes in rows across the road, what is in them, and the puddles and honks they leave.
//
// Like the driving, everything that happens to a car is decided on the machine that simulates it: what it
// picks up, and what hits it. So nobody slides on a puddle that wasn't on their screen. Every machine breaks
// boxes as it sees cars drive through them, effects travel in the cars' snapshots (see Effect), and only
// using an item is announced to the others.

import { Effect, EFFECT_TIME } from './physics.ts';
import { lerp, wrap } from './math.ts';
import type { Car } from './car.ts';
import type { Track } from './track.ts';

export const Item = {
	NONE: 0,
	/** A burst of speed, over grass too. */
	BOOST: 1,
	/** Left behind the car. Whoever drives through it slides for a moment. */
	PUDDLE: 2,
	/** Takes one hit for you. */
	BUBBLE: 3,
	/** Hops over cars and puddles. */
	SPRING: 4,
	/** A big car that shoves the others aside and minds neither grass nor puddles. */
	GIANT: 5,
	/** A honk that pushes away the cars around you and blows puddles off the road. */
	HORN: 6,
	/** Reels you in to the car ahead. */
	PLUNGER: 7
} as const;
export type Item = (typeof Item)[keyof typeof Item];

export const ITEM_NAMES = [
	'',
	'Boost',
	'Puddle',
	'Bubble',
	'Spring',
	'Giant',
	'Horn',
	'Plunger'
] as const;

/** How likely each item is for the leader and for the last car. In between it is in between. */
const ODDS: readonly (readonly [number, number])[] = [
	[0, 0],
	[1.5, 5],
	[3, 0.3],
	[2.5, 0.8],
	[1.5, 1.5],
	[0, 2],
	[1, 0.8],
	[0, 3]
];
/** What using each item does to the car itself, if anything. */
const GIVES: Partial<Record<Item, Effect>> = {
	[Item.BOOST]: Effect.BOOST,
	[Item.BUBBLE]: Effect.BUBBLE,
	[Item.SPRING]: Effect.AIR,
	[Item.GIANT]: Effect.GIANT,
	[Item.PLUNGER]: Effect.REEL
};

/** Metres between rows, roughly: each goes on the straightest bit of road nearby. */
const ROW_SPACING = 480;
/** Where in a row the boxes are, in metres from the middle of the road. */
const ROW = [-4.8, -1.6, 1.6, 4.8];
/** Seconds until a box is back. */
export const BOX_RETURN = 1.5;
const BOX_REACH = 1.9;
export const PUDDLE_RADIUS = 2;
export const PUDDLE_TIME = 10;
/** A puddle is harmless while it spreads, so one that appears right in front of you can still be missed. */
export const PUDDLE_SPREADS = 0.35;
export const MAX_PUDDLES = 24;
export const HORN_RADIUS = 18;
export const BLAST_TIME = 0.5;
const HORN_SLIP = 0.5;
const HORN_PUSH = 6;
/** How far ahead a plunger reaches, and how close it pulls you. */
const REEL_FROM = 90;
const REEL_TO = 8;

export type Box = { x: number; y: number; s: number; lateral: number; gone: number };
export type Puddle = { id: number; x: number; y: number; s: number; lateral: number; age: number };
export type Blast = { x: number; y: number; age: number };
/** Car number `car` used an item at (x, y). */
export type ItemUse = { car: number; item: Item; x: number; y: number };

export const isItem = (v: unknown): v is Item =>
	typeof v === 'number' && v > Item.NONE && v < ITEM_NAMES.length && Number.isInteger(v);

/** A random item for the car in `place` (0 leads) of `field`. */
export function roll(place: number, field: number, random: () => number): Item {
	const back = field > 1 ? place / (field - 1) : 1;
	const odds = ODDS.map(([front, last], item) =>
		// Nobody to reel in.
		item === Item.PLUNGER && place === 0 ? 0 : lerp(front, last, back)
	);
	let left = random() * odds.reduce((a, b) => a + b, 0);
	for (let item = 1; item < odds.length; item++) if ((left -= odds[item]!) < 0) return item as Item;
	return Item.BOOST;
}

export class Items {
	readonly boxes: Box[] = [];
	readonly puddles: Puddle[] = [];
	/** Honks still spreading. */
	readonly blasts: Blast[] = [];
	private readonly track: Track;
	private readonly cars: readonly Car[];
	private readonly random: () => number;
	private nextPuddle = 0;

	constructor(track: Track, cars: readonly Car[], random: () => number) {
		this.track = track;
		this.cars = cars;
		this.random = random;
		const rows = Math.max(Math.round(track.length / ROW_SPACING), 1);
		const gap = track.length / rows;
		for (let k = 0; k < rows; k++) {
			let s = 0;
			let fastest = 0;
			for (let at = (k + 0.2) * gap; at < (k + 0.8) * gap; at += 10) {
				const speed = track.speedAt(at);
				if (speed > fastest) [s, fastest] = [at, speed];
			}
			for (const lateral of ROW)
				this.boxes.push({ ...track.pointAt(s, lateral), s, lateral, gone: 0 });
		}
	}

	/** Metres from `car` ahead to lap position `s`; negative is behind. */
	private ahead(car: Car, s: number): number {
		const half = this.track.length * 0.5;
		return wrap(s - car.trackS, -half, half);
	}

	/** After the cars moved. `order` is the running order. */
	tick(
		dt: number,
		order: readonly Car[],
		pickedUp: (car: Car) => void,
		hit: (car: Car) => void
	): void {
		for (const box of this.boxes) if (box.gone > 0) box.gone -= dt;
		for (const p of this.puddles) p.age += dt;
		while (this.puddles[0] && this.puddles[0].age > PUDDLE_TIME) this.puddles.shift();
		for (const b of this.blasts) b.age += dt;
		while (this.blasts[0] && this.blasts[0].age > BLAST_TIME) this.blasts.shift();

		for (const car of this.cars) {
			if (car.retired) continue;
			this.reel(car);
			if (!car.finished) this.openBoxes(car, order, pickedUp);
			if (!car.isLocal) continue;
			for (const p of this.puddles)
				if (
					p.age > PUDDLE_SPREADS &&
					Math.hypot(p.x - car.x, p.y - car.y) < PUDDLE_RADIUS + 0.6 &&
					car.slip()
				) {
					hit(car);
					break;
				}
		}
	}

	private openBoxes(car: Car, order: readonly Car[], pickedUp: (car: Car) => void): void {
		for (const box of this.boxes) {
			const dx = box.x - car.x;
			if (box.gone > 0 || dx > BOX_REACH || dx < -BOX_REACH) continue;
			if (Math.hypot(dx, box.y - car.y) > BOX_REACH) continue;
			box.gone = BOX_RETURN;
			if (!car.isLocal || car.item !== Item.NONE) continue;
			const field = order.filter((c) => !c.retired);
			car.item = roll(field.indexOf(car), field.length, this.random);
			pickedUp(car);
		}
	}

	// Who the plunger sticks to is worked out on each machine: it is whoever is next up the road.
	private reel(car: Car): void {
		if (!car.has(Effect.REEL)) {
			car.reelTo = null;
			return;
		}
		car.reelTo ??= this.reelTarget(car);
		const to = car.reelTo;
		if (car.isLocal && (!to || to.retired || this.ahead(car, to.trackS) < REEL_TO)) {
			car.effects[Effect.REEL] = 0;
			car.reelTo = null;
		}
	}

	/** The next car up the road that a plunger would reach. */
	reelTarget(car: Car): Car | null {
		let best: Car | null = null;
		let nearest = REEL_FROM;
		for (const other of this.cars) {
			if (other === car || other.retired) continue;
			const gap = this.ahead(car, other.trackS);
			if (gap > REEL_TO && gap < nearest) [best, nearest] = [other, gap];
		}
		return best;
	}

	/** The box to aim for: the closest to the car's line in the row within `reach` metres ahead. */
	boxAhead(car: Car, reach: number): Box | null {
		let best: Box | null = null;
		let nearest = Infinity;
		for (const box of this.boxes) {
			if (box.gone > 0.5) continue;
			const gap = this.ahead(car, box.s);
			if (gap < 6 || gap > reach) continue;
			const side = Math.abs(box.lateral - car.lateral);
			if (side < nearest) [best, nearest] = [box, side];
		}
		return best;
	}

	/** Use what the car holds. Null if that is nothing. */
	use(car: Car): ItemUse | null {
		const item = car.item;
		if (item === Item.NONE) return null;
		car.item = Item.NONE;
		const effect = GIVES[item];
		if (effect !== undefined) car.effects[effect] = EFFECT_TIME[effect]!;
		const back = item === Item.PUDDLE ? 5 : 0;
		return {
			car: car.index,
			item,
			x: car.x - car.fwdX * back,
			y: car.y - car.fwdY * back
		};
	}

	/** What an item does to the road and to the cars simulated here, whoever used it. */
	apply({ car, item, x, y }: ItemUse): void {
		if (item === Item.PUDDLE) {
			const i = this.track.locate(x, y);
			this.puddles.push({
				id: this.nextPuddle++,
				x,
				y,
				s: this.track.distanceAlong(x, y, i),
				lateral: this.track.lateral(x, y, i),
				age: 0
			});
			if (this.puddles.length > MAX_PUDDLES) this.puddles.shift();
		} else if (item === Item.HORN) {
			this.blasts.push({ x, y, age: 0 });
			const near = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y) < HORN_RADIUS;
			for (let k = this.puddles.length - 1; k >= 0; k--)
				if (near(this.puddles[k]!)) this.puddles.splice(k, 1);
			for (const other of this.cars) {
				if (other.index === car || !other.isLocal || other.retired || !near(other)) continue;
				if (!other.slip(HORN_SLIP)) continue;
				const dx = other.x - x;
				const dy = other.y - y;
				const d = Math.max(Math.hypot(dx, dy), 1);
				const push = HORN_PUSH * (1 - (0.5 * d) / HORN_RADIUS);
				other.velX += (dx / d) * push;
				other.velY += (dy / d) * push;
			}
		}
	}
}
