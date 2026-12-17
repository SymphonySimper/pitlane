// Owns the canvas: the WebGL renderer, the frame loop, and whichever scene is up (the menu backdrop or a
// race). The sim runs at a fixed 120 Hz and is interpolated to the display's refresh rate.
//
// Speed: render resolution adapts to hold the frame rate, shaders are compiled before the lights start so
// nothing hitches mid-race, and every repeated thing (cars, trees, fans) is instanced.

import * as THREE from 'three';
import { TICK, type TrackId } from '#lib/sim/config.ts';
import { Car, Driver } from '#lib/sim/car.ts';
import { Item, type Items } from '#lib/sim/items.ts';
import { Phase, Race, SEND_INTERVAL, type RaceEvents } from '#lib/sim/race.ts';
import type { RaceConfig } from '#lib/sim/setup.ts';
import { Track } from '#lib/sim/track.ts';
import { loadCircuit, loadGLB } from './assets.ts';
import { GameAudio, type OneShot } from './audio.ts';
import { ChaseCamera, View } from './camera.ts';
import { CarsView } from './carView.ts';
import { Input, type Action, type TouchPedal } from './input.ts';
import { ItemsView } from './itemsView.ts';
import { time } from './materials.ts';
import { Particles } from './particles.ts';
import { TrackView } from './trackView.ts';
import { World } from './world.ts';

export type Quality = 'auto' | 'low';

export interface EngineHooks {
	/** Keys and buttons the engine doesn't handle itself. */
	action(action: Action): void;
	/** About 20 times a second during a race, for the HUD. */
	hud(): void;
	/** This machine's cars, to send to the server. */
	states(data: Float32Array): void;
}

export type RaceSetup = {
	config: RaceConfig;
	me: number;
	host: boolean;
	online: boolean;
	events: RaceEvents;
};

/** A longer frame than this is a stall: an offline race just loses the time. */
const MAX_FRAME = 0.1;
/** Online the race goes on without us, so catch up on time missed in a background tab. */
const MAX_CATCH_UP = 60;
const HUD_INTERVAL = 0.05;
/** Render scale steps, as a share of the display's own resolution. */
const SCALES = [1, 0.85, 0.7, 0.58, 0.48];

type View3D = {
	scene: THREE.Scene;
	world: World;
	track: TrackView;
	cars: CarsView;
	particles: Particles;
	/** Gift boxes, puddles and the rest; null in a race without powerups. */
	items: ItemsView | null;
};

/** The sound each item makes when it is used. */
const ITEM_SOUND: Record<Item, OneShot> = {
	[Item.NONE]: 'pickup',
	[Item.BOOST]: 'boost',
	[Item.PUDDLE]: 'splat',
	[Item.BUBBLE]: 'bubble',
	[Item.SPRING]: 'boing',
	[Item.GIANT]: 'grow',
	[Item.HORN]: 'horn',
	[Item.PLUNGER]: 'reel'
};

export class Engine {
	readonly audio = new GameAudio();
	race: Race | null = null;
	/** Stops the sim and the sound (offline pause). */
	frozen = false;
	/** Drawn frames per second, averaged. */
	fps = 0;

	private readonly renderer: THREE.WebGLRenderer;
	/** Draws only the player's car over the menu page, so it can cross the panel's edge. */
	private readonly heroRenderer: THREE.WebGLRenderer | null = null;
	private readonly heroCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 3200);
	private readonly heroShift = new THREE.Matrix4();
	private heroBatches: THREE.InstancedMesh[] = [];
	private heroCount = 1;
	private readonly hooks: EngineHooks;
	private readonly input: Input;
	private readonly chase = new ChaseCamera();
	private readonly menuCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 3200);
	/** The comic panel the live track is drawn into while the menu is up, in CSS pixels. */
	private menuRect: { x: number; y: number; w: number; h: number } | null = null;
	private view: View3D | null = null;
	private online = false;
	private backdrop: { x: number; z: number } | null = null;
	private menuDir = { x: 0, z: 0 };
	private readonly backdropFocus = new THREE.Vector3();
	private last = 0;
	private acc = 0;
	private clock = 0;
	private hudTimer = 0;
	private sendTimer = 0;
	/** Counts scene changes, so a slow load can tell it was overtaken. */
	private generation = 0;
	private quality: Quality = 'auto';
	private scaleStep = 0;
	private frames = 0;
	private framesTime = 0;
	private settle = 0;
	private goodFor = 0;
	private bestStep = 0;
	private readonly abort = new AbortController();

	constructor(
		canvas: HTMLCanvasElement,
		hooks: EngineHooks,
		quality: Quality,
		heroCanvas?: HTMLCanvasElement | null
	) {
		this.hooks = hooks;
		this.renderer = new THREE.WebGLRenderer({
			canvas,
			antialias: quality !== 'low',
			powerPreference: 'high-performance',
			stencil: false
		});
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = THREE.PCFShadowMap;
		this.renderer.toneMapping = THREE.CustomToneMapping; // see materials.ts
		this.renderer.info.autoReset = true;
		if (heroCanvas) {
			this.heroRenderer = new THREE.WebGLRenderer({
				canvas: heroCanvas,
				alpha: true,
				antialias: quality !== 'low',
				powerPreference: 'high-performance',
				stencil: false
			});
			this.heroRenderer.toneMapping = THREE.CustomToneMapping;
			this.heroRenderer.setClearColor(0x000000, 0);
			this.heroCamera.layers.set(1);
		}
		this.input = new Input(
			() => this.race !== null,
			(a) => this.onAction(a)
		);
		const { signal } = this.abort;
		window.addEventListener('resize', () => this.resize(), { signal });
		this.setQuality(quality);
		this.renderer.setAnimationLoop((now) => this.frame(now));
	}

	dispose(): void {
		this.generation++;
		this.renderer.setAnimationLoop(null);
		this.abort.abort();
		this.input.dispose();
		this.audio.stop();
		this.clear();
		this.renderer.dispose();
		this.heroRenderer?.dispose();
	}

	// --- Display --------------------------------------------------------------

	setQuality(quality: Quality): void {
		this.quality = quality;
		this.scaleStep = 0;
		this.bestStep = 0;
		if (this.view) this.view.world.sun.castShadow = quality !== 'low';
		this.resize();
	}

	private readMenuRect(): { x: number; y: number; w: number; h: number } | null {
		const canvas = this.renderer.domElement;
		if (!canvas.classList.contains('backdrop')) return null;
		const style = document.documentElement.style;
		const n = (name: string) => Number.parseFloat(style.getPropertyValue(name));
		const x = n('--comic-splash-x');
		const y = n('--comic-splash-y');
		const w = n('--comic-splash-w');
		const h = n('--comic-splash-h');
		return Number.isFinite(x) && Number.isFinite(y) && w > 0 && h > 0 ? { x, y, w, h } : null;
	}

	/** Match the renderer to the canvas's CSS box: the full screen in a race, the comic panel in the menu. */
	resize(): void {
		const canvas = this.renderer.domElement;
		const w = canvas.clientWidth || window.innerWidth;
		const h = canvas.clientHeight || window.innerHeight;
		const native = Math.min(window.devicePixelRatio, this.quality === 'low' ? 1 : 2);
		this.renderer.setPixelRatio(native * SCALES[this.scaleStep]!);
		this.renderer.setSize(w, h, false);
		this.heroRenderer?.setPixelRatio(native * SCALES[this.scaleStep]!);
		this.heroRenderer?.setSize(w, h, false);
		this.menuRect = this.readMenuRect();
		this.chase.camera.aspect = w / Math.max(h, 1);
		this.chase.camera.updateProjectionMatrix();
		const touch =
			typeof matchMedia !== 'undefined' &&
			matchMedia('(hover: none) and (pointer: coarse)').matches;
		this.menuCamera.fov = touch ? 46 : 56;
		this.menuCamera.aspect = this.menuRect
			? this.menuRect.w / Math.max(this.menuRect.h, 1)
			: w / Math.max(h, 1);
		this.menuCamera.updateProjectionMatrix();
		this.settle = 0.5;
	}

	/** Drop the render resolution when frames run long, and try going back up after a good while. */
	private adapt(dt: number): void {
		if (dt > 0.25 || document.hidden) return;
		if (this.settle > 0) {
			this.settle -= dt;
			this.frames = this.framesTime = 0;
			return;
		}
		this.frames++;
		this.framesTime += dt;
		if (this.framesTime < 1) return;
		this.fps = this.frames / this.framesTime;
		this.frames = this.framesTime = 0;
		if (this.fps < 52 && this.scaleStep < SCALES.length - 1) {
			this.bestStep = this.scaleStep + 1; // this step was too slow: don't climb back to it
			this.scaleStep++;
			this.goodFor = 0;
			this.resize();
		} else if (this.fps > 57 && this.scaleStep > this.bestStep) {
			if (++this.goodFor > 8) {
				this.goodFor = 0;
				this.scaleStep--;
				this.resize();
			}
		}
	}

	/** Numbers for tests and the `?stats` overlay. */
	stats() {
		const { render, programs } = this.renderer.info;
		return {
			fps: this.fps,
			calls: render.calls,
			triangles: render.triangles,
			programs: programs?.length ?? 0,
			scale: this.renderer.getPixelRatio()
		};
	}

	// --- Scenes ---------------------------------------------------------------

	private clear(): void {
		const v = this.view;
		this.view = null;
		this.heroBatches = [];
		if (!v) return;
		v.cars.dispose();
		v.items?.dispose();
		v.world.sun.shadow.map?.dispose();
		v.scene.traverse((n) => {
			if (n instanceof THREE.InstancedMesh) n.dispose();
		});
	}

	private async build(
		id: TrackId,
		cars: Car[],
		labels: boolean,
		gen: number,
		items: Items | null
	): Promise<View3D | null> {
		const [track, model, itemModel] = await Promise.all([
			TrackView.load(id),
			loadGLB('/models/car.glb'),
			items ? loadGLB('/models/items.glb') : null
		]);
		if (gen !== this.generation) return null;
		const scene = new THREE.Scene();
		const world = new World((await loadCircuit(id)).biome);
		world.apply(scene);
		world.sun.castShadow = this.quality !== 'low';
		const carsView = new CarsView(model.scene, cars, labels);
		const view: View3D = {
			scene,
			world,
			track,
			cars: carsView,
			particles: new Particles(),
			items: items && itemModel ? new ItemsView(itemModel.scene, items, carsView.anims) : null
		};
		scene.add(track.group, view.cars.group, view.particles.group);
		if (view.items) scene.add(view.items.group);
		return view;
	}

	/** The chosen track behind the menu, with a few cars on the grid. */
	async showMenu(id: TrackId, team: number): Promise<void> {
		const gen = ++this.generation;
		this.race = null;
		this.frozen = false;
		this.audio.stop();
		const track = new Track(await loadCircuit(id));
		const cars = track.grid.slice(0, 4).map((slot, k) => {
			const car = new Car(track, k, '', team + k, Driver.AI, 1);
			car.place(slot.pos.x, slot.pos.y, slot.dir.x, slot.dir.y);
			return car;
		});
		const view = await this.build(id, cars, false, gen, null);
		if (!view || gen !== this.generation) return;
		await this.renderer.compileAsync(view.scene, this.menuCamera);
		if (gen !== this.generation) return;
		this.clear();
		this.view = view;
		this.acc = 0;
		if (this.heroRenderer) {
			view.scene.traverse((node) => {
				if (node instanceof THREE.Light) node.layers.enable(1);
			});
			view.cars.group.traverse((node) => {
				if (!(node instanceof THREE.InstancedMesh)) return;
				node.layers.enable(1);
				this.heroBatches.push(node);
				this.heroCount = node.count;
			});
		}
		const pole = track.grid[0]!;
		this.backdrop = { x: pole.pos.x, z: pole.pos.y };
		this.menuDir = { x: pole.dir.x, z: pole.dir.y };
	}

	/** Load a race. Resolves to false when something else was started meanwhile. */
	async startRace(setup: RaceSetup): Promise<boolean> {
		const gen = ++this.generation;
		const { config, me, host, online, events } = setup;
		const track = new Track(await loadCircuit(config.track));
		if (gen !== this.generation) return false;
		let view: View3D | null = null;
		const race = new Race(track, config, {
			me,
			host,
			events: {
				...events,
				lights: (lit) => {
					view?.track.setLights(lit);
					events.lights?.(lit);
				},
				sound: (name, pitch) =>
					this.audio.play(
						name === 'slip' ? 'splat' : name,
						pitch,
						null,
						name === 'slip' ? -7 : -10
					),
				item: (use, local) => {
					// Your own item is heard from the driver's seat; everyone else's from their car.
					const anim = view?.cars.anims[use.car] ?? null;
					const mine = anim !== null && anim.car === this.followed();
					this.audio.play(ITEM_SOUND[use.item], 1, mine ? null : anim, mine ? -5 : -7);
					events.item?.(use, local);
				}
			}
		});
		view = await this.build(config.track, race.cars, true, gen, race.items);
		if (!view || gen !== this.generation) return false;
		for (const a of view.cars.anims)
			a.onImpact = (strength) => {
				const mine = a.car === this.followed();
				if (mine) this.chase.impact(strength);
				this.audio.impact(strength, a, mine);
			};
		// Compile every shader now, including ones for things not in sight yet.
		this.chase.follow(view.cars.anims[(race.player ?? race.cars[0]!).index]!);
		this.chase.update(0.001);
		await this.renderer.compileAsync(view.scene, this.chase.camera);
		if (gen !== this.generation) return false;
		this.audio.stop();
		this.clear();
		this.view = view;
		this.backdrop = null;
		this.race = race;
		this.online = online;
		this.frozen = false;
		this.acc = this.sendTimer = this.hudTimer = 0;
		return true;
	}

	/** The car the camera follows: yours, or the leader when spectating. */
	followed(): Car | null {
		return this.race ? (this.race.player ?? this.race.order[0] ?? null) : null;
	}

	private onAction(action: Action): void {
		if (action === 'camera') {
			this.chase.cycle();
			if (this.frozen) this.chase.update(0); // from the pause menu: show the new view right away
		} else if (action === 'respawn') {
			if (!this.frozen && this.race?.respawnPlayer()) this.chase.snap();
		} else this.hooks.action(action);
	}

	/** Hold or release a touch pedal. */
	pressTouch(pedal: TouchPedal, on: boolean): void {
		this.input.pressTouch(pedal, on);
	}

	/** Steer with the touch stick, from -1 (right) to 1 (left). */
	steerTouch(steer: number): void {
		this.input.steerTouch(steer);
	}

	clearTouch(): void {
		this.input.clearTouch();
	}

	/** Run an action as if it came from a key or gamepad button. */
	act(action: Action): void {
		this.onAction(action);
	}

	// --- Frame ----------------------------------------------------------------

	private frame(now: number): void {
		const elapsed = Math.max((now - this.last) / 1000, 0);
		this.last = now;
		const view = this.view;
		if (!view) return;
		const dt = Math.min(elapsed, MAX_FRAME);
		this.adapt(elapsed);
		this.clock += dt;
		time.value = this.clock;

		let camera: THREE.PerspectiveCamera;
		if (this.race) {
			if (!this.frozen) this.advance(this.race, view, elapsed);
			camera = this.chase.camera;
			const alpha = this.acc / TICK;
			const car = this.followed()!;
			view.cars.pose(alpha, car, this.chase.view === View.COCKPIT);
			if (!this.frozen) view.items?.update(dt, view.particles);
			const anim = view.cars.anims[car.index]!;
			this.chase.follow(anim);
			if (!this.frozen) this.chase.update(dt);
			camera.updateMatrixWorld();
			view.cars.tags(camera, car);
			view.world.follow(camera, this.chase.focus);
			this.audio.update(view.cars.anims, anim, camera);
			this.hudTimer += elapsed;
			if (this.hudTimer >= HUD_INTERVAL) {
				this.hudTimer %= HUD_INTERVAL;
				this.hooks.hud();
			}
		} else {
			camera = this.menuCamera;
			const { x, z } = this.backdrop!;
			const dir = this.menuDir;
			const touch =
				typeof matchMedia !== 'undefined' &&
				matchMedia('(hover: none) and (pointer: coarse)').matches;
			const shot = touch
				? { f: 6.2, s: -3, h0: 1.35, lf: 0.4, ls: -1.75, lh: 1.05, roll: 5 }
				: { f: 5, s: -2.5, h0: 1.05, lf: 0.3, ls: -0.5, lh: 1.15, roll: 6 };
			const at = (f: number, side: number, h: number): [number, number, number] => [
				x + dir.x * f + dir.z * side,
				h,
				z + dir.z * f - dir.x * side
			];
			camera.position.set(...at(shot.f, shot.s, shot.h0));
			camera.up.set(0, 1, 0);
			camera.lookAt(...at(shot.lf, shot.ls, shot.lh));
			camera.rotateZ((shot.roll * Math.PI) / 180);
			this.acc += dt;
			while (this.acc >= TICK) {
				this.acc -= TICK;
				view.cars.beforeTick();
				view.cars.tick(TICK, view.particles);
			}
			view.cars.pose(this.acc / TICK, null, false);
			view.world.follow(camera, this.backdropFocus.set(x, 0, z));
		}
		if (!this.frozen) {
			view.track.update(dt, this.clock);
			view.particles.update(dt);
		}
		view.particles.resize(this.renderer.domElement.height, camera.fov);
		const rect = this.race ? null : this.menuRect;
		if (!this.race && this.heroRenderer && rect && this.heroBatches.length) {
			this.drawHero(view.scene, camera, rect);
		}
		if (rect) {
			const cssH = this.renderer.domElement.clientHeight;
			const y = cssH - rect.y - rect.h;
			this.renderer.setViewport(rect.x, y, rect.w, rect.h);
			this.renderer.setScissor(rect.x, y, rect.w, rect.h);
			this.renderer.setScissorTest(true);
		} else {
			this.renderer.setScissorTest(false);
			this.renderer.setViewport(
				0,
				0,
				this.renderer.domElement.clientWidth,
				this.renderer.domElement.clientHeight
			);
		}
		this.renderer.render(view.scene, camera);
	}

	/** Draw just the player's car over the full page, in the same place as in the comic panel. */
	private drawHero(
		scene: THREE.Scene,
		camera: THREE.PerspectiveCamera,
		rect: { x: number; y: number; w: number; h: number }
	): void {
		const renderer = this.heroRenderer!;
		const w = renderer.domElement.clientWidth;
		const h = renderer.domElement.clientHeight;
		if (w <= 0 || h <= 0) return;
		for (const mesh of this.heroBatches) mesh.count = 1;
		this.heroCamera.position.copy(camera.position);
		this.heroCamera.quaternion.copy(camera.quaternion);
		this.heroCamera.updateMatrixWorld();
		const sx = rect.w / w;
		const sy = rect.h / h;
		const tx = (2 * rect.x) / w + sx - 1;
		const yBottom = h - rect.y - rect.h;
		const ty = (2 * yBottom) / h + sy - 1;
		this.heroShift.set(sx, 0, 0, tx, 0, sy, 0, ty, 0, 0, 1, 0, 0, 0, 0, 1);
		this.heroCamera.projectionMatrix.copy(this.heroShift).multiply(camera.projectionMatrix);
		this.heroCamera.projectionMatrixInverse.copy(this.heroCamera.projectionMatrix).invert();
		renderer.setScissorTest(false);
		renderer.setViewport(0, 0, w, h);
		renderer.clear();
		renderer.render(scene, this.heroCamera);
		for (const mesh of this.heroBatches) mesh.count = this.heroCount;
	}

	private advance(race: Race, view: View3D, elapsed: number): void {
		const late = elapsed > MAX_FRAME;
		this.acc += Math.min(elapsed, this.online ? MAX_CATCH_UP : MAX_FRAME);
		this.input.poll(race.input);
		if (late) {
			// Nobody was at the wheel.
			race.input.steer = race.input.throttle = 0;
			race.input.brake = 1;
		}
		while (this.acc >= TICK) {
			this.acc -= TICK;
			view.cars.beforeTick();
			race.tick(TICK);
			view.cars.tick(TICK, view.particles);
			if (!this.online) continue;
			this.sendTimer += TICK;
			if (this.sendTimer >= SEND_INTERVAL && this.acc < SEND_INTERVAL) {
				this.sendTimer %= SEND_INTERVAL;
				const data = race.writeStates();
				if (data) this.hooks.states(data);
			}
		}
	}

	get racing(): boolean {
		return this.race !== null && this.race.phase !== Phase.OVER;
	}
}
