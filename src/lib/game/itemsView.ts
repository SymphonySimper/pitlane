// Draws everything the powerups put in the world: the gift boxes over the road, the puddles, a horn's
// shockwave, the bubbles round shielded cars and the plunger's tow line. Every kind of thing is one
// InstancedMesh (the boxes come from static/models/items.glb, made by Baku), so the whole lot costs a
// handful of draw calls however many there are. Matrices are reused from frame to frame.

import * as THREE from 'three';
import {
	BLAST_TIME,
	HORN_RADIUS,
	MAX_PUDDLES,
	PUDDLE_RADIUS,
	PUDDLE_SPREADS,
	PUDDLE_TIME,
	type Items
} from '#lib/sim/items.ts';
import { Effect, EFFECT_TIME } from '#lib/sim/physics.ts';
import { TAU, clamp, rand } from '#lib/sim/math.ts';
import type { CarAnim } from './carView.ts';
import { instances, shared, time } from './materials.ts';
import type { Particles } from './particles.ts';

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const FWD_Z = new THREE.Vector3(0, 0, 1);

/** How far a puddle reaches: the radius that slips a car. */
const PUDDLE_REACH = PUDDLE_RADIUS + 0.6;
/** Seconds a puddle takes to dry up at the very end of its life (it stays full size until then). */
const PUDDLE_DRY = 0.3;
const PUDDLE_Y = 0.035;
/** Boxes float this high over the road and bob a little. */
const BOX_Y = 1.0;
const BOX_BOB = 0.12;
const BOX_SPIN = 1.7;
/** Seconds a broken box takes to pop back in. */
const BOX_POP = 0.22;
/** Bubbles: radius round a normal car, and how fast they pop in. */
const BUBBLE_RADIUS = 2.05;
const BUBBLE_IN = 0.2;
const ROPE_RADIUS = 0.085;
/** More horns than this in half a second and the extra rings are simply not drawn. */
const MAX_BLASTS = 24;

const PUDDLE_VERT = /* glsl */ `
uniform float uTime;
varying vec2 vLocal;
void main() {
	vLocal = position.xz;
	#ifdef USE_INSTANCING
		vec4 world = modelMatrix * instanceMatrix * vec4( position, 1.0 );
	#else
		vec4 world = modelMatrix * vec4( position, 1.0 );
	#endif
	gl_Position = projectionMatrix * viewMatrix * world;
}`;

const PUDDLE_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vLocal;
void main() {
	float r = length( vLocal );
	float edge = 1.0 - smoothstep( 0.88, 1.0, r );
	if ( edge <= 0.0 ) discard;
	float ang = atan( vLocal.y, vLocal.x );
	// Ripples spreading out from the middle, wobbled so they don't look stamped on.
	float wave = r * 15.0 - uTime * 4.5 + sin( ang * 3.0 + r * 4.0 ) * 1.3;
	float rings = sin( wave );
	float foam = smoothstep( 0.62, 0.86, r + rings * 0.06 ) * ( 0.72 + 0.28 * rings );
	// smoothstep needs its edges the right way up: these are 1 at the middle of each shine, 0 outside.
	float shine1 = 1.0 - smoothstep( 0.0, 0.22, length( ( vLocal - vec2( -0.28, 0.26 ) ) * vec2( 1.0, 1.7 ) ) );
	float shine2 = 1.0 - smoothstep( 0.0, 0.10, length( ( vLocal - vec2( 0.30, -0.24 ) ) * vec2( 1.0, 1.5 ) ) );
	float glint = shine1 * 0.75 + shine2 * 0.6;
	vec3 deep = vec3( 0.015, 0.11, 0.34 );
	vec3 light = vec3( 0.22, 0.5, 0.82 );
	vec3 col = mix( deep, light, clamp( foam * 0.9 + rings * 0.05, 0.0, 1.0 ) );
	col = mix( col, vec3( 0.85, 0.95, 1.0 ), glint );
	gl_FragColor = vec4( col, edge * clamp( 0.82 + 0.18 * foam + glint * 0.2, 0.0, 1.0 ) );
	#include <colorspace_fragment>
}`;

const BUBBLE_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main() {
	#ifdef USE_INSTANCING
		vec4 world = modelMatrix * instanceMatrix * vec4( position, 1.0 );
		vN = normalize( mat3( modelMatrix ) * mat3( instanceMatrix ) * normal );
	#else
		vec4 world = modelMatrix * vec4( position, 1.0 );
		vN = normalize( mat3( modelMatrix ) * normal );
	#endif
	vV = normalize( cameraPosition - world.xyz );
	gl_Position = projectionMatrix * viewMatrix * world;
}`;

const BUBBLE_FRAG = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main() {
	vec3 n = normalize( vN );
	vec3 v = normalize( vV );
	float facing = abs( dot( n, v ) );
	float rim = smoothstep( 0.2, 1.0, 1.0 - facing );
	// A soap film: bands of colour that turn with the angle round the bubble.
	vec3 hue = 0.5 + 0.5 * cos( 6.2831 * ( ( 1.0 - facing ) * 0.8 + n.y * 0.25 + vec3( 0.0, 0.33, 0.67 ) ) );
	vec3 col = mix( vec3( 0.6, 0.85, 1.0 ), hue, 0.5 ) * ( 0.4 + rim * 0.85 );
	// A bright window-shaped shine near the top.
	float hi = smoothstep( 0.955, 0.995, dot( n, normalize( v + vec3( 0.3, 0.55, 0.2 ) ) ) );
	col += hi;
	gl_FragColor = vec4( col, 0.07 + rim * 0.62 + hi * 0.5 );
	#include <colorspace_fragment>
}`;

export class ItemsView {
	readonly group = new THREE.Group();
	private readonly sim: Items;
	private readonly anims: readonly CarAnim[];
	/** One InstancedMesh per part of the gift box model (paper, ribbon), all sharing the same matrices. */
	private readonly boxes: THREE.InstancedMesh[] = [];
	private readonly boxGone: Uint8Array;
	private readonly boxAppear: Float32Array;
	private readonly puddles: THREE.InstancedMesh;
	private readonly blasts: THREE.InstancedMesh;
	private readonly bubbles: THREE.InstancedMesh;
	private readonly ropes: THREE.InstancedMesh;
	private lastPuddle = 0;

	// Scratch values, so an update allocates nothing.
	private readonly at = new THREE.Vector3();
	private readonly to = new THREE.Vector3();
	private readonly dir = new THREE.Vector3();
	private readonly pos = new THREE.Vector3();
	private readonly scale = new THREE.Vector3();
	private readonly quat = new THREE.Quaternion();
	private readonly mat = new THREE.Matrix4();
	private readonly euler = new THREE.Euler();
	private readonly color = new THREE.Color();

	constructor(model: THREE.Object3D, sim: Items, anims: readonly CarAnim[]) {
		this.sim = sim;
		this.anims = anims;
		const boxes = sim.boxes;
		this.boxGone = new Uint8Array(boxes.length);
		this.boxAppear = new Float32Array(boxes.length).fill(BOX_POP); // whole from the first frame
		model.getObjectByName('ItemBox')?.traverse((node) => {
			if (!(node instanceof THREE.Mesh)) return;
			const mesh = instances(node, shared(node.material as THREE.Material, true), boxes.length);
			mesh.name = `ItemBox/${(node.material as THREE.Material).name}`;
			mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
			mesh.frustumCulled = false; // boxes run the whole length of the track
			this.boxes.push(mesh);
			this.group.add(mesh);
		});

		const puddleMat = new THREE.ShaderMaterial({
			vertexShader: PUDDLE_VERT,
			fragmentShader: PUDDLE_FRAG,
			uniforms: { uTime: time },
			transparent: true,
			depthWrite: false,
			polygonOffset: true,
			polygonOffsetFactor: -4,
			polygonOffsetUnits: -4
		});
		const disc = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
		this.puddles = new THREE.InstancedMesh(disc, puddleMat, MAX_PUDDLES);

		// Additive blending on black is invisible, so the ring fades by its instance colour alone.
		this.blasts = new THREE.InstancedMesh(
			new THREE.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2),
			new THREE.MeshBasicMaterial({
				color: 0xffffff,
				blending: THREE.AdditiveBlending,
				transparent: true,
				depthWrite: false,
				side: THREE.DoubleSide,
				toneMapped: false
			}),
			MAX_BLASTS
		);
		for (let i = 0; i < MAX_BLASTS; i++) this.blasts.setColorAt(i, this.color.setRGB(0, 0, 0));

		this.bubbles = new THREE.InstancedMesh(
			new THREE.SphereGeometry(1, 20, 12),
			new THREE.ShaderMaterial({
				vertexShader: BUBBLE_VERT,
				fragmentShader: BUBBLE_FRAG,
				transparent: true,
				depthWrite: false
			}),
			anims.length
		);
		this.ropes = new THREE.InstancedMesh(
			new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2),
			new THREE.MeshBasicMaterial({ color: 0xff4d6d, toneMapped: false }),
			anims.length
		);
		for (const mesh of [this.puddles, this.blasts, this.bubbles, this.ropes]) {
			for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, HIDDEN);
			mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
			mesh.frustumCulled = false; // a puddle or tow line can be anywhere on the track
			mesh.castShadow = false;
			mesh.receiveShadow = false;
			mesh.renderOrder = 1;
			this.group.add(mesh);
		}
	}

	/** Once a frame, after the cars are posed. */
	update(dt: number, particles: Particles): void {
		const t = time.value;
		const { sim, anims } = this;

		// --- Gift boxes: float, spin, pop out when broken and back in when they return.
		const boxes = sim.boxes;
		for (let i = 0; i < boxes.length; i++) {
			const box = boxes[i]!;
			if (box.gone > 0) {
				if (!this.boxGone[i]) {
					this.boxGone[i] = 1;
					this.burst(box.x, BOX_Y, box.y, particles);
				}
				this.boxAppear[i] = 0;
				for (const mesh of this.boxes) mesh.setMatrixAt(i, HIDDEN);
				continue;
			}
			if (this.boxGone[i]) {
				this.boxGone[i] = 0;
				this.boxAppear[i] = 0;
			}
			const pop = (this.boxAppear[i] = Math.min(this.boxAppear[i]! + dt, BOX_POP)) / BOX_POP;
			const u = pop - 1;
			const s = 1 + 2.2 * u * u * u + 1.2 * u * u; // springs in with a little overshoot
			this.pos.set(box.x, BOX_Y + Math.sin(t * 2.3 + i * 0.9) * BOX_BOB, box.y);
			this.euler.set(0, t * BOX_SPIN + i * 1.7, Math.sin(t * 1.3 + i) * 0.08);
			this.quat.setFromEuler(this.euler);
			this.scale.setScalar(Math.max(s, 0));
			this.mat.compose(this.pos, this.quat, this.scale);
			for (const mesh of this.boxes) mesh.setMatrixAt(i, this.mat);
		}
		for (const mesh of this.boxes) mesh.instanceMatrix.needsUpdate = true;

		// --- Puddles: spread out where they landed, ripple, and dry up at the end.
		for (let i = 0; i < MAX_PUDDLES; i++) {
			const p = sim.puddles[i];
			if (!p) {
				this.puddles.setMatrixAt(i, HIDDEN);
				continue;
			}
			if (p.id > this.lastPuddle) {
				this.lastPuddle = p.id;
				this.splash(p.x, p.y, p.id, particles);
			}
			const grow = clamp(p.age / PUDDLE_SPREADS, 0, 1);
			const spread = 1 - (1 - grow) ** 3;
			const dry = clamp((PUDDLE_TIME - p.age) / PUDDLE_DRY, 0, 1);
			const s = PUDDLE_REACH * spread * (0.35 + 0.65 * dry);
			this.pos.set(p.x, PUDDLE_Y, p.y);
			this.quat.identity();
			this.scale.set(s, 1, s);
			this.puddles.setMatrixAt(i, this.mat.compose(this.pos, this.quat, this.scale));
		}
		this.puddles.instanceMatrix.needsUpdate = true;

		// --- Horns: a ring of sound racing out to the edge of the horn's reach and dying away.
		const blasts = sim.blasts;
		const colors = this.blasts.instanceColor!;
		for (let i = 0; i < MAX_BLASTS; i++) {
			const b = blasts[i];
			if (!b) {
				this.blasts.setMatrixAt(i, HIDDEN);
				this.color.setRGB(0, 0, 0);
				this.blasts.setColorAt(i, this.color);
				continue;
			}
			const u = clamp(b.age / BLAST_TIME, 0, 1);
			const s = 0.6 + (HORN_RADIUS - 0.6) * (1 - (1 - u) ** 3);
			this.pos.set(b.x, 0.09 + i * 0.002, b.y);
			this.quat.identity();
			this.scale.set(s, 1, s);
			this.blasts.setMatrixAt(i, this.mat.compose(this.pos, this.quat, this.scale));
			const k = (1 - u) ** 2;
			this.color.setRGB(k, 0.78 * k, 0.4 * k);
			this.blasts.setColorAt(i, this.color);
		}
		this.blasts.instanceMatrix.needsUpdate = true;
		colors.needsUpdate = true;

		// --- Bubbles round the shielded cars, riding with them.
		for (let i = 0; i < anims.length; i++) {
			const a = anims[i]!;
			const car = a.car;
			if (!a.visible || !car.has(Effect.BUBBLE)) {
				this.bubbles.setMatrixAt(i, HIDDEN);
				continue;
			}
			const elapsed = EFFECT_TIME[Effect.BUBBLE]! - car.effects[Effect.BUBBLE]!;
			const pop = clamp(elapsed / BUBBLE_IN, 0, 1);
			const s =
				BUBBLE_RADIUS * car.size * (0.55 + 0.45 * pop) * (1 + Math.sin(t * 3.1 + i) * 0.012);
			this.pos.set(a.x, 1.0 * car.size + a.y, a.z);
			this.quat.identity();
			this.scale.setScalar(s);
			this.bubbles.setMatrixAt(i, this.mat.compose(this.pos, this.quat, this.scale));
		}
		this.bubbles.instanceMatrix.needsUpdate = true;

		// --- Plunger lines: nose of the car being pulled to the tail of the one ahead.
		let ropes = 0;
		for (const a of anims) {
			const car = a.car;
			const to = car.reelTo;
			const b = to ? anims[to.index] : undefined;
			if (!car.has(Effect.REEL) || !a.visible || !b?.visible) continue;
			const fx = -Math.sin(a.heading);
			const fz = -Math.cos(a.heading);
			const tx = -Math.sin(b.heading);
			const tz = -Math.cos(b.heading);
			this.at.set(a.x + fx * 1.5 * car.size, 0.8 * car.size + a.y, a.z + fz * 1.5 * car.size);
			this.to.set(b.x - tx * 1.7 * to!.size, 0.75 * to!.size + b.y, b.z - tz * 1.7 * to!.size);
			this.dir.subVectors(this.to, this.at);
			const length = this.dir.length();
			if (length < 0.4) continue;
			this.dir.divideScalar(length);
			this.quat.setFromUnitVectors(FWD_Z, this.dir);
			this.pos.addVectors(this.at, this.to).multiplyScalar(0.5);
			const thick = ROPE_RADIUS * (1 + 0.18 * Math.sin(t * 34));
			this.scale.set(thick, thick, length);
			this.ropes.setMatrixAt(ropes++, this.mat.compose(this.pos, this.quat, this.scale));
		}
		for (let i = ropes; i < this.ropes.count; i++) this.ropes.setMatrixAt(i, HIDDEN);
		this.ropes.instanceMatrix.needsUpdate = true;
	}

	/** A firework of sparks and a puff where a box was broken. */
	private burst(x: number, y: number, z: number, particles: Particles): void {
		for (let k = 0; k < 10; k++)
			particles.emit('sparks', x, y + rand(-0.3, 0.3), z, rand(-0.7, 0.7), 1, rand(-0.7, 0.7));
		for (let k = 0; k < 3; k++)
			particles.emit('smoke', x, y, z, rand(-0.5, 0.5), 1, rand(-0.5, 0.5));
	}

	/** A ring of spray where a puddle landed. */
	private splash(x: number, z: number, id: number, particles: Particles): void {
		for (let k = 0; k < 8; k++) {
			const ang = (k / 8) * TAU + id;
			const cos = Math.cos(ang);
			const sin = Math.sin(ang);
			particles.emit('smoke', x + cos * 1.2, 0.3, z + sin * 1.2, cos, 0.5, sin);
		}
	}

	dispose(): void {
		for (const mesh of this.boxes) mesh.dispose();
		for (const mesh of [this.puddles, this.blasts, this.bubbles, this.ropes]) {
			mesh.geometry.dispose();
			(mesh.material as THREE.Material).dispose();
			mesh.dispose();
		}
	}
}
