// Sound through Web Audio: an engine per car in 3D, tyre rumble for the followed car, impacts and beeps.
// Browsers only allow sound after a click or key press, so nothing is created until `unlock()`.
// Kept quiet on purpose: a full grid of engines adds up fast. Everything runs into a limiter.

import type * as THREE from 'three';
import { REDLINE, Surface } from '#lib/sim/physics.ts';
import { clamp, lerp, rand } from '#lib/sim/math.ts';
import { loadSound } from './assets.ts';
import type { CarAnim } from './carView.ts';

const SOUNDS = [
	'engine',
	'rumble',
	'impact',
	'light',
	'lap',
	'pickup',
	'splat',
	'boost',
	'bubble',
	'boing',
	'grow',
	'horn',
	'reel'
] as const;
type Sound = (typeof SOUNDS)[number];
/** The sounds played one at a time, by their file names. */
export type OneShot = Exclude<Sound, 'engine' | 'rumble' | 'impact'>;
/** engine.wav is a V6 at this speed. */
const ENGINE_SAMPLE_RPM = 6000;
/** Beyond this, an engine is silent. */
const HEARING = 250;

const db = (v: number): number => Math.pow(10, v / 20);

type Engine = { source: AudioBufferSourceNode; gain: GainNode; panner: PannerNode | null };

export class GameAudio {
	private ctx: AudioContext | null = null;
	private buffers: Partial<Record<Sound, AudioBuffer>> = {};
	private master!: GainNode;
	private engineBus!: GainNode;
	private effectBus!: GainNode;
	private engines: Engine[] = [];
	private followed = -1;
	private rumble: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
	private volume = 0.35;
	private muted = false;
	private suspended = false;
	/** Output level, for the browser test. */
	analyser: AnalyserNode | null = null;

	/** Call from a click or key press. */
	unlock(): void {
		if (!this.ctx) this.build();
		if (!this.suspended && this.ctx!.state === 'suspended') void this.ctx!.resume();
	}

	private build(): void {
		const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
		const limiter = new DynamicsCompressorNode(ctx, {
			threshold: -6,
			knee: 0,
			ratio: 20,
			attack: 0.002,
			release: 0.12
		});
		// The compressor adds make-up gain (about 3.4 dB here); take it off again.
		const trim = new GainNode(ctx, { gain: 0.67 });
		this.master = new GainNode(ctx, { gain: this.muted ? 0 : this.volume });
		this.engineBus = new GainNode(ctx, { gain: db(-8) });
		this.effectBus = new GainNode(ctx, { gain: db(-4) });
		this.engineBus.connect(limiter);
		this.effectBus.connect(limiter);
		this.analyser = new AnalyserNode(ctx, { fftSize: 8192 });
		limiter.connect(trim).connect(this.master).connect(this.analyser).connect(ctx.destination);
		for (const name of SOUNDS)
			void loadSound(ctx, name)
				.then((buffer) => (this.buffers[name] = buffer))
				.catch(() => console.warn(`No sound: ${name}`));
	}

	setVolume(volume: number, muted: boolean): void {
		this.volume = clamp(volume, 0, 1);
		this.muted = muted;
		if (this.ctx)
			this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
	}

	/** Silence everything while the race is paused or the page is hidden. */
	suspend(on: boolean): void {
		this.suspended = on;
		if (!this.ctx) return;
		if (on) void this.ctx.suspend();
		else void this.ctx.resume();
	}

	/** One-shot: in the middle of the sound stage, or placed in the world at `at`. `gainDb` is its level. */
	play(name: OneShot, pitch = 1, at: CarAnim | null = null, gainDb = -10): void {
		this.shot(name, db(gainDb), pitch, at);
	}

	impact(strength: number, anim: CarAnim, followed: boolean): void {
		const gain = clamp(strength / 15, 0.15, 1) * 0.5;
		this.shot('impact', gain, rand(0.85, 1.15), followed ? null : anim);
	}

	private shot(name: Sound, gain: number, pitch: number, at: CarAnim | null): void {
		const buffer = this.buffers[name];
		if (!this.ctx || !buffer || this.ctx.state !== 'running') return;
		const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: pitch });
		let out: AudioNode = source.connect(new GainNode(this.ctx, { gain }));
		if (at) {
			const panner = this.panner(8);
			panner.positionX.value = at.x;
			panner.positionY.value = 0.5;
			panner.positionZ.value = at.z;
			out = out.connect(panner);
		}
		out.connect(this.effectBus);
		source.start();
	}

	private panner(refDistance: number): PannerNode {
		return new PannerNode(this.ctx!, {
			panningModel: 'equalpower',
			distanceModel: 'inverse',
			refDistance,
			rolloffFactor: 1
		});
	}

	private loop(
		buffer: AudioBuffer,
		out: AudioNode
	): { source: AudioBufferSourceNode; gain: GainNode } {
		const source = new AudioBufferSourceNode(this.ctx!, { buffer, loop: true });
		const gain = new GainNode(this.ctx!, { gain: 0 });
		source.connect(gain).connect(out);
		source.start(0, Math.random() * buffer.duration); // out of step, so the field doesn't phase
		return { source, gain };
	}

	/** Each frame of a race. */
	update(anims: readonly CarAnim[], followed: CarAnim, camera: THREE.Camera): void {
		const ctx = this.ctx;
		const engine = this.buffers.engine;
		if (!ctx || !engine || ctx.state !== 'running') return;
		const t = ctx.currentTime;
		const me = anims.indexOf(followed);
		if (this.engines.length !== anims.length || this.followed !== me) {
			this.stopEngines();
			this.followed = me;
			this.engines = anims.map((_, i) => {
				// Your own engine sits in the middle; the rest are placed in the world.
				const panner = i === me ? null : this.panner(6);
				panner?.connect(this.engineBus);
				return { ...this.loop(engine, panner ?? this.engineBus), panner };
			});
		}
		const e = camera.matrixWorld.elements;
		const l = ctx.listener;
		if (l.positionX) {
			l.positionX.value = e[12]!;
			l.positionY.value = e[13]!;
			l.positionZ.value = e[14]!;
			l.forwardX.value = -e[8]!;
			l.forwardY.value = -e[9]!;
			l.forwardZ.value = -e[10]!;
		} else {
			l.setPosition(e[12]!, e[13]!, e[14]!);
			l.setOrientation(-e[8]!, -e[9]!, -e[10]!, 0, 1, 0);
		}
		anims.forEach((a, i) => {
			const { source, gain, panner } = this.engines[i]!;
			const near = Math.hypot(a.x - e[12]!, a.z - e[14]!) < HEARING;
			// Your own engine leads; the rest of the field sits well underneath it.
			const level = db(lerp(-14, -6, a.car.throttle) - (panner ? 10 : 0));
			gain.gain.setTargetAtTime(a.car.retired || !near ? 0 : level, t, 0.03);
			if (!near) return;
			source.playbackRate.setTargetAtTime(
				Math.min(a.car.rpm, REDLINE) / ENGINE_SAMPLE_RPM,
				t,
				0.015
			);
			if (panner) {
				panner.positionX.value = a.x;
				panner.positionY.value = 0.5;
				panner.positionZ.value = a.z;
			}
		});

		if (!this.rumble && this.buffers.rumble)
			this.rumble = this.loop(this.buffers.rumble, this.effectBus);
		if (this.rumble) {
			const { car } = followed;
			const v = Math.abs(car.forwardSpeed());
			const on = car.surface === Surface.KERB ? v > 8 : car.surface !== Surface.ASPHALT && v > 5;
			this.rumble.gain.gain.setTargetAtTime(on ? db(-12) : 0, t, 0.03);
			this.rumble.source.playbackRate.setTargetAtTime(clamp(v / 40, 0.5, 2), t, 0.03);
		}
	}

	private stopEngines(): void {
		for (const { source, gain, panner } of this.engines) {
			source.stop();
			gain.disconnect();
			panner?.disconnect();
		}
		this.engines = [];
	}

	/** Between races. */
	stop(): void {
		this.stopEngines();
		this.rumble?.source.stop();
		this.rumble?.gain.disconnect();
		this.rumble = null;
		this.followed = -1;
	}
}
