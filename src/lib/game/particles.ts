// Pooled CPU particles drawn as one Points object per kind: dust off the grass, tyre smoke, sparks.
// Each kind is a single draw call however many cars emit it.

import * as THREE from 'three';

type Kind = {
	max: number;
	life: [number, number];
	speed: [number, number];
	/** Cone half-angle (degrees) around the emit direction. */
	spread: number;
	gravity: number;
	damping: number;
	/** Metres across, at birth and at death. */
	size: [number, number];
	sizeJitter: [number, number];
	start: [number, number, number, number];
	end: [number, number, number, number];
	additive: boolean;
	soft: boolean;
};

const KINDS = {
	dust: {
		max: 1024,
		life: [0.8, 1.0],
		speed: [1, 3],
		spread: 35,
		gravity: 0.4,
		damping: 0,
		size: [1.4, 1.6],
		sizeJitter: [0.8, 1.8],
		start: [0.72, 0.62, 0.42, 0.4],
		end: [0.72, 0.62, 0.42, 0],
		additive: false,
		soft: true
	},
	smoke: {
		max: 2048,
		life: [1.1, 1.4],
		speed: [0.8, 2],
		spread: 40,
		gravity: 0.8,
		damping: 1.5,
		size: [0.65, 2.9],
		sizeJitter: [0.9, 1.6],
		start: [0.95, 0.95, 0.97, 0.44],
		end: [0.95, 0.95, 0.97, 0],
		additive: false,
		soft: true
	},
	sparks: {
		max: 1024,
		life: [0.3, 0.45],
		speed: [4, 9],
		spread: 80,
		gravity: -14,
		damping: 0,
		size: [0.12, 0.12],
		sizeJitter: [0.5, 1],
		start: [1, 1, 0.8, 1],
		end: [1, 0.35, 0.05, 0],
		additive: true,
		soft: false
	}
} satisfies Record<string, Kind>;

export type ParticleKind = keyof typeof KINDS;

const VERT = /* glsl */ `
attribute float size;
attribute vec4 tint;
uniform float scale;
varying vec4 vTint;
void main() {
	vTint = tint;
	vec4 mv = modelViewMatrix * vec4( position, 1.0 );
	gl_Position = projectionMatrix * mv;
	gl_PointSize = size * scale / max( -mv.z, 0.1 );
}`;

const FRAG = /* glsl */ `
varying vec4 vTint;
uniform float soft;
void main() {
	float d = length( gl_PointCoord - 0.5 ) * 2.0;
	float a = soft > 0.5 ? 1.0 - d : 1.0 - step( 1.0, d );
	if ( a <= 0.0 ) discard;
	gl_FragColor = vec4( vTint.rgb, vTint.a * a );
	#include <colorspace_fragment>
}`;

class Pool {
	readonly points: THREE.Points;
	private readonly kind: Kind;
	private readonly pos: Float32Array;
	private readonly vel: Float32Array;
	private readonly age: Float32Array;
	private readonly life: Float32Array;
	private readonly grow: Float32Array;
	private readonly sizes: Float32Array;
	private readonly tints: Float32Array;
	private readonly geometry: THREE.BufferGeometry;
	private count = 0;
	private readonly start = new THREE.Color();
	private readonly end = new THREE.Color();

	constructor(kind: Kind, scale: { value: number }) {
		this.kind = kind;
		const n = kind.max;
		this.pos = new Float32Array(n * 3);
		this.vel = new Float32Array(n * 3);
		this.age = new Float32Array(n);
		this.life = new Float32Array(n);
		this.grow = new Float32Array(n);
		this.sizes = new Float32Array(n);
		this.tints = new Float32Array(n * 4);
		this.geometry = new THREE.BufferGeometry();
		this.geometry.setAttribute(
			'position',
			new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)
		);
		this.geometry.setAttribute(
			'size',
			new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage)
		);
		this.geometry.setAttribute(
			'tint',
			new THREE.BufferAttribute(this.tints, 4).setUsage(THREE.DynamicDrawUsage)
		);
		this.geometry.setDrawRange(0, 0);
		const material = new THREE.ShaderMaterial({
			vertexShader: VERT,
			fragmentShader: FRAG,
			uniforms: { scale, soft: { value: kind.soft ? 1 : 0 } },
			transparent: true,
			depthWrite: false,
			blending: kind.additive ? THREE.AdditiveBlending : THREE.NormalBlending
		});
		this.points = new THREE.Points(this.geometry, material);
		this.points.frustumCulled = false;
		this.points.renderOrder = 2;
		// The colours are sRGB; the shader works in linear.
		this.start.setRGB(kind.start[0], kind.start[1], kind.start[2], THREE.SRGBColorSpace);
		this.end.setRGB(kind.end[0], kind.end[1], kind.end[2], THREE.SRGBColorSpace);
	}

	/** One particle at (x, y, z), heading roughly along the unit vector (dx, dy, dz). */
	emit(x: number, y: number, z: number, dx: number, dy: number, dz: number): void {
		const k = this.kind;
		if (this.count >= k.max) return;
		const i = this.count++;
		// A random direction inside the cone round d.
		const cone = (k.spread * Math.PI) / 180;
		const cosA = 1 - Math.random() * (1 - Math.cos(cone));
		const sinA = Math.sqrt(1 - cosA * cosA);
		const phi = Math.random() * Math.PI * 2;
		// Any vector not parallel to d, crossed twice, gives an orthonormal basis.
		let ux = -dz;
		let uy = 0;
		let uz = dx;
		if (Math.abs(dy) > 0.9) {
			ux = 1;
			uy = 0;
			uz = 0;
		}
		let l = Math.hypot(ux, uy, uz);
		ux /= l;
		uy /= l;
		uz /= l;
		const vx = dy * uz - dz * uy;
		const vy = dz * ux - dx * uz;
		const vz = dx * uy - dy * ux;
		const c = Math.cos(phi) * sinA;
		const s = Math.sin(phi) * sinA;
		const speed = k.speed[0] + Math.random() * (k.speed[1] - k.speed[0]);
		l = speed;
		this.pos[i * 3] = x;
		this.pos[i * 3 + 1] = y;
		this.pos[i * 3 + 2] = z;
		this.vel[i * 3] = (dx * cosA + ux * c + vx * s) * l;
		this.vel[i * 3 + 1] = (dy * cosA + uy * c + vy * s) * l;
		this.vel[i * 3 + 2] = (dz * cosA + uz * c + vz * s) * l;
		this.age[i] = 0;
		this.life[i] = k.life[0] + Math.random() * (k.life[1] - k.life[0]);
		this.grow[i] = k.sizeJitter[0] + Math.random() * (k.sizeJitter[1] - k.sizeJitter[0]);
	}

	update(dt: number): void {
		const k = this.kind;
		const damp = Math.exp(-k.damping * dt);
		let n = this.count;
		for (let i = 0; i < n;) {
			this.age[i]! += dt;
			const t = this.age[i]! / this.life[i]!;
			if (t >= 1) {
				// Swap the last live particle into this slot.
				n--;
				this.copy(n, i);
				continue;
			}
			const o = i * 3;
			this.vel[o]! *= damp;
			this.vel[o + 1] = this.vel[o + 1]! * damp + k.gravity * dt;
			this.vel[o + 2]! *= damp;
			this.pos[o]! += this.vel[o]! * dt;
			this.pos[o + 1]! += this.vel[o + 1]! * dt;
			this.pos[o + 2]! += this.vel[o + 2]! * dt;
			this.sizes[i] = (k.size[0] + (k.size[1] - k.size[0]) * t) * this.grow[i]!;
			const q = i * 4;
			this.tints[q] = this.start.r + (this.end.r - this.start.r) * t;
			this.tints[q + 1] = this.start.g + (this.end.g - this.start.g) * t;
			this.tints[q + 2] = this.start.b + (this.end.b - this.start.b) * t;
			this.tints[q + 3] = k.start[3] + (k.end[3] - k.start[3]) * t;
			i++;
		}
		this.count = n;
		this.geometry.setDrawRange(0, n);
		for (const name of ['position', 'size', 'tint']) {
			const attr = this.geometry.getAttribute(name) as THREE.BufferAttribute;
			attr.clearUpdateRanges();
			attr.addUpdateRange(0, n * attr.itemSize);
			attr.needsUpdate = true;
		}
	}

	private copy(from: number, to: number): void {
		if (from === to) return;
		for (let c = 0; c < 3; c++) {
			this.pos[to * 3 + c] = this.pos[from * 3 + c]!;
			this.vel[to * 3 + c] = this.vel[from * 3 + c]!;
		}
		this.age[to] = this.age[from]!;
		this.life[to] = this.life[from]!;
		this.grow[to] = this.grow[from]!;
	}

	clear(): void {
		this.count = 0;
		this.geometry.setDrawRange(0, 0);
	}
}

export class Particles {
	readonly group = new THREE.Group();
	/** Pixels per metre at 1 m from the camera; set from the viewport and field of view. */
	readonly scale = { value: 600 };
	private readonly pools: Record<ParticleKind, Pool>;

	constructor() {
		this.pools = {
			dust: new Pool(KINDS.dust, this.scale),
			smoke: new Pool(KINDS.smoke, this.scale),
			sparks: new Pool(KINDS.sparks, this.scale)
		};
		for (const pool of Object.values(this.pools)) this.group.add(pool.points);
	}

	emit(
		kind: ParticleKind,
		x: number,
		y: number,
		z: number,
		dx: number,
		dy: number,
		dz: number
	): void {
		this.pools[kind].emit(x, y, z, dx, dy, dz);
	}

	update(dt: number): void {
		for (const pool of Object.values(this.pools)) pool.update(dt);
	}

	clear(): void {
		for (const pool of Object.values(this.pools)) pool.clear();
	}

	resize(height: number, fovDeg: number): void {
		this.scale.value = height / (2 * Math.tan((fovDeg * Math.PI) / 360));
	}
}
