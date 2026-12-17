// A track's models: the Baku-built track mesh, the start lights, and the instanced scenery (trees, rocks,
// fans in the stands, clouds and hot-air balloons). Scenery is drawn in 500 m squares per kind, so
// off-screen squares are culled, and each square is one draw call per material.

import * as THREE from 'three';
import type { TrackId } from '#lib/sim/config.ts';
import { loadGLB, loadScenery, trackModelUrl } from './assets.ts';
import { dress, lamp, named, NO_SHADOW_CAST } from './materials.ts';

const CHUNK = 500;
const SHIRTS = [0xe8392b, 0x2b6fe0, 0xffcc1a, 0x2fbf4a, 0xff5fa2, 0xf4f4ef, 0xff8a1f];
const BALLOON_TINTS = [0xe8392b, 0x2b6fe0, 0xffcc1a, 0x8a4fff, 0x2fbf4a, 0xff5fa2];
/** Materials that take the per-instance tint. The rest keep their own colour. */
const TINTED = new Set(['Tint', 'Foliage', 'Crowd']);

type Item = { matrix: THREE.Matrix4; tint: number };

/** A tint as the scenery data gives it. These are used as linear values, as in the Godot build. */
const tintColor = (hex: number, out = new THREE.Color()): THREE.Color =>
	out.setHex(hex, THREE.LinearSRGBColorSpace);

// Godot's RandomNumberGenerator isn't reproducible here; any fixed sequence will do for the crowd.
function lcg(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		return s / 4294967296;
	};
}

export class TrackView {
	readonly group = new THREE.Group();
	private lamps: THREE.Mesh[] = [];
	private clouds: THREE.Group | null = null;
	private balloons: THREE.InstancedMesh[] = [];
	private balloonSpots: number[][] = [];

	static async load(id: TrackId): Promise<TrackView> {
		const [model, props, scenery] = await Promise.all([
			loadGLB(trackModelUrl(id)),
			loadGLB('/models/props.glb'),
			loadScenery(id)
		]);
		const view = new TrackView();
		view.group.name = `Track:${id}`;
		const root = model.scene.clone();
		dress(root);
		// The ground and road never move: skip their per-frame matrix updates.
		root.traverse((n) => {
			n.updateMatrix();
			n.matrixAutoUpdate = false;
		});
		view.group.add(root);
		for (let k = 1; k <= 5; k++) {
			const node = root.getObjectByName(`Lamp${k}`);
			if (node instanceof THREE.Mesh) view.lamps.push(node);
		}
		view.setLights(0);
		view.scatter(props.scene, scenery);
		return view;
	}

	/** Light the first `lit` start lights. */
	setLights(lit: number): void {
		this.lamps.forEach((m, k) => (m.material = lamp(k < lit)));
	}

	/** The clouds drift round the track, the balloons bob and turn. `t` is seconds. */
	update(dt: number, t: number): void {
		if (this.clouds) this.clouds.rotation.y += dt * 0.004;
		if (this.balloons.length === 0) return;
		const m = new THREE.Matrix4();
		const at = new THREE.Vector3();
		for (let i = 0; i < this.balloonSpots.length; i++) {
			const [x, y, z, phase] = this.balloonSpots[i] as [number, number, number, number];
			m.makeRotationY(t * 0.05 + phase);
			at.set(x + Math.sin(t * 0.05 + phase) * 30, y + Math.sin(t * 0.3 + phase) * 4, z);
			m.setPosition(at);
			for (const mesh of this.balloons) mesh.setMatrixAt(i, m);
		}
		for (const mesh of this.balloons) mesh.instanceMatrix.needsUpdate = true;
	}

	private scatter(source: THREE.Object3D, spots: Awaited<ReturnType<typeof loadScenery>>): void {
		const kinds = new Map<string, THREE.Object3D>();
		for (const child of source.children) kinds.set(child.name, child);

		const chunks = new Map<string, { kind: string; items: Item[] }>();
		const q = new THREE.Quaternion();
		const up = new THREE.Vector3(0, 1, 0);
		for (const t of spots.props) {
			const [x, z, scale, yaw, kindIndex, height, tint] = t as number[] as [
				number,
				number,
				number,
				number,
				number,
				number,
				number
			];
			const kind = spots.kinds[kindIndex]!;
			const key = `${kind}:${Math.floor(x / CHUNK)}:${Math.floor(z / CHUNK)}`;
			let chunk = chunks.get(key);
			if (!chunk) chunks.set(key, (chunk = { kind, items: [] }));
			const matrix = new THREE.Matrix4().compose(
				new THREE.Vector3(x, height, z),
				q.setFromAxisAngle(up, yaw),
				new THREE.Vector3(scale, scale, scale)
			);
			chunk.items.push({ matrix, tint });
		}
		for (const { kind, items } of chunks.values()) {
			const model = kinds.get(kind);
			if (model) this.instance(model, items, this.group);
		}

		const random = lcg(7);
		const fans: Item[] = spots.fans.map(([x, y, z, yaw]) => ({
			matrix: new THREE.Matrix4().makeRotationY(yaw!).setPosition(x!, y!, z!),
			tint: SHIRTS[Math.floor(random() * SHIRTS.length)]!
		}));
		const fan = kinds.get('Fan');
		if (fan && fans.length)
			for (const m of this.instance(fan, fans, this.group)) m.castShadow = false;

		const cloud = kinds.get('Cloud');
		if (cloud && spots.clouds.length) {
			// Rotate the clouds about the middle of the track, not the world origin.
			const middle = new THREE.Vector3();
			for (const [x, , z] of spots.clouds) middle.x += x! / spots.clouds.length;
			for (const [, , z] of spots.clouds) middle.z += z! / spots.clouds.length;
			this.clouds = new THREE.Group();
			this.clouds.name = 'Clouds';
			this.clouds.position.copy(middle);
			const items = spots.clouds.map(([x, y, z, s, yaw]) => ({
				matrix: new THREE.Matrix4().compose(
					new THREE.Vector3(x! - middle.x, y!, z! - middle.z),
					q.setFromAxisAngle(up, yaw!),
					new THREE.Vector3(s!, s! * 0.8, s!)
				),
				tint: 0xffffff
			}));
			for (const m of this.instance(cloud, items, this.clouds)) {
				m.castShadow = false;
				m.receiveShadow = false;
			}
			this.group.add(this.clouds);
		}

		const balloon = kinds.get('Balloon');
		this.balloonSpots = spots.balloons;
		if (balloon && spots.balloons.length) {
			const items = spots.balloons.map((_, i) => ({
				matrix: new THREE.Matrix4(),
				tint: BALLOON_TINTS[i % BALLOON_TINTS.length]!
			}));
			this.balloons = this.instance(balloon, items, this.group);
			for (const m of this.balloons) m.frustumCulled = false; // they move every frame
			this.update(0, 0);
		}
	}

	/** One InstancedMesh per primitive of `model`, holding every item. */
	private instance(
		model: THREE.Object3D,
		items: Item[],
		parent: THREE.Object3D
	): THREE.InstancedMesh[] {
		const out: THREE.InstancedMesh[] = [];
		model.updateMatrixWorld(true);
		const rootInverse = model.matrixWorld.clone().invert();
		const color = new THREE.Color();
		const m = new THREE.Matrix4();
		model.traverse((node) => {
			if (!(node instanceof THREE.Mesh)) return;
			const name = (node.material as THREE.Material).name;
			const material = named(name) ?? (node.material as THREE.Material);
			// The primitive's place within the prop, from the prop's own origin.
			const local = rootInverse.clone().multiply(node.matrixWorld);
			const mesh = new THREE.InstancedMesh(node.geometry, material, items.length);
			mesh.name = `${model.name}/${name}`;
			items.forEach((item, i) => mesh.setMatrixAt(i, m.multiplyMatrices(item.matrix, local)));
			if (TINTED.has(name))
				items.forEach((item, i) => mesh.setColorAt(i, tintColor(item.tint, color)));
			mesh.castShadow = !NO_SHADOW_CAST.has(name);
			mesh.receiveShadow = true;
			mesh.computeBoundingSphere();
			mesh.matrixAutoUpdate = false;
			mesh.updateMatrix();
			parent.add(mesh);
			out.push(mesh);
		});
		return out;
	}
}
