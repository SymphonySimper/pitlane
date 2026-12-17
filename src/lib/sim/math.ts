// Small numeric helpers, matching the Godot built-ins the sim was first written with.

export type Vec2 = { x: number; y: number };

export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Always 0 .. m, also for negative v. */
export const mod = (v: number, m: number): number => ((v % m) + m) % m;
/** v wrapped into lo .. hi. */
export const wrap = (v: number, lo: number, hi: number): number => lo + mod(v - lo, hi - lo);
export const moveToward = (from: number, to: number, step: number): number =>
	Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
export const angleDiff = (from: number, to: number): number => wrap(to - from, -Math.PI, Math.PI);
export const lerpAngle = (a: number, b: number, t: number): number => a + angleDiff(a, b) * t;
export const rotateToward = (from: number, to: number, step: number): number => {
	const d = angleDiff(from, to);
	return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
};
/** Share of the way to go in `dt` seconds when closing in on something at `rate` per second. */
export const smooth = (rate: number, dt: number): number => 1 - Math.exp(-dt * rate);

/** A seeded generator (mulberry32), for tests and anything that must repeat. */
export function seeded(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const rand = (lo: number, hi: number, random: () => number = Math.random): number =>
	lo + (hi - lo) * random();
