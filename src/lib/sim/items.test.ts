// Powerups: what each one does to a car, how they are handed out, and races with and without them.

import { describe, expect, it } from 'vitest';
import { loadTrack } from '../../../server/tracks.ts';
import { Car, Driver } from './car.ts';
import { SERVER_PEER, TICK, TICK_RATE } from './config.ts';
import { BOX_RETURN, HORN_RADIUS, Item, Items, PUDDLE_SPREADS, isItem, roll } from './items.ts';
import { seeded } from './math.ts';
import {
	BOOST_SPEED,
	Effect,
	EFFECT_TIME,
	GIANT_SIZE,
	SLIP_SAFE,
	STATE_SIZE,
	Surface,
	isOffRoad
} from './physics.ts';
import { Phase, Race, type RaceEvents, type RaceOptions } from './race.ts';
import { onlineConfig, soloConfig, type RaceConfig } from './setup.ts';
import type { Track } from './track.ts';

const noop = () => {};

/** A car on an endless flat plane of one surface, doing `kmh`. */
function onPlane(surface: Surface, kmh: number, index = 0): Car {
	const plane = {
		length: 1000,
		surfaceAt: () => surface,
		locate: () => 0,
		lateral: () => 0,
		distanceAlong: () => 0,
		pointAt: () => ({ x: 0, y: 0 }),
		speedAt: () => 95,
		lx: [1],
		ly: [0],
		wallLeft: [1e9],
		wallRight: [1e9]
	} as unknown as Track;
	const car = new Car(plane, index, 'Test', 0, Driver.PLAYER, 1);
	car.locked = false;
	car.velY = -kmh / 3.6;
	return car;
}

function plane(...cars: Car[]): Items {
	return new Items(cars[0]!.track, cars, seeded(1));
}

function makeRace(track: Track, config: RaceConfig, seed = 1, events: RaceEvents = {}): Race {
	let time = 0;
	const opts: RaceOptions = {
		me: SERVER_PEER,
		host: true,
		random: seeded(seed),
		now: () => time,
		events
	};
	const race = new Race(track, config, opts);
	const tick = race.tick.bind(race);
	race.tick = (dt: number) => {
		time += dt;
		tick(dt);
	};
	race.beginLights(0);
	return race;
}

const slipAngle = (car: Car): number =>
	Math.abs(Math.atan2(car.sideSpeed(), Math.max(Math.abs(car.forwardSpeed()), 3)));

describe('item boxes', () => {
	it('hands out items by place: the leader cannot reel anyone in, the back gets the boosts', () => {
		const random = seeded(11);
		const count = (place: number, field = 8) => {
			const c = new Array<number>(8).fill(0);
			for (let n = 0; n < 4000; n++) c[roll(place, field, random)]!++;
			return c;
		};
		const lead = count(0);
		const mid = count(3);
		const last = count(7);
		expect(lead[Item.PLUNGER]).toBe(0);
		expect(lead[Item.GIANT]).toBe(0);
		expect(last[Item.PLUNGER]).toBeGreaterThan(mid[Item.PLUNGER]!);
		expect(last[Item.BOOST]).toBeGreaterThan(lead[Item.BOOST]!);
		expect(lead[Item.PUDDLE]).toBeGreaterThan(last[Item.PUDDLE]!);
		expect(last[Item.GIANT]).toBeGreaterThan(lead[Item.GIANT]!);
		for (let item = 1; item < 8; item++)
			expect(lead[item]! + mid[item]! + last[item]!).toBeGreaterThan(0);
		// Alone on the grid everyone gets something useful.
		const solo = count(0, 1);
		expect(solo[Item.PLUNGER]).toBe(0);
		for (let item = 1; item < 8; item++)
			if (item !== Item.PLUNGER) expect(solo[item]).toBeGreaterThan(0);
		expect([0, 8, 1.5, NaN, '1', null, -1].every((v) => !isItem(v))).toBe(true);
		expect([1, 2, 3, 4, 5, 6, 7].every(isItem)).toBe(true);
	});

	it('breaks a box for whoever drives through it, gives an empty hand an item, and the box comes back', () => {
		const track = loadTrack('meadow');
		const race = makeRace(
			track,
			soloConfig({
				laps: 1,
				bots: 0,
				track: 'meadow',
				items: true,
				player: { name: 'Me', team: 0 }
			})
		);
		const car = race.cars[0]!;
		const items = race.items!;
		const box = items.boxes[0]!;
		// A square this way round is easy to reason about: place the car on the first box.
		car.x = box.x;
		car.y = box.y;
		car.trackS = box.s;
		let picked = 0;
		items.tick(TICK, [car], () => picked++, noop);
		expect(picked).toBe(1);
		expect(car.item).toBeGreaterThan(Item.NONE);
		expect(box.gone).toBeCloseTo(BOX_RETURN, 1);
		// Holding something already: the box still breaks, the item stays.
		const held = car.item;
		const next = items.boxes[1]!;
		box.gone = 0;
		car.x = next.x;
		car.y = next.y;
		items.tick(TICK, [car], () => picked++, noop);
		expect(picked).toBe(1);
		expect(car.item).toBe(held);
		expect(next.gone).toBeGreaterThan(0);
		// Drive away: a box under a parked car is broken again the moment it comes back.
		car.x = -1e6;
		for (let k = 0; k < Math.ceil(BOX_RETURN / TICK) + 2; k++) items.tick(TICK, [car], noop, noop);
		expect(next.gone).toBeLessThanOrEqual(0);
	});

	it('hands out only to the car a machine simulates', () => {
		const track = loadTrack('meadow');
		const race = makeRace(track, soloConfig({ laps: 1, bots: 2, track: 'meadow', items: true }));
		const items = race.items!;
		const [a, b] = race.cars;
		b!.driver = Driver.REMOTE;
		const box = items.boxes[0]!;
		a!.x = b!.x = box.x;
		a!.y = b!.y = box.y;
		items.tick(TICK, [a!, b!], noop, noop);
		expect(a!.item).toBeGreaterThan(0);
		expect(b!.item).toBe(Item.NONE);
		expect(box.gone).toBeGreaterThan(0);
	});
});

describe('effects', () => {
	it('boost is a hard shove, over grass too, and will not push past its cap', () => {
		const road = onPlane(Surface.ASPHALT, 60);
		const grass = onPlane(Surface.GRASS, 60);
		const boosted = onPlane(Surface.GRASS, 60);
		for (const c of [road, grass, boosted]) c.throttle = 1;
		boosted.effects[Effect.BOOST] = EFFECT_TIME[Effect.BOOST]!;
		for (let k = 0; k < TICK_RATE * 1.7; k++)
			for (const c of [road, grass, boosted]) c.simulate(TICK);
		expect(boosted.speed()).toBeGreaterThan(road.speed() + 8);
		expect(grass.speed()).toBeLessThan(boosted.speed() - 30);
		expect(boosted.has(Effect.BOOST)).toBe(true);
		for (let k = 0; k < TICK_RATE * 0.2; k++) boosted.simulate(TICK);
		// The effect has run out by now, and the car settles back down.
		expect(boosted.has(Effect.BOOST)).toBe(false);
		const fast = boosted.speed();
		for (let k = 0; k < TICK_RATE * 3; k++) boosted.simulate(TICK);
		expect(boosted.speed()).toBeLessThan(fast - 8);
		expect(boosted.speed()).toBeLessThan(97);
		// A long boost never exceeds its cap.
		boosted.effects[Effect.BOOST] = 30;
		for (let k = 0; k < TICK_RATE * 8; k++) boosted.simulate(TICK);
		expect(boosted.speed()).toBeLessThanOrEqual(BOOST_SPEED + 0.5);
	});

	it('a slide costs speed and grip for a moment, and cannot hit twice at once', () => {
		const clean = onPlane(Surface.ASPHALT, 270);
		const hit = onPlane(Surface.ASPHALT, 270);
		expect(hit.slip()).toBe(true);
		expect(hit.has(Effect.SLIP)).toBe(true);
		expect(hit.slip()).toBe(false); // already sliding
		for (const c of [clean, hit]) {
			c.throttle = 1;
			c.steer = 1;
		}
		for (let k = 0; k < TICK_RATE * 0.3; k++) {
			clean.simulate(TICK);
			hit.simulate(TICK);
		}
		// Same steering, a wider arc: the line it turns on is longer.
		const radius = (c: Car) => c.speed() / c.yawRate;
		expect(radius(hit)).toBeGreaterThan(radius(clean) * 1.08);
		for (let k = 0; k < TICK_RATE * 0.6; k++) {
			clean.simulate(TICK);
			hit.simulate(TICK);
		}
		expect(hit.speed()).toBeLessThan(clean.speed() - 10);
		expect(slipAngle(hit)).toBeLessThan(0.7); // sliding, never spinning
		// 1.2 s in: the slide is over, the grace after it is not.
		for (let k = 0; k < TICK_RATE * 0.3; k++) hit.simulate(TICK);
		expect(hit.has(Effect.SLIP)).toBe(false);
		expect(hit.slip()).toBe(false);
		for (let k = 0; k < Math.ceil((SLIP_SAFE + 0.1) / TICK); k++) hit.simulate(TICK);
		expect(hit.slip()).toBe(true);
	});

	it('a bubble takes one hit, and nothing lands during the grace after it', () => {
		const car = onPlane(Surface.ASPHALT, 50);
		car.effects[Effect.BUBBLE] = EFFECT_TIME[Effect.BUBBLE]!;
		expect(car.slip()).toBe(false);
		expect(car.has(Effect.BUBBLE)).toBe(false);
		expect(car.has(Effect.SLIP)).toBe(false);
		expect(car.slip()).toBe(false); // safe for a moment
		for (let k = 0; k < Math.ceil((SLIP_SAFE + 0.1) / TICK); k++) car.simulate(TICK);
		expect(car.slip()).toBe(true);
	});

	it('a giant is too big to slip, ignores grass and shoves smaller cars aside', () => {
		const giant = onPlane(Surface.GRASS, 70);
		const grass = onPlane(Surface.GRASS, 70);
		giant.effects[Effect.GIANT] = EFFECT_TIME[Effect.GIANT]!;
		giant.throttle = grass.throttle = 1;
		expect(giant.size).toBe(GIANT_SIZE);
		expect(giant.untouchable).toBe(false);
		expect(giant.slip()).toBe(false);
		for (let k = 0; k < TICK_RATE * 2; k++) {
			giant.simulate(TICK);
			grass.simulate(TICK);
		}
		expect(giant.speed()).toBeGreaterThan(grass.speed() + 12);
		giant.effects[Effect.GIANT] = 0;
		expect(giant.size).toBe(1);

		// Two cars side by side in each other's way: a giant barely moves, the other goes flying.
		const pair = (big: boolean) => {
			const a = onPlane(Surface.ASPHALT, 0);
			const b = onPlane(Surface.ASPHALT, 0);
			b.x = 1.5;
			if (big) a.effects[Effect.GIANT] = 5;
			Car.collide(a, b);
			return { a: a.x, b: b.x };
		};
		const even = pair(false);
		expect(even.a).toBeLessThan(-0.1);
		expect(even.b).toBeGreaterThan(1.6);
		const shove = pair(true);
		expect(shove.a).toBeGreaterThan(-0.1); // the giant hardly gives way
		expect(even.a).toBeLessThan(shove.a - 0.05);
		expect(shove.b).toBeGreaterThan(1.7);
		expect(shove.b - shove.a).toBeGreaterThan(even.b - even.a + 0.15);
	});

	it('a spring hops the car clear of puddles and other cars for a moment', () => {
		const car = onPlane(Surface.GRASS, 250);
		const plain = onPlane(Surface.GRASS, 250, 1);
		car.effects[Effect.AIR] = EFFECT_TIME[Effect.AIR]!;
		car.throttle = plain.throttle = 1;
		expect(car.untouchable).toBe(true);
		expect(plain.untouchable).toBe(false);
		expect(car.slip()).toBe(false);
		for (let k = 0; k < TICK_RATE * 0.8; k++) {
			car.simulate(TICK);
			plain.simulate(TICK);
		}
		expect(car.speed()).toBeGreaterThan(plain.speed() + 10); // over the grass as if it were road
		expect(car.has(Effect.AIR)).toBe(true);
		for (let k = 0; k < TICK_RATE * 0.3; k++) car.simulate(TICK);
		expect(car.has(Effect.AIR)).toBe(false);
		expect(car.untouchable).toBe(false);
	});
});

describe('what the items do on the road', () => {
	it('using an item empties the hand; a puddle lands behind, spreads, then hits whoever drives through', () => {
		const car = onPlane(Surface.ASPHALT, 50);
		const items = plane(car);
		expect(items.use(car)).toBeNull();
		car.item = Item.PUDDLE;
		const drop = items.use(car)!;
		expect(car.item).toBe(Item.NONE);
		expect(drop).toMatchObject({ car: 0, item: Item.PUDDLE, x: 0, y: 5 });
		items.apply(drop);
		expect(items.puddles).toHaveLength(1);
		// Park on it at once: it is still spreading, so nothing happens yet.
		car.x = drop.x;
		car.y = drop.y;
		items.tick(PUDDLE_SPREADS * 0.5, [car], noop, noop);
		expect(car.has(Effect.SLIP)).toBe(false);
		let hits = 0;
		items.tick(PUDDLE_SPREADS, [car], noop, () => hits++);
		expect(hits).toBe(1);
		expect(car.has(Effect.SLIP)).toBe(true);
		items.tick(TICK, [car], noop, () => hits++);
		expect(hits).toBe(1); // still sliding: one hit, not one per tick
	});

	it('boost, bubble, spring and giant take effect in the hand of whoever uses them', () => {
		const cases: [Item, Effect, number][] = [
			[Item.BOOST, Effect.BOOST, EFFECT_TIME[Effect.BOOST]!],
			[Item.BUBBLE, Effect.BUBBLE, EFFECT_TIME[Effect.BUBBLE]!],
			[Item.SPRING, Effect.AIR, EFFECT_TIME[Effect.AIR]!],
			[Item.GIANT, Effect.GIANT, EFFECT_TIME[Effect.GIANT]!]
		];
		for (const [item, effect, time] of cases) {
			const car = onPlane(Surface.ASPHALT, 40);
			car.item = item;
			const use = plane(car).use(car)!;
			expect(use.item).toBe(item);
			expect(car.effects[effect]).toBeCloseTo(time, 5);
			expect(car.item).toBe(Item.NONE);
		}
	});

	it('a horn shoves the cars around it, soaks the puddles, and is stopped by a bubble', () => {
		const user = onPlane(Surface.ASPHALT, 40, 0);
		const near = onPlane(Surface.ASPHALT, 40, 1);
		const shielded = onPlane(Surface.ASPHALT, 40, 2);
		const far = onPlane(Surface.ASPHALT, 40, 3);
		const giant = onPlane(Surface.ASPHALT, 40, 4);
		near.x = 4;
		shielded.x = -4;
		far.x = HORN_RADIUS + 5;
		giant.x = 2;
		shielded.effects[Effect.BUBBLE] = 10;
		giant.effects[Effect.GIANT] = 10;
		const items = plane(user, near, shielded, far, giant);
		for (const x of [3, -3, 30]) items.apply({ car: 0, item: Item.PUDDLE, x, y: 0 });
		user.item = Item.HORN;
		const use = items.use(user)!;
		items.apply(use);
		expect(items.puddles.map((p) => p.x)).toEqual([30]); // the far one is out of earshot
		expect(near.has(Effect.SLIP)).toBe(true);
		expect(near.velX).toBeGreaterThan(0.5); // away from the horn
		expect(shielded.has(Effect.SLIP)).toBe(false);
		expect(shielded.has(Effect.BUBBLE)).toBe(false); // the bubble took it
		expect(shielded.velX).toBe(0);
		expect(far.has(Effect.SLIP)).toBe(false);
		expect(far.velX).toBe(0);
		expect(giant.has(Effect.SLIP)).toBe(false);
		expect(giant.velX).toBe(0);
		expect(items.blasts).toHaveLength(1);
		items.tick(0.6, [user, near, shielded, far, giant], noop, noop);
		expect(items.blasts).toHaveLength(0);
	});

	it('a plunger hooks the next car up the road and pulls until it is close, then lets go', () => {
		const track = loadTrack('meadow');
		const mk = (index: number, s: number) => {
			const car = new Car(track, index, `C${index}`, index, Driver.PLAYER, 1);
			const p = track.pointAt(s, 0);
			const d = track.tangentAt(s);
			car.place(p.x, p.y, d.x, d.y);
			car.locked = false;
			car.throttle = 1;
			return car;
		};
		const lead = mk(0, 160);
		const chaser = mk(1, 100);
		const other = mk(2, 320);
		const items = new Items(track, [lead, chaser, other], seeded(3));
		chaser.item = Item.PLUNGER;
		const use = items.use(chaser)!;
		items.apply(use);
		expect(chaser.has(Effect.REEL)).toBe(true);
		items.tick(TICK, [lead, chaser, other], noop, noop);
		expect(chaser.reelTo).toBe(lead);
		let ticks = 0;
		while (chaser.has(Effect.REEL) && ticks < TICK_RATE * 10) {
			for (const c of [lead, chaser, other]) c.simulate(TICK);
			items.tick(TICK, [lead, chaser, other], noop, noop);
			ticks++;
		}
		expect(ticks).toBeLessThan(TICK_RATE * 4); // it caught up well within the effect's 3 s
		expect(chaser.has(Effect.REEL)).toBe(false);
		expect(chaser.reelTo).toBeNull();
		// With nobody ahead to hook, the effect is over at once.
		const alone = onPlane(Surface.ASPHALT, 50);
		const solo = plane(alone);
		alone.item = Item.PLUNGER;
		solo.use(alone);
		expect(alone.has(Effect.REEL)).toBe(true);
		solo.tick(TICK, [alone], noop, noop);
		expect(alone.has(Effect.REEL)).toBe(false);
		expect(alone.reelTo).toBeNull();
	});

	it('a car says what it used and where, and the host only believes what could be true', () => {
		const track = loadTrack('meadow');
		const players = [2, 3].map((id) => ({ id, name: `P${id}`, team: id }));
		const config = onlineConfig({
			players,
			laps: 1,
			bots: 0,
			track: 'meadow',
			items: true,
			random: seeded(4)
		});
		const race = makeRace(track, config, 2);
		const a = race.cars.find((c) => c.authority === 2)!;
		const b = race.cars.find((c) => c.authority === 3)!;
		// Before the off, nobody can use anything.
		expect(race.checkItem(2, Item.HORN, a.x, a.y)).toBeNull();
		while (race.phase !== Phase.RACING) race.tick(TICK);
		expect(race.checkItem(2, Item.HORN, a.x + 200, a.y)).toBeNull(); // nowhere near the car
		expect(race.checkItem(2, 99, a.x, a.y)).toBeNull();
		expect(race.checkItem(2, 0, a.x, a.y)).toBeNull();
		expect(race.checkItem(2, Item.HORN, NaN, a.y)).toBeNull();
		expect(race.checkItem(2, Item.HORN, '0', a.y)).toBeNull();
		expect(race.checkItem(1, Item.HORN, a.x, a.y)).toBeNull(); // not their car
		expect(race.checkItem(2, Item.HORN, a.x + 90, a.y)).toBeNull(); // out of reach
		const use = race.checkItem(2, Item.HORN, a.x, a.y);
		expect(use).toEqual({ car: a.index, item: Item.HORN, x: a.x, y: a.y });
		// Once a second at most.
		expect(race.checkItem(2, Item.HORN, a.x, a.y)).toBeNull();
		for (let k = 0; k < TICK_RATE + 2; k++) race.tick(TICK);
		expect(race.checkItem(2, Item.HORN, a.x, a.y)).not.toBeNull();
		// A car past the flag has no more business dropping things.
		a.finished = true;
		for (let k = 0; k < TICK_RATE + 2; k++) race.tick(TICK);
		expect(race.checkItem(2, Item.HORN, a.x, a.y)).toBeNull();
	});

	it('tells the other machines what a car used, but never believes a race without powerups', () => {
		const track = loadTrack('meadow');
		const cfg = (items: boolean) =>
			onlineConfig({
				players: [{ id: 2, name: 'A', team: 0 }],
				laps: 1,
				bots: 0,
				track: 'meadow',
				items,
				random: seeded(4)
			});
		const seen: { item: number; local: boolean }[] = [];
		const race = makeRace(track, cfg(true), 2, {
			item: (use, local) => seen.push({ item: use.item, local })
		});
		const car = race.cars[0]!;
		while (race.phase !== Phase.RACING) race.tick(TICK);
		// The host's own bot using something is announced as its own.
		race.itemUsed({ car: car.index, item: Item.PUDDLE, x: car.x, y: car.y });
		expect(seen).toEqual([{ item: Item.PUDDLE, local: false }]);
		expect(race.items!.puddles).toHaveLength(1);
		const plain = makeRace(track, cfg(false), 2, { item: () => expect.unreachable() });
		while (plain.phase !== Phase.RACING) plain.tick(TICK);
		expect(plain.items).toBeNull();
		expect(plain.checkItem(2, Item.HORN, plain.cars[0]!.x, plain.cars[0]!.y)).toBeNull();
		plain.itemUsed({ car: 0, item: Item.PUDDLE, x: 0, y: 0 });
		expect(plain.usePlayerItem()).toBe(false);
	});
});

describe('powerups over the network', () => {
	it('a snapshot carries the effects that are on, and followers count them down', () => {
		const track = loadTrack('meadow');
		const race = makeRace(track, soloConfig({ laps: 1, bots: 2, track: 'meadow', items: true }), 5);
		const [owner, remote] = race.cars;
		owner!.effects[Effect.GIANT] = 5;
		owner!.effects[Effect.BUBBLE] = 10;
		const state = owner!.snapshot();
		expect(state.length).toBe(STATE_SIZE);
		expect(state[9]).toBe((1 << Effect.GIANT) | (1 << Effect.BUBBLE));
		remote!.driver = Driver.REMOTE;
		remote!.authority = 9;
		const send = (time: number) =>
			race.receiveStates(9, time, new Float32Array([remote!.index, ...state]));
		send(1);
		send(1 + 1 / 30);
		remote!.followSnapshots(1.2, TICK);
		expect(remote!.has(Effect.GIANT)).toBe(true);
		expect(remote!.size).toBe(GIANT_SIZE);
		expect(remote!.has(Effect.BOOST)).toBe(false);
		// Its owner lets the giant go: the next snapshot says so.
		owner!.effects[Effect.GIANT] = 0;
		const after = owner!.snapshot();
		expect(after[9]).toBe(1 << Effect.BUBBLE);
		race.receiveStates(9, 1 + 2 / 30, new Float32Array([remote!.index, ...after]));
		remote!.followSnapshots(1.4, TICK);
		expect(remote!.has(Effect.GIANT)).toBe(false);
		expect(remote!.has(Effect.BUBBLE)).toBe(true);
	});
});

describe('a whole race with powerups', () => {
	it('races cleanly with them on, and comes out the same as before with them off', () => {
		const track = loadTrack('meadow');
		const plain = (seed: number) => {
			const race = makeRace(track, soloConfig({ laps: 1, bots: 6, track: 'meadow' }), seed);
			let n = 0;
			while (race.phase !== Phase.OVER && n++ < TICK_RATE * 240) race.tick(TICK);
			return { race, times: race.results.map((r) => r.time) };
		};
		const a = plain(6);
		const b = plain(6);
		expect(a.race.items).toBeNull();
		expect(a.times).toEqual(b.times);
		expect(a.times.every((t) => t > 40)).toBe(true);
	});

	it.each(['meadow', 'snow'] as const)(
		'%s: a full grid finishes, nobody spins, and items are picked up and used',
		(id) => {
			const track = loadTrack(id);
			let uses = 0;
			const race = makeRace(track, soloConfig({ laps: 2, bots: 8, track: id, items: true }), 3, {
				item: () => uses++
			});
			const cars = race.cars;
			let ticks = 0;
			let off = 0;
			let respawns = 0;
			let slips = 0;
			let worst = 0;
			let fastest = 0;
			const was = cars.map(() => false);
			const t0 = performance.now();
			while (race.phase !== Phase.OVER && ticks < TICK_RATE * 300) {
				race.tick(TICK);
				ticks++;
				for (const car of cars) {
					if (car.ghost > 2.49) respawns++;
					if (race.phase === Phase.RACING && isOffRoad(car.surface)) off++;
					const s = car.has(Effect.SLIP);
					if (s && !was[car.index]) slips++;
					was[car.index] = s;
					fastest = Math.max(fastest, car.speed());
					if (car.forwardSpeed() > 6) worst = Math.max(worst, slipAngle(car));
				}
			}
			const ms = performance.now() - t0;
			const times = race.results.map((r) => r.time);
			console.log(
				`  ${id} + powerups: ${ticks} ticks in ${ms.toFixed(0)} ms, winner ${times[0]!.toFixed(1)} s, ` +
					`spread ${(times.at(-1)! - times[0]!).toFixed(1)} s, ${uses} item uses, ${slips} slips, ` +
					`${respawns} respawns, ${((off / (ticks * cars.length)) * 100).toFixed(2)}% off the road, ` +
					`top ${(fastest * 3.6).toFixed(0)} km/h, worst slide ${worst.toFixed(2)} rad`
			);
			expect(race.phase).toBe(Phase.OVER);
			expect(race.results).toHaveLength(8);
			expect(race.results.every((r) => r.status === '')).toBe(true);
			expect(times).toEqual([...times].sort((a, b) => a - b));
			expect(uses).toBeGreaterThan(20);
			expect(slips).toBeGreaterThan(0);
			expect(worst).toBeLessThan(0.7);
			expect(off / (ticks * cars.length)).toBeLessThan(0.1);
			expect(respawns).toBeLessThanOrEqual(3);
			expect(race.cars.every((c) => c.item === Item.NONE || !c.finished)).toBe(true);
		}
	);
});
