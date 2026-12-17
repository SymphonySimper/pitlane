// Loads and caches the game's files from static/: models, textures, track data and sounds.

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { TrackId } from '#lib/sim/config.ts';
import type { CircuitData } from '#lib/sim/track.ts';

export type Scenery = {
	kinds: string[];
	/** [x, z, scale, yaw, kind index, height, tint 0xRRGGBB] */
	props: number[][];
	/** [x, y, z, scale, yaw] */
	clouds: number[][];
	/** [x, y, z, phase] */
	balloons: number[][];
	/** [x, y, z, yaw] */
	fans: number[][];
};

const gltfLoader = new GLTFLoader();
const cache = new Map<string, Promise<unknown>>();

function once<T>(key: string, load: () => Promise<T>): Promise<T> {
	let p = cache.get(key) as Promise<T> | undefined;
	if (!p) {
		p = load();
		p.catch(() => cache.delete(key));
		cache.set(key, p);
	}
	return p;
}

async function json<T>(url: string): Promise<T> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: ${res.status}`);
	return (await res.json()) as T;
}

export const loadGLB = (url: string): Promise<GLTF> => once(url, () => gltfLoader.loadAsync(url));
export const loadCircuit = (id: TrackId): Promise<CircuitData> =>
	once(`circuit:${id}`, () => json<CircuitData>(`/tracks/${id}/circuit.json`));
export const loadScenery = (id: TrackId): Promise<Scenery> =>
	once(`scenery:${id}`, () => json<Scenery>(`/tracks/${id}/scenery.json`));
export const trackModelUrl = (id: TrackId): string => `/tracks/${id}/track.glb`;

export type GroundTexture = { texture: THREE.Texture; mean: THREE.Color };

/** A ground texture, plus its average colour (linear), which the ground shader divides by. */
export const loadTexture = (name: string): Promise<GroundTexture> =>
	once(`tex:${name}`, async () => {
		const img = await new THREE.ImageBitmapLoader()
			.setOptions({ imageOrientation: 'flipY' })
			.loadAsync(`/textures/${name}.png`);
		const texture = new THREE.Texture(img as unknown as HTMLImageElement);
		texture.colorSpace = THREE.SRGBColorSpace;
		texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
		texture.anisotropy = 8;
		texture.flipY = false;
		texture.needsUpdate = true;
		return { texture, mean: averageColor(img) };
	});

function averageColor(img: ImageBitmap): THREE.Color {
	const size = 32;
	const canvas = new OffscreenCanvas(size, size);
	const ctx = canvas.getContext('2d')!;
	ctx.drawImage(img, 0, 0, size, size);
	const px = ctx.getImageData(0, 0, size, size).data;
	const c = new THREE.Color();
	const sum: [number, number, number] = [0, 0, 0];
	for (let i = 0; i < px.length; i += 4) {
		c.setRGB(px[i]! / 255, px[i + 1]! / 255, px[i + 2]! / 255, THREE.SRGBColorSpace);
		sum[0] += c.r;
		sum[1] += c.g;
		sum[2] += c.b;
	}
	const n = px.length / 4;
	return new THREE.Color(sum[0] / n, sum[1] / n, sum[2] / n);
}

/** Decoded sounds, for an AudioContext. */
export const loadSound = (ctx: BaseAudioContext, name: string): Promise<AudioBuffer> =>
	once(`sfx:${name}`, async () => {
		const res = await fetch(`/sfx/${name}.wav`);
		return ctx.decodeAudioData(await res.arrayBuffer());
	});
