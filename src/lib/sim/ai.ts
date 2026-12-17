// Drives a car round the racing line: pure-pursuit steering, the track's speed profile for throttle and
// brakes, and a sidestep to pass or avoid a car ahead.

import { Surface, maxYawRate } from './physics.ts';
import { clamp, moveToward, wrap } from './math.ts';
import type { Car } from './car.ts';

export class AIDriver {
	readonly car: Car;
	/** Share of the ideal corner speed. */
	skill: number;
	/** Metres off the racing line, so the field doesn't run nose to tail. */
	lineBias: number;
	private avoid = 0;
	private stuck = 0;

	constructor(car: Car, skill: number, lineBias: number) {
		this.car = car;
		this.skill = skill;
		this.lineBias = lineBias;
	}

	drive(dt: number, cars: readonly Car[]): void {
		const car = this.car;
		const track = car.track;
		const v = car.speed();
		const s = car.trackS;
		const limit = this.traffic(dt, cars);

		const look = 9 + v * 0.42;
		let offset = track.racingOffsetAt(s + look) + this.lineBias + this.avoid;
		offset = clamp(offset, -track.halfWidth + 1.3, track.halfWidth - 1.3);
		const p = track.pointAt(s + look, offset);
		const toX = p.x - car.x;
		const toY = p.y - car.y;
		const ahead = toX * car.fwdX + toY * car.fwdY;
		const side = toX * car.leftX + toY * car.leftY;
		const curve = (2 * side) / Math.max(toX * toX + toY * toY, 1);
		car.steer = clamp((curve * v) / maxYawRate(Math.max(v, 1)), -1, 1);
		if (ahead < 0) car.steer = Math.sign(side) || 1; // facing the wrong way: turn round

		let target = Math.min(track.speedAt(s + 3 + v * 0.12) * this.skill, limit);
		if (car.surface === Surface.GRASS || car.surface === Surface.GRAVEL)
			target = Math.min(target, 30);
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

	// Sidestep round a slower car ahead, and don't drive into it when there is no room.
	// Returns a speed limit (m/s) for following.
	private traffic(dt: number, cars: readonly Car[]): number {
		const car = this.car;
		const track = car.track;
		let limit = Infinity;
		let want = 0;
		for (const other of cars) {
			if (other === car || other.retired || other.ghost > 0) continue;
			const gap = wrap(other.trackS - car.trackS, -track.length * 0.5, track.length * 0.5);
			if (gap < -4 || gap > 30) continue;
			const side = other.lateral - car.lateral;
			if (Math.abs(side) > 3.2) continue;
			// Move away to the side with more road.
			const roomLeft = track.halfWidth - other.lateral;
			const roomRight = track.halfWidth + other.lateral;
			let dodge = roomLeft > roomRight ? 1 : -1;
			if (Math.abs(side) > 0.5) dodge = -Math.sign(side);
			want = other.lateral + dodge * 3.4 - (car.lateral - this.avoid);
			if (gap > 0 && gap < 14 && Math.abs(side) < 2.2)
				limit = Math.min(limit, other.speed() - 1 + gap * 0.3);
		}
		this.avoid = moveToward(this.avoid, clamp(want, -6, 6), dt * (want !== 0 ? 4 : 1.5));
		return limit < Infinity ? Math.max(limit, 5) : Infinity;
	}
}
