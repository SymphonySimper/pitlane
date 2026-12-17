import { describe, expect, it } from 'vitest';
import type { Car } from './sim/car.ts';
import { Phase, type Race } from './sim/race.ts';
import { NEAR_FULL, NEAR_RANGE, emptyHud, nearbyCars, readHud } from './hud.ts';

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

describe('nearbyCars', () => {
	// Heading 0: ahead is (0, -1), right is (1, 0).
	function cars() {
		const me = {
			index: 0,
			team: 0,
			x: 0,
			y: 0,
			retired: false,
			finished: false,
			fwdX: 0,
			fwdY: -1,
			leftX: -1,
			leftY: 0
		};
		const other = (index: number, x: number, y: number, extra = {}) => ({
			...me,
			index,
			team: index,
			x,
			y,
			...extra
		});
		const list = [me, other(1, 0, 5)];
		const race = {
			phase: Phase.RACING,
			player: me,
			cars: list
		} as unknown as Race;
		return { me: me as unknown as Car, race, list };
	}

	it('points behind and alongside the followed car, fading with distance', () => {
		const { race, me, list } = cars();
		list.push({
			...list[0]!,
			index: 2,
			x: 10.5,
			y: 0
		});
		const found = nearbyCars(race, me);
		expect(found).toHaveLength(2);
		expect(found.find((a) => a.index === 1)).toMatchObject({
			bearing: 180,
			strength: 1
		});
		const side = found.find((a) => a.index === 2)!;
		expect(side.bearing).toBeCloseTo(90);
		expect(side.strength).toBeCloseTo(0.5);
	});

	it('leaves out cars ahead, out of range, retired, or when the race is not running', () => {
		const { race, me, list } = cars();
		list.push(
			{ ...list[0]!, index: 2, x: 0, y: -5 },
			{ ...list[0]!, index: 3, x: 0, y: NEAR_RANGE },
			{ ...list[0]!, index: 4, x: 0, y: NEAR_FULL, retired: true }
		);
		expect(nearbyCars(race, me).map((a) => a.index)).toEqual([1]);
		race.phase = Phase.LIGHTS;
		expect(nearbyCars(race, me)).toEqual([]);
	});

	it('draws the nearest arrow last', () => {
		const { race, me, list } = cars();
		list[1]!.y = 12;
		list.push({ ...list[0]!, index: 2, x: 0, y: 7 });
		expect(nearbyCars(race, me).map((a) => a.index)).toEqual([1, 2]);
	});
});
