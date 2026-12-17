// Keyboard, gamepad and touch screen. Driving is polled each frame; everything else arrives as an action.
// Keys are by position (KeyboardEvent.code), so WASD works on any layout.

import { clamp } from '#lib/sim/math.ts';
import type { PlayerInput } from '#lib/sim/race.ts';

export type Action = 'camera' | 'respawn' | 'pause' | 'timing' | 'item' | 'mute' | 'fullscreen';
/** The pedals on the touch screen. Steering there is analogue: see `steerTouch`. */
export type TouchPedal = 'throttle' | 'brake';

const DRIVE: Record<string, 'left' | 'right' | 'throttle' | 'brake'> = {
	KeyW: 'throttle',
	ArrowUp: 'throttle',
	KeyS: 'brake',
	ArrowDown: 'brake',
	Space: 'brake',
	KeyA: 'left',
	ArrowLeft: 'left',
	KeyD: 'right',
	ArrowRight: 'right'
};
const ACTIONS: Record<string, Action> = {
	KeyC: 'camera',
	KeyR: 'respawn',
	KeyE: 'item',
	Escape: 'pause',
	Tab: 'timing',
	KeyM: 'mute',
	KeyF: 'fullscreen'
};
/** Standard gamepad mapping. */
const PAD_ACTIONS: [number, Action][] = [
	[1, 'item'],
	[3, 'camera'],
	[8, 'respawn'],
	[9, 'pause'],
	[5, 'timing']
];
const DEADZONE = 0.15;

const deadzone = (v: number): number =>
	Math.abs(v) < DEADZONE ? 0 : (Math.sign(v) * (Math.abs(v) - DEADZONE)) / (1 - DEADZONE);

export class Input {
	private readonly held = new Set<string>();
	private readonly padHeld = new Set<number>();
	private readonly touch = { steer: 0, throttle: false, brake: false };
	private readonly onAction: (action: Action) => void;
	/** Whether the keys drive a car right now, rather than the menu. */
	private readonly racing: () => boolean;
	private readonly abort = new AbortController();

	constructor(racing: () => boolean, onAction: (action: Action) => void) {
		this.racing = racing;
		this.onAction = onAction;
		const { signal } = this.abort;
		window.addEventListener('keydown', (e) => this.down(e), { signal });
		window.addEventListener('keyup', (e) => this.held.delete(e.code), { signal });
		window.addEventListener(
			'blur',
			() => {
				this.held.clear();
				this.clearTouch();
			},
			{ signal }
		);
		document.addEventListener('visibilitychange', () => this.clearTouch(), { signal });
	}

	/** A pedal on the touch screen went down or up. */
	pressTouch(pedal: TouchPedal, on: boolean): void {
		this.touch[pedal] = on;
	}

	/** The stick on the touch screen: -1 is full right, 1 full left, as in the sim. */
	steerTouch(steer: number): void {
		this.touch.steer = clamp(steer, -1, 1);
	}

	clearTouch(): void {
		this.touch.steer = 0;
		this.touch.throttle = this.touch.brake = false;
	}

	private down(e: KeyboardEvent): void {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const el = e.target as HTMLElement | null;
		const typing = el instanceof HTMLInputElement && el.type !== 'range';
		const action = ACTIONS[e.code];
		if (action && !typing && !e.repeat) {
			// In the menu, Tab and Escape belong to the page.
			if (this.racing() || action === 'mute' || action === 'fullscreen') {
				e.preventDefault();
				this.onAction(action);
			}
		}
		if (this.racing() && DRIVE[e.code]) {
			e.preventDefault(); // no scrolling, no pressing the focused button
			this.held.add(e.code);
		}
	}

	private on(what: 'left' | 'right' | 'throttle' | 'brake'): number {
		for (const code of this.held) if (DRIVE[code] === what) return 1;
		return 0;
	}

	/** Read the keys, touch controls and the first gamepad into `out`. */
	poll(out: PlayerInput): void {
		let steer = this.on('left') - this.on('right') + this.touch.steer;
		let throttle = Math.max(this.on('throttle'), Number(this.touch.throttle));
		let brake = Math.max(this.on('brake'), Number(this.touch.brake));
		for (const pad of navigator.getGamepads?.() ?? []) {
			if (!pad?.connected || pad.mapping !== 'standard') continue;
			const b = (i: number) => pad.buttons[i]?.value ?? 0;
			steer += b(14) - b(15) - deadzone(pad.axes[0] ?? 0);
			throttle = Math.max(throttle, b(7), b(0));
			brake = Math.max(brake, b(6), b(2));
			for (const [i, action] of PAD_ACTIONS) {
				const pressed = pad.buttons[i]?.pressed ?? false;
				if (pressed && !this.padHeld.has(i)) this.onAction(action);
				if (pressed) this.padHeld.add(i);
				else this.padHeld.delete(i);
			}
			break;
		}
		out.steer = clamp(steer, -1, 1);
		out.throttle = throttle;
		out.brake = brake;
	}

	dispose(): void {
		this.abort.abort();
	}
}
