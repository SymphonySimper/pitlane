// The Godot smoke test, ported: every track's racing line, a full field of bots, contacts, respawns,
// snapshots and the player's controls. Runs headless in milliseconds per race.

import { describe, expect, it } from 'vitest';
import { Car, Driver } from './car.ts';
import { loadTrack } from '../../../server/tracks.ts';
import { TICK, TICK_RATE, TRACK_IDS } from './config.ts';
import { seeded } from './math.ts';
import { STATE_SIZE, Surface, isOffRoad } from './physics.ts';
import { Phase, Race, type RaceOptions } from './race.ts';
import { onlineConfig, soloConfig, type RaceConfig } from './setup.ts';
import type { Track } from './track.ts';

const MAX_TICKS = TICK_RATE * 240;

function start(race: Race): Race {
	race.beginLights(0);
	return race;
}

function newRace(track: Track, config: RaceConfig, seed = 1): Race {
	let time = 0;
	const opts: RaceOptions = { me: 1, host: true, random: seeded(seed), now: () => time };
	const race = new Race(track, config, opts);
	const tick = race.tick.bind(race);
	race.tick = (dt: number) => {
		time += dt;
		tick(dt);
	};
	return start(race);
}

describe.each(TRACK_IDS)('%s', (id) => {
	it('a lone bot laps on the road without help', () => {
		const track = loadTrack(id);
		const race = newRace(track, soloConfig({ laps: 1, bots: 1, track: id }));
		const car = race.cars[0]!;
		let off = 0;
		let respawns = 0;
		let ticks = 0;
		while (race.phase !== Phase.OVER && ticks < MAX_TICKS) {
			race.tick(TICK);
			ticks++;
			if (race.phase === Phase.RACING && isOffRoad(car.surface)) off++;
			if (car.ghost > 2.49) respawns++;
		}
		const lap = race.timing[0]!.finish;
		console.log(`  ${id}: lap ${lap.toFixed(1)} s, ${(off / TICK_RATE).toFixed(2)} s off the road`);
		expect(race.phase).toBe(Phase.OVER);
		expect(off).toBe(0);
		expect(respawns).toBe(0);
	});
});

describe('the grid', () => {
	const teams = (c: RaceConfig) => c.entries.map((e) => e.team);

	it('gives the bots colours nobody picked', () => {
		const solo = soloConfig({ laps: 1, bots: 9, track: 'meadow', player: { name: 'Me', team: 3 } });
		expect(solo.entries[0]).toMatchObject({ name: 'Me', team: 3, bot: false });
		expect(new Set(teams(solo)).size).toBe(10);
	});

	it('never holds more than twelve, whatever is asked for', () => {
		const players = [2, 5, 9].map((id) => ({ id, name: `P${id}`, team: 1 }));
		const full = onlineConfig({ players, laps: 1e9, bots: 1e9, track: 'snow', random: seeded(5) });
		expect(full.entries.length).toBe(12);
		expect(full.laps).toBe(50);
		expect(full.entries.filter((e) => !e.bot).map((e) => e.peer)).toEqual(
			expect.arrayContaining([2, 5, 9])
		);
		const odd = onlineConfig({ players, laps: NaN, bots: NaN, track: 'snow' });
		expect(odd).toMatchObject({ laps: 3 });
		expect(odd.entries.length).toBe(3);
	});
});

describe('a full field of bots', () => {
	const track = loadTrack('meadow');
	const race = newRace(track, soloConfig({ laps: 1, bots: 12, track: 'meadow' }), 7);
	const cars = race.cars;

	it('builds a grid of 12 behind the line', () => {
		expect(cars.length).toBe(12);
		expect(race.player).toBeNull();
		let closest = Infinity;
		for (let i = 0; i < cars.length; i++)
			for (let j = i + 1; j < cars.length; j++)
				closest = Math.min(closest, Math.hypot(cars[i]!.x - cars[j]!.x, cars[i]!.y - cars[j]!.y));
		expect(closest).toBeGreaterThan(3);
		expect(cars.every((c) => c.distance < 0)).toBe(true);
	});

	it('races one lap: everyone finishes, at a believable pace, on the road', () => {
		let ticks = 0;
		let offTicks = 0;
		let respawns = 0;
		let worstLateral = 0;
		let heldOnGrid = false;
		const t0 = performance.now();
		while (race.phase !== Phase.OVER && ticks < MAX_TICKS) {
			race.tick(TICK);
			ticks++;
			if (ticks === TICK_RATE * 3)
				heldOnGrid = race.phase === Phase.LIGHTS && cars.every((c) => c.locked);
			for (const car of cars) {
				if (race.phase === Phase.RACING && isOffRoad(car.surface)) offTicks++;
				if (car.ghost > 2.49) respawns++;
				const i = car.trackIndex;
				const wall = car.lateral > 0 ? track.wallLeft[i]! : track.wallRight[i]!;
				worstLateral = Math.max(worstLateral, Math.abs(car.lateral) - wall);
			}
		}
		const ms = performance.now() - t0;
		const results = race.results;
		const times = results.map((r) => r.time);
		const offShare = offTicks / (ticks * cars.length);
		console.log(
			`  ${ticks} ticks in ${ms.toFixed(0)} ms (${((ms / ticks) * 1000).toFixed(0)} us per tick, 12 cars); ` +
				`winner ${times[0]!.toFixed(1)} s, spread ${(times.at(-1)! - times[0]!).toFixed(1)} s, ` +
				`${(offShare * 100).toFixed(2)}% off the road, ${respawns} respawns`
		);
		expect(heldOnGrid).toBe(true);
		expect(race.phase).toBe(Phase.OVER);
		expect(results.length).toBe(12);
		expect(results.every((r) => r.status === '')).toBe(true);
		expect(times).toEqual([...times].sort((a, b) => a - b));
		expect(times[0]).toBeGreaterThan(50);
		expect(times[0]).toBeLessThan(90);
		expect(times.at(-1)! - times[0]!).toBeLessThan(30);
		expect(offShare).toBeLessThan(0.1);
		expect(respawns).toBeLessThanOrEqual(2);
		expect(worstLateral).toBeLessThanOrEqual(0.01);
		expect(race.timing[race.order[0]!.index]!.laps).toBe(1);
	});

	it('pushes overlapping cars apart', () => {
		const [a, b] = [cars[0]!, cars[1]!];
		a.ghost = b.ghost = 0;
		b.heading = a.heading;
		b.x = a.x + a.leftX;
		b.y = a.y + a.leftY;
		b.velX = a.velX;
		b.velY = a.velY;
		Car.collide(a, b);
		expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.5);
	});

	it('respawns a car on the road, keeping its race distance', () => {
		const car = cars[2]!;
		const before = car.distance;
		car.x += car.leftX * 15;
		car.y += car.leftY * 15;
		car.simulate(TICK);
		car.respawn();
		expect(Math.abs(car.lateral)).toBeLessThan(track.halfWidth);
		expect(Math.abs(car.distance - before)).toBeLessThan(20);
		expect(car.ghost).toBeGreaterThan(0);
	});

	it('follows a remote car from its owner’s snapshots only', () => {
		const car = cars[3]!;
		const state = car.snapshot();
		expect(state.length).toBe(STATE_SIZE);
		const remote = cars[4]!;
		remote.driver = Driver.REMOTE;
		remote.authority = 9;
		const data = new Float32Array([4, ...state]);
		race.receiveStates(5, 1, data);
		expect(remote.bufferedSnapshots).toBe(0);
		race.receiveStates(9, 1, data);
		race.receiveStates(9, 1 + 1 / 30, data);
		expect(remote.bufferedSnapshots).toBe(2);
		remote.followSnapshots(10, TICK);
		expect(Math.hypot(remote.x - car.x, remote.y - car.y)).toBeLessThan(0.5);
	});
});

describe('the player', () => {
	it('accelerates, shifts, brakes and steers the right way', () => {
		const track = loadTrack('meadow');
		const race = newRace(
			track,
			soloConfig({ laps: 1, bots: 0, track: 'meadow', player: { name: 'Me', team: 0 } })
		);
		const car = race.player!;
		expect(car.driver).toBe(Driver.PLAYER);
		while (race.phase !== Phase.RACING) race.tick(TICK);
		const run = (ticks: number) => {
			for (let k = 0; k < ticks; k++) race.tick(TICK);
		};
		race.input.throttle = 1;
		run(TICK_RATE * 4);
		console.log(`  full throttle: ${(car.speed() * 3.6).toFixed(0)} km/h in 4 s, gear ${car.gear}`);
		expect(car.speed()).toBeGreaterThan(45);
		expect(car.gear).toBeGreaterThanOrEqual(4);
		race.input.throttle = 0;
		race.input.brake = 1;
		let braking = 0;
		while (car.speed() > 1 && braking < TICK_RATE * 6) {
			race.tick(TICK);
			braking++;
		}
		console.log(`  braking: stopped in ${(braking / TICK_RATE).toFixed(1)} s`);
		expect(car.speed()).toBeLessThan(1);
		race.input.brake = 0;
		race.input.throttle = 1;
		race.input.steer = 1;
		run(TICK_RATE);
		expect(car.yawRate).toBeGreaterThan(0.1);
		expect(car.surface).toBeLessThanOrEqual(Surface.GRAVEL);
	});
});

/** A car on an endless flat plane of one surface, doing `kmh`. */
function onPlane(surface: Surface, kmh: number): Car {
	const plane = {
		length: 1e6,
		surfaceAt: () => surface,
		locate: () => 0,
		lateral: () => 0,
		distanceAlong: () => 0,
		lx: [1],
		ly: [0],
		wallLeft: [1e9],
		wallRight: [1e9]
	} as unknown as Track;
	const car = new Car(plane, 0, 'Test', 0, Driver.PLAYER, 1);
	car.locked = false;
	car.velY = -kmh / 3.6;
	return car;
}

const slipAngle = (car: Car): number =>
	Math.abs(Math.atan2(car.sideSpeed(), Math.max(Math.abs(car.forwardSpeed()), 3)));

describe('the handling is easy to live with', () => {
	it.each(TRACK_IDS)('a clumsy keyboard driver laps %s without spinning or crashing', (id) => {
		// Keys fully on or off, ten decisions a second, 200 ms behind what it sees.
		const track = loadTrack(id);
		const race = newRace(
			track,
			soloConfig({ laps: 1, bots: 0, track: id, player: { name: 'Me', team: 0 } })
		);
		const car = race.player!;
		const seen: { side: number; yaw: number; v: number; limit: number }[] = [];
		const lag = Math.round(0.2 * TICK_RATE);
		let off = 0;
		let worst = 0;
		let impacts = 0;
		car.listener = { impact: () => impacts++, scrape: () => {} };
		for (let n = 0; race.phase !== Phase.OVER && n < MAX_TICKS; n++) {
			race.tick(TICK);
			if (race.phase !== Phase.RACING || car.finished) continue;
			const v = car.speed();
			const look = car.trackS + 10 + v * 0.5;
			const p = track.pointAt(look, track.racingOffsetAt(look) * 0.7);
			const dx = p.x - car.x;
			const dy = p.y - car.y;
			seen.push({
				side: (dx * car.leftX + dy * car.leftY) / Math.hypot(dx, dy),
				yaw: car.yawRate,
				v,
				limit:
					0.95 * Math.min(track.speedAt(car.trackS + v * 0.4), track.speedAt(car.trackS + v * 0.2))
			});
			if (seen.length > lag && n % (TICK_RATE / 10) === 0) {
				const o = seen[seen.length - 1 - lag]!;
				const e = o.side - o.yaw * 0.12;
				race.input.steer = e > 0.06 ? 1 : e < -0.06 ? -1 : 0;
				race.input.throttle = o.v < o.limit ? 1 : 0;
				race.input.brake = o.v > o.limit * 1.12 ? 1 : 0;
			}
			if (isOffRoad(car.surface)) off++;
			worst = Math.max(worst, slipAngle(car));
		}
		expect(race.phase).toBe(Phase.OVER);
		expect(impacts).toBe(0);
		expect(off / TICK_RATE).toBeLessThan(2);
		expect(worst).toBeLessThan(0.7);
	});

	it('never spins, whatever keys are mashed', () => {
		const random = seeded(3);
		for (const surface of [Surface.ASPHALT, Surface.GRASS])
			for (let n = 0; n < 100; n++) {
				const car = onPlane(surface, random() * 320);
				let worst = 0;
				for (let k = 0; k < TICK_RATE * 5; k++) {
					if (k % 12 === 0) {
						car.steer = Math.round(random() * 2 - 1);
						car.throttle = random() > 0.3 ? 1 : 0;
						car.brake = random() > 0.6 ? 1 : 0;
					}
					car.simulate(TICK);
					if (car.forwardSpeed() > 6) worst = Math.max(worst, slipAngle(car));
				}
				expect(worst).toBeLessThan(0.7);
			}
	});

	it('turns a little tighter off the throttle, but less than in a drift', () => {
		const yaw = (throttle: number, brake: number) => {
			const car = onPlane(Surface.ASPHALT, 200);
			car.steer = 1;
			car.throttle = throttle;
			car.brake = brake;
			for (let k = 0; k < TICK_RATE / 4; k++) car.simulate(TICK);
			return car.yawRate;
		};
		expect(yaw(0, 0)).toBeGreaterThan(yaw(1, 0) * 1.05);
		expect(yaw(0, 0)).toBeLessThan(yaw(1, 0) * 1.2);
		expect(yaw(1, 1)).toBeGreaterThan(yaw(0, 0));
	});

	it('turns tighter in a drift, and straightens up when you stop steering', () => {
		const turn = (drift: boolean) => {
			const car = onPlane(Surface.ASPHALT, 160);
			car.steer = car.throttle = 1;
			let t = 0;
			while (car.velY < 0 && t < 6) {
				car.brake = drift && t < 0.3 ? 1 : 0;
				car.simulate(TICK);
				t += TICK;
			}
			return { t, deep: Math.abs(car.y), car };
		};
		const grip = turn(false);
		const drift = turn(true);
		expect(drift.t).toBeLessThan(grip.t * 0.9);
		expect(drift.deep).toBeLessThan(grip.deep * 0.8);
		expect(slipAngle(drift.car)).toBeGreaterThan(0.15);
		drift.car.steer = 0;
		for (let k = 0; k < TICK_RATE; k++) drift.car.simulate(TICK);
		expect(slipAngle(drift.car)).toBeLessThan(0.03);
	});

	it('is slow on the grass, so cutting corners does not pay', () => {
		const car = onPlane(Surface.GRASS, 220);
		car.throttle = 1;
		for (let k = 0; k < TICK_RATE * 4; k++) car.simulate(TICK);
		expect(car.speed() * 3.6).toBeLessThan(150);
		expect(car.speed() * 3.6).toBeGreaterThan(90);
	});
});
