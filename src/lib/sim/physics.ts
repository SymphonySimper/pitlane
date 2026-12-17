// Car and surface constants, shared by the car model and the track's speed profile.
//
// The handling is arcade, in the spirit of Trackmania: the car turns the moment you steer, grips hard and
// never spins. Accelerations are in m/s^2, speeds in m/s, rates per second.

import { clamp } from './math.ts';

export const Surface = { ASPHALT: 0, KERB: 1, GRASS: 2, GRAVEL: 3 } as const;
export type Surface = (typeof Surface)[keyof typeof Surface];
export const isOffRoad = (s: Surface): boolean => s === Surface.GRASS || s === Surface.GRAVEL;

export const TOP_SPEED = 95;
export const REVERSE_SPEED = 14;
export const REVERSE_ACCEL = 12;
export const LAUNCH_ACCEL = 17; // flat out from a standstill, until POWER is the limit
export const POWER = 775; // watts per kilogram
export const DRAG = 0.00098; // m/s^2 per (m/s)^2
export const ROLLING = 1.2; // slows a coasting car
export const BRAKE_ACCEL = 34;
/** Tightest turn, at low speed. */
export const TURN_RADIUS = 7.5;
/** How fast the car takes up the turn you ask for. */
export const TURN_RESPONSE = 16;
/** How fast sideways motion turns into forward motion, gripping and drifting. */
export const GRIP_RATE = 11;
export const DRIFT_RATE = 3;
/** Off the throttle the car turns this much tighter, to save a corner taken a little too fast. */
export const LIFT_TURN = 0.1;
/** Sideways grip over what a full-lock turn needs, so steering alone never makes the car slide. */
export const GRIP_MARGIN = 1.35;
/** Drifting: brake while turning. It turns this much tighter, up to this angle. */
export const DRIFT_TURN = 2;
export const DRIFT_ANGLE = 0.7;
export const DRIFT_SPEED = 14; // slowest speed that starts one
export const HALF_WIDTH = 1.0;
export const CONTACT_RADIUS = 1.05; // two circles per car, front and back
export const CONTACT_OFFSET = 1.35;
export const CONTACT_TWIST = 0.1; // rad/s of turn per m/s of a knock at the nose or tail
export const WALL_FRICTION = 0.35; // speed lost along a barrier per m/s of speed into it
export const WALL_PIVOT = 2.6; // rad/s a car nosed into a barrier turns to run along it
export const SUBSTEPS = 2;
export const GEAR_TOP = [0, 24, 35, 46, 56, 66, 76, 86, 97]; // m/s at the redline
export const IDLE_RPM = 4000;
export const REDLINE = 12000;
export const INTERP_DELAY = 0.1;
export const STATE_SIZE = 10; // floats in a network snapshot

/** What powerups do to a car (see items.ts). A snapshot carries the ones that are on, as bits. */
export const Effect = { BOOST: 0, SLIP: 1, BUBBLE: 2, AIR: 3, GIANT: 4, REEL: 5 } as const;
export type Effect = (typeof Effect)[keyof typeof Effect];
/** How long each lasts, in seconds. */
export const EFFECT_TIME = [1.8, 1.1, 12, 0.9, 6, 3];
export const BOOST_ACCEL = 28;
export const BOOST_SPEED = 118; // no pushing beyond this
export const REEL_ACCEL = 16;
/** A slide: less grip and power, but the steering still works, so it costs time rather than the race. */
export const SLIP_GRIP = 0.62;
export const SLIP_POWER = 0.3;
export const SLIP_DRAG = 18;
/** Seconds a car can't slide again after a slide, or after a bubble took it. */
export const SLIP_SAFE = 1.2;
export const GIANT_SIZE = 1.6;

/** Grip, and extra drag (deceleration per m/s, constant deceleration), per surface. */
export const SURFACE_GRIP = [1.0, 1.0, 0.72, 0.6];
export const SURFACE_DRAG: readonly (readonly [number, number])[] = [
	[0, 0],
	[0, 0],
	[0.4, 3],
	[0.5, 5]
];

/** Sideways acceleration of a full-lock turn. */
export const cornerAccel = (spd: number): number => 28 + 0.16 * spd;

/** Full-lock turn rate (rad/s): a fixed radius when slow, then whatever cornerAccel allows. */
export const maxYawRate = (spd: number): number =>
	Math.min(spd / TURN_RADIUS, cornerAccel(spd) / Math.max(spd, 1));

/** Front wheel angle as drawn, in radians. */
export const wheelAngle = (steer: number, spd: number): number =>
	steer * clamp(0.5 / (1 + spd / 45), 0.16, 0.5);
