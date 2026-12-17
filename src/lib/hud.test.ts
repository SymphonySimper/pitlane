import { describe, expect, it } from 'vitest';
import type { Car } from './sim/car.ts';
import { Phase, type Race } from './sim/race.ts';
import { emptyHud, readHud } from './hud.ts';

function fixture() {
	const timing = { laps: 1, finish: -1, lapStart: 0, last: -1, best: Infinity };
	const race = {
		phase: Phase.RACING,
		clock: 12,
		laps: 3,
		lights: 0,
		items: null,
		player: {},
		timing: [timing]
	} as unknown as Race;
	const car = {
		index: 0,
		name: 'Ada',
		locked: false,
		gear: 3,
		rpm: 120,
		item: 0,
		speed: () => 20,
		forwardSpeed: () => 20
	} as unknown as Car;
	return { race, car, timing };
}

describe('readHud', () => {
	it('advances the sequence on every read, even after the clock and speed freeze', () => {
		const { race, car, timing } = fixture();
		const h = emptyHud();
		readHud(h, race, car);
		const first = h.seq;
		readHud(h, race, car);
		expect(h.seq).toBe(first + 1);

		// Finished: the live time stops and the car is stationary, so views that draw live positions
		// (the minimap) must still be notified that the sim advanced.
		timing.finish = 12;
		car.speed = () => 0;
		readHud(h, race, car);
		const finishedSeq = h.seq;
		const frozenCurrent = h.current;
		race.clock = 13;
		readHud(h, race, car);
		expect(h.current).toBe(frozenCurrent);
		expect(h.speed).toBe(0);
		expect(h.seq).toBe(finishedSeq + 1);
	});
});
