// Follows a car: a near chase view, a far chase view and a cockpit view. Moved once per drawn frame, from
// the car's interpolated pose, so it is smooth at any refresh rate.

import * as THREE from 'three';
import { Surface } from '#lib/sim/physics.ts';
import { clamp, lerpAngle, moveToward, smooth } from '#lib/sim/math.ts';
import type { CarAnim } from './carView.ts';

export const View = { CHASE: 0, FAR: 1, COCKPIT: 2 } as const;
export type View = (typeof View)[keyof typeof View];

const CHASE = [
	{ distance: 6.5, height: 2.1, look: 1.0 },
	{ distance: 10.5, height: 3.4, look: 1.2 }
];

export class ChaseCamera {
	readonly camera = new THREE.PerspectiveCamera(68, 1, 0.1, 3200);
	/** Where the camera is looking: the middle of the shadow box. */
	readonly focus = new THREE.Vector3();
	view: View = View.CHASE;
	private target: CarAnim | null = null;
	private heading = 0;
	private shakeAmount = 0;
	private readonly at = new THREE.Vector3();

	follow(target: CarAnim): void {
		if (this.target === target) return;
		this.target = target;
		this.snap();
	}

	snap(): void {
		if (this.target) this.heading = this.target.car.heading;
	}

	cycle(): void {
		this.view = ((this.view + 1) % 3) as View;
		this.snap();
	}

	impact(strength: number): void {
		this.shake(clamp(strength * 0.01, 0.03, 0.2));
	}

	private shake(amount: number): void {
		this.shakeAmount = Math.max(this.shakeAmount, amount);
	}

	update(dt: number): void {
		const t = this.target;
		if (!t) return;
		const { car, x, z } = t;
		const spd = car.speed();
		// In a drift, look partly where the car is going rather than where it points.
		const slide = car.forwardSpeed() > 8 ? Math.atan2(car.sideSpeed(), car.forwardSpeed()) : 0;
		this.heading = lerpAngle(this.heading, t.heading + slide * 0.5, smooth(9, dt));
		if (car.surface !== Surface.ASPHALT && spd > 8)
			this.shake(car.surface === Surface.KERB ? 0.015 : 0.03);
		this.shakeAmount = moveToward(this.shakeAmount, 0, dt * 0.4);
		const jx = (Math.random() * 2 - 1) * this.shakeAmount;
		const jy = (Math.random() * 2 - 1) * this.shakeAmount;
		const cam = this.camera;

		if (this.view === View.COCKPIT) {
			const fx = -Math.sin(t.heading);
			const fz = -Math.cos(t.heading);
			cam.position.set(x + fx * 0.15 + jx * 0.5, 1.22 + jy * 0.5, z + fz * 0.15);
			this.at.copy(cam.position);
			this.at.x += fx * 10;
			this.at.y -= 0.6;
			this.at.z += fz * 10;
			cam.fov = 78 + spd * 0.08;
			this.focus.set(x + fx * 25, 0, z + fz * 25);
		} else {
			const fx = -Math.sin(this.heading);
			const fz = -Math.cos(this.heading);
			const s = CHASE[this.view]!;
			const dist = s.distance + spd * 0.012;
			cam.position.set(x - fx * dist + jx, s.height + jy, z - fz * dist);
			this.at.set(x + fx * 3, s.look, z + fz * 3);
			cam.fov = 68 + spd * 0.16;
			this.focus.set(x + fx * 25, 0, z + fz * 25);
		}
		cam.lookAt(this.at);
		cam.updateProjectionMatrix();
	}
}
