// A track's centreline data: where cars are, what they drive on, where the walls stand.
//
// Each track lives in static/tracks/<id>/, written by tools/baku/track.js: circuit.json (this data),
// track.glb (the models) and scenery.json (where the props go). The same script modelled the meshes, so
// data and visuals agree. Tracks are flat: positions are (x, z) on the ground plane, as `Vec2 {x, y}`.
// Samples are `step` metres apart. Offsets are lateral metres, positive to the driver's left.

import { BRAKE_ACCEL, Surface, TOP_SPEED, cornerAccel } from './physics.ts';
import { fposmod, lerp, posmod, type Vec2 } from './math.ts';
import type { TrackId } from './config.ts';

export type CircuitData = {
	id: string;
	name: string;
	biome: string;
	length: number;
	step: number;
	half_width: number;
	kerb_width: number;
	points: [number, number][];
	wall_left: number[];
	wall_right: number[];
	kerb_left: number[];
	kerb_right: number[];
	gravel_left: number[];
	gravel_right: number[];
	racing_line: number[];
	grid: { pos: [number, number]; dir: [number, number] }[];
};

export type GridSlot = { pos: Vec2; dir: Vec2 };

export class Track {
	readonly id: TrackId;
	readonly name: string;
	readonly biome: string;
	readonly length: number;
	readonly step: number;
	readonly halfWidth: number;
	readonly kerbWidth: number;
	readonly count: number;
	/** Centreline points, unit tangents and left normals, as separate x and y arrays. */
	readonly px: Float64Array;
	readonly py: Float64Array;
	readonly tx: Float64Array;
	readonly ty: Float64Array;
	readonly lx: Float64Array;
	readonly ly: Float64Array;
	readonly wallLeft: Float64Array;
	readonly wallRight: Float64Array;
	readonly kerbLeft: Uint8Array;
	readonly kerbRight: Uint8Array;
	readonly gravelLeft: Uint8Array;
	readonly gravelRight: Uint8Array;
	readonly racingLine: Float64Array;
	/** Fastest safe speed (m/s) at each sample on the racing line, braking included. The AI drives to it. */
	readonly speedProfile: Float64Array;
	/** Pole first. */
	readonly grid: GridSlot[];

	constructor(d: CircuitData) {
		this.id = d.id as TrackId;
		this.name = d.name;
		this.biome = d.biome;
		this.length = d.length;
		this.step = d.step;
		this.halfWidth = d.half_width;
		this.kerbWidth = d.kerb_width;
		const n = (this.count = d.points.length);
		this.px = new Float64Array(n);
		this.py = new Float64Array(n);
		for (let i = 0; i < n; i++) {
			const p = d.points[i]!;
			this.px[i] = p[0];
			this.py[i] = p[1];
		}
		this.tx = new Float64Array(n);
		this.ty = new Float64Array(n);
		this.lx = new Float64Array(n);
		this.ly = new Float64Array(n);
		for (let i = 0; i < n; i++) {
			const a = posmod(i - 1, n);
			const b = (i + 1) % n;
			let x = this.px[b]! - this.px[a]!;
			let y = this.py[b]! - this.py[a]!;
			const l = Math.hypot(x, y) || 1;
			x /= l;
			y /= l;
			this.tx[i] = x;
			this.ty[i] = y;
			this.lx[i] = y;
			this.ly[i] = -x;
		}
		this.wallLeft = Float64Array.from(d.wall_left);
		this.wallRight = Float64Array.from(d.wall_right);
		this.kerbLeft = Uint8Array.from(d.kerb_left);
		this.kerbRight = Uint8Array.from(d.kerb_right);
		this.gravelLeft = Uint8Array.from(d.gravel_left);
		this.gravelRight = Uint8Array.from(d.gravel_right);
		this.racingLine = Float64Array.from(d.racing_line);
		this.grid = d.grid.map((g) => {
			const l = Math.hypot(g.dir[0], g.dir[1]) || 1;
			return { pos: { x: g.pos[0], y: g.pos[1] }, dir: { x: g.dir[0] / l, y: g.dir[1] / l } };
		});
		this.speedProfile = new Float64Array(n);
		this.computeSpeedProfile();
	}

	private dist2(i: number, x: number, y: number): number {
		const dx = this.px[i]! - x;
		const dy = this.py[i]! - y;
		return dx * dx + dy * dy;
	}

	/**
	 * Nearest sample to (x, y). With a `hint` (the car's last sample) it walks from there, a few lookups
	 * per tick; without one it searches the whole lap.
	 */
	locate(x: number, y: number, hint = -1): number {
		const n = this.count;
		if (hint < 0) {
			let best = 0;
			let bestD = Infinity;
			for (let i = 0; i < n; i++) {
				const d = this.dist2(i, x, y);
				if (d < bestD) {
					best = i;
					bestD = d;
				}
			}
			return best;
		}
		let best = hint;
		let bestD = this.dist2(hint, x, y);
		for (const dir of [1, -1]) {
			let i = best;
			for (;;) {
				const j = posmod(i + dir, n);
				const d = this.dist2(j, x, y);
				if (d >= bestD) break;
				best = j;
				bestD = d;
				i = j;
			}
		}
		return best;
	}

	lateral(x: number, y: number, i: number): number {
		return (x - this.px[i]!) * this.lx[i]! + (y - this.py[i]!) * this.ly[i]!;
	}

	/** Distance along the lap from the start line, 0 .. length. */
	distanceAlong(x: number, y: number, i: number): number {
		const along = (x - this.px[i]!) * this.tx[i]! + (y - this.py[i]!) * this.ty[i]!;
		return fposmod(i * this.step + along, this.length);
	}

	surfaceAt(i: number, offset: number): Surface {
		const a = Math.abs(offset);
		if (a <= this.halfWidth) return Surface.ASPHALT;
		const left = offset > 0;
		if (a <= this.halfWidth + this.kerbWidth && (left ? this.kerbLeft[i] : this.kerbRight[i]))
			return Surface.KERB;
		if (
			a > this.halfWidth + this.kerbWidth + 2 &&
			(left ? this.gravelLeft[i] : this.gravelRight[i])
		)
			return Surface.GRAVEL;
		return Surface.GRASS;
	}

	private at(s: number): [number, number, number] {
		const f = fposmod(s, this.length) / this.step;
		const i = Math.floor(f) % this.count;
		return [i, (i + 1) % this.count, f - Math.floor(f)];
	}

	pointAt(s: number, offset = 0): Vec2 {
		const [i, j, t] = this.at(s);
		let nx = lerp(this.lx[i]!, this.lx[j]!, t);
		let ny = lerp(this.ly[i]!, this.ly[j]!, t);
		const l = Math.hypot(nx, ny) || 1;
		nx /= l;
		ny /= l;
		return {
			x: lerp(this.px[i]!, this.px[j]!, t) + nx * offset,
			y: lerp(this.py[i]!, this.py[j]!, t) + ny * offset
		};
	}

	tangentAt(s: number): Vec2 {
		const [i, j, t] = this.at(s);
		const x = lerp(this.tx[i]!, this.tx[j]!, t);
		const y = lerp(this.ty[i]!, this.ty[j]!, t);
		const l = Math.hypot(x, y) || 1;
		return { x: x / l, y: y / l };
	}

	racingOffsetAt(s: number): number {
		return this.sample(this.racingLine, s);
	}

	speedAt(s: number): number {
		return this.sample(this.speedProfile, s);
	}

	private sample(values: Float64Array, s: number): number {
		const [i, j, t] = this.at(s);
		return lerp(values[i]!, values[j]!, t);
	}

	// Corner speed that takes most of a full-lock turn, leaving some steering to correct with, then braking curves
	// swept backwards round the lap so every corner is reached at a speed the car can make.
	private computeSpeedProfile(): void {
		const n = this.count;
		const lx = new Float64Array(n);
		const ly = new Float64Array(n);
		for (let i = 0; i < n; i++) {
			lx[i] = this.px[i]! + this.lx[i]! * this.racingLine[i]!;
			ly[i] = this.py[i]! + this.ly[i]! * this.racingLine[i]!;
		}
		const sp = this.speedProfile;
		for (let i = 0; i < n; i++) {
			const a = posmod(i - 4, n);
			const c = (i + 4) % n;
			const k = curvature(lx[a]!, ly[a]!, lx[i]!, ly[i]!, lx[c]!, ly[c]!);
			// v^2 * k = 0.8 * cornerAccel(v), settled by iteration: cornerAccel barely changes with v.
			let v = TOP_SPEED;
			for (let m = 0; m < 4; m++) v = Math.sqrt((0.8 * cornerAccel(v)) / Math.max(k, 1e-5));
			sp[i] = Math.min(v, TOP_SPEED);
		}
		for (let pass = 0; pass < 2; pass++) {
			for (let m = 0; m < n; m++) {
				const i = n - 1 - m;
				const next = sp[(i + 1) % n]!;
				const decel = BRAKE_ACCEL * 0.6;
				sp[i] = Math.min(sp[i]!, Math.sqrt(next * next + 2 * decel * this.step));
			}
		}
	}
}

function curvature(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
	const area2 = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
	const d =
		Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(ax - cx, ay - cy);
	return d < 1e-6 ? 0 : (2 * area2) / d;
}
