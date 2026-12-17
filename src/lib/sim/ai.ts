// Drives a car round the racing line: pure-pursuit steering, the track's speed profile for throttle and
// brakes, and a sidestep to pass or avoid a car ahead.

import { Effect, TOP_SPEED, isOffRoad, maxYawRate } from './physics.ts';
import { clamp, moveToward, wrap } from './math.ts';
import { HORN_RADIUS, Item, type Items } from './items.ts';
import type { Car } from './car.ts';

export class AIDriver {
	readonly car: Car;
	/** Share of the ideal corner speed. */
	skill: number;
	/** Metres off the racing line, so the field doesn't run nose to tail. */
	lineBias: number;
	private avoid = 0;
	private stuck = 0;
	/** Seconds it has held an item. */
	private holding = 0;

	constructor(car: Car, skill: number, lineBias: number) {
		this.car = car;
		this.skill = skill;
		this.lineBias = lineBias;
	}

	drive(dt: number, cars: readonly Car[], items: Items | null): void {
		const car = this.car;
		const track = car.track;
		const v = car.speed();
		const s = car.trackS;
		const limit = this.traffic(dt, cars, items);

		let look = 9 + v * 0.42;
		let offset = track.racingOffsetAt(s + look) + this.lineBias;
		const box = car.item === Item.NONE && !car.finished ? items?.boxAhead(car, look + 15) : null;
		if (box) {
			look = Math.min(look, wrap(box.s - s, 0, track.length));
			offset = box.lateral;
		}
		offset += this.avoid;
		offset = clamp(offset, -track.halfWidth + 1.3, track.halfWidth - 1.3);
		const p = track.pointAt(s + look, offset);
		const toX = p.x - car.x;
		const toY = p.y - car.y;
		const ahead = toX * car.fwdX + toY * car.fwdY;
		const side = toX * car.leftX + toY * car.leftY;
		const curve = (2 * side) / Math.max(toX * toX + toY * toY, 1);
		car.steer = clamp((curve * v) / maxYawRate(Math.max(v, 1)), -1, 1);
		if (ahead < 0) car.steer = Math.sign(side) || 1; // facing the wrong way: turn round

		const fastest = track.speedAt(s + 3 + v * 0.12);
		const pushed = car.has(Effect.BOOST) || car.has(Effect.REEL);
		// On a straight a boost may take it past its usual top speed.
		let target = Math.min(
			pushed && fastest > TOP_SPEED * 0.98 ? Infinity : fastest * this.skill,
			limit
		);
		if (isOffRoad(car.surface)) target = Math.min(target, 30);
		const err = target - v;
		if (err > 0) {
			car.throttle = clamp(err / 2, 0.25, 1);
			car.brake = 0;
		} else {
			car.throttle = 0;
			car.brake = clamp(-err / 4, 0, 1);
		}

		if (car.locked) car.throttle = 0.25; // a light blip on the grid, not twelve engines at the limiter
		this.stuck = v < 2.5 && !car.locked ? this.stuck + dt : 0;
		if (this.stuck > 3) {
			this.stuck = 0;
			car.respawn();
		}
	}

	// Sidestep round a slower car or a puddle ahead, and don't drive into a car when there is no room.
	// Returns a speed limit (m/s) for following.
	private traffic(dt: number, cars: readonly Car[], items: Items | null): number {
		const car = this.car;
		const track = car.track;
		let limit = Infinity;
		let want = 0;
		for (const other of cars) {
			if (other === car || other.untouchable) continue;
			const gap = wrap(other.trackS - car.trackS, -track.length * 0.5, track.length * 0.5);
			if (gap < -4 || gap > 30) continue;
			const side = other.lateral - car.lateral;
			if (Math.abs(side) > 3.2) continue;
			want = this.sidestep(other.lateral, 3.4);
			if (gap > 0 && gap < 14 && Math.abs(side) < 2.2)
				limit = Math.min(limit, other.speed() - 1 + gap * 0.3);
		}
		for (const p of items?.puddles ?? []) {
			if ((p.id + car.index) % 3 === 0) continue; // nobody spots them all
			const gap = wrap(p.s - car.trackS, -track.length * 0.5, track.length * 0.5);
			if (gap > 0 && gap < 60 && Math.abs(p.lateral - car.lateral) < 3)
				want = this.sidestep(p.lateral, 3.2);
		}
		this.avoid = moveToward(this.avoid, clamp(want, -6, 6), dt * (want !== 0 ? 4 : 1.5));
		return limit < Infinity ? Math.max(limit, 5) : Infinity;
	}

	/** How far to move over to pass something at `lateral` by `clear` metres. */
	private sidestep(lateral: number, clear: number): number {
		const side = lateral - this.car.lateral;
		// Away from it, or to the side with more road when it is straight ahead.
		const dodge = -Math.sign(Math.abs(side) > 0.5 ? side : lateral || 1);
		return lateral + dodge * clear - (this.car.lateral - this.avoid);
	}

	/** Whether this is a good moment for the item in hand. */
	wantsToUse(dt: number, cars: readonly Car[], items: Items): boolean {
		const car = this.car;
		if (car.item === Item.NONE || car.locked) {
			this.holding = 0;
			return false;
		}
		this.holding += dt;
		const held = this.holding;
		if (held < 0.7 + Math.abs(this.lineBias)) return false; // it takes a moment to react
		const track = car.track;
		let front = Infinity;
		let behind = Infinity;
		for (const other of cars) {
			if (other === car || other.retired) continue;
			const gap = wrap(other.trackS - car.trackS, -track.length * 0.5, track.length * 0.5);
			if (gap > 0) front = Math.min(front, gap);
			else behind = Math.min(behind, -gap);
		}
		// Room to use the speed.
		const straight = () =>
			Math.min(track.speedAt(car.trackS + 40), track.speedAt(car.trackS + 130)) >
			Math.min(car.speed() + 15, TOP_SPEED * 0.98);
		switch (car.item) {
			case Item.BOOST:
			case Item.GIANT:
				return straight() || held > 12;
			case Item.PLUNGER:
				return items.reelTarget(car) !== null && straight();
			case Item.PUDDLE:
				return (behind > 6 && behind < 35) || held > 10;
			case Item.HORN:
				return Math.min(front, behind) < HORN_RADIUS * 0.6 || held > 20;
			case Item.SPRING:
				return (
					(front > 5 && front < 12) ||
					held > 15 ||
					items.puddles.some((p) => {
						const gap = wrap(p.s - car.trackS, 0, track.length);
						return gap < car.speed() * 0.4 && Math.abs(p.lateral - car.lateral) < 2.5;
					})
				);
			default:
				return true;
		}
	}
}
