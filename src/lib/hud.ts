// What the HUD shows, read from the race a few times a second.

import type { Car } from '#lib/sim/car.ts';
import { Item } from '#lib/sim/items.ts';
import { IDLE_RPM, REDLINE } from '#lib/sim/physics.ts';
import { Phase, type Race } from '#lib/sim/race.ts';
import { clamp } from '#lib/sim/math.ts';

/** A line of the running order. */
export type TowerRow = {
	index: number;
	name: string;
	team: number;
	gap: string;
	player: boolean;
	followed: boolean;
};

export const emptyHud = () => ({
	phase: Phase.LOADING as Phase,
	lap: 1,
	laps: 1,
	finished: false,
	current: 0,
	best: -1,
	speed: 0,
	gear: 'N',
	revs: 0,
	lights: 0,
	spectating: '',
	/** The powerup in hand (Item.NONE for none), and whether this race has powerups to use. */
	item: Item.NONE as Item,
	items: false,
	/** Bumped on every read, so views that track live sim state know to redraw. */
	seq: 0
});

/** Update `h` in place, so only what changed is drawn again. `car` is the one being followed. */
export function readHud(h: ReturnType<typeof emptyHud>, race: Race, car: Car): void {
	const t = race.timing[car.index]!;
	const running = race.phase >= Phase.RACING && t.finish < 0;
	h.phase = race.phase;
	h.laps = race.laps;
	h.lap = Math.min(t.laps + 1, race.laps);
	h.finished = t.finish >= 0;
	h.current = running ? race.clock - t.lapStart : Math.max(t.finish, 0);
	h.best = Number.isFinite(t.best) ? t.best : -1;
	h.speed = Math.round(car.speed() * 3.6);
	h.gear = car.locked && car.speed() < 1 ? 'N' : car.forwardSpeed() < -0.5 ? 'R' : String(car.gear);
	h.revs = clamp((car.rpm - IDLE_RPM) / (REDLINE - IDLE_RPM), 0, 1);
	h.lights = race.lights;
	h.spectating = race.player ? '' : car.name;
	h.item = car.item;
	h.items = race.items !== null && race.player !== null;
	h.seq++;
}

export function towerRows(race: Race, followed: Car): TowerRow[] {
	// Gaps are from the last split, so they lag an overtake: never show less than the car ahead has.
	let ahead = 0;
	return race.order.map((car, place) => {
		const seconds = race.gapToLeader(car);
		if (seconds >= 0) ahead = Math.max(ahead, seconds);
		return {
			index: car.index,
			name: car.name,
			team: car.team,
			gap: gapText(race, car, place, seconds < 0 ? -1 : ahead),
			player: car === race.player,
			followed: car === followed
		};
	});
}

function gapText(race: Race, car: Car, place: number, seconds: number): string {
	if (car.retired) return 'OUT';
	if (race.phase < Phase.RACING) return '';
	if (place === 0) return 'Leader';
	const leader = race.order[0]!;
	const finish = race.timing[car.index]!.finish;
	if (finish >= 0) return `+${(finish - race.timing[leader.index]!.finish).toFixed(3)}`;
	const down = Math.floor((leader.distance - car.distance) / race.track.length);
	if (down >= 1) return `+${down} LAP`;
	return seconds >= 0 ? `+${seconds.toFixed(1)}` : '';
}
