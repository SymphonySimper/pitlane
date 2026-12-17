<script lang="ts">
	// On-screen driving controls for phones and tablets. Shown only on touch screens by CSS.
	import { app } from '#lib/app.svelte.ts';
	import type { TouchControl } from '#lib/game/input.ts';
	import { tap } from './tap.ts';

	const { driving = true }: { driving?: boolean } = $props();

	const held = new Map<number, TouchControl>();
	const active = $state<Record<TouchControl, boolean>>({
		left: false,
		right: false,
		throttle: false,
		brake: false
	});

	const pauseTap = tap(() => app.setPaused(true));
	const cameraTap = tap(() => app.camera());
	const respawnTap = tap(() => app.respawn());
	const fullscreenTap = tap(() => app.toggleFullscreen());

	function sync(): void {
		for (const control of ['left', 'right', 'throttle', 'brake'] as const) {
			const on = [...held.values()].includes(control);
			if (active[control] === on) continue;
			active[control] = on;
			app.touch(control, on);
		}
	}

	function press(e: PointerEvent, control: TouchControl): void {
		e.preventDefault();
		const el = e.currentTarget as HTMLElement;
		try {
			el.setPointerCapture(e.pointerId);
		} catch {
			// A synthetic event may have no active pointer to capture.
		}
		held.set(e.pointerId, control);
		sync();
	}

	function release(e: PointerEvent): void {
		if (!held.delete(e.pointerId)) return;
		sync();
	}

	/** Slide a finger between the two steering arrows without lifting it. */
	function moveSteer(e: PointerEvent): void {
		const current = held.get(e.pointerId);
		if (current !== 'left' && current !== 'right') return;
		const under = document
			.elementFromPoint(e.clientX, e.clientY)
			?.closest<HTMLElement>('[data-steer]');
		const next = under?.dataset.steer;
		if ((next === 'left' || next === 'right') && next !== current) {
			held.set(e.pointerId, next);
			sync();
		}
	}

	function reset(): void {
		held.clear();
		active.left = active.right = active.throttle = active.brake = false;
		app.clearTouch();
	}

	$effect(() => {
		const onBlur = () => reset();
		window.addEventListener('blur', onBlur);
		return () => {
			window.removeEventListener('blur', onBlur);
			reset();
		};
	});

	$effect(() => {
		if (!driving) reset();
	});
</script>

<div
	class="touch"
	role="group"
	aria-label="Touch controls"
	oncontextmenu={(e) => e.preventDefault()}
>
	<div class="system" role="group" aria-label="Race controls">
		<button type="button" aria-label="Pause" {...pauseTap}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
				<rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
			</svg>
		</button>
		<button type="button" aria-label="Change camera" {...cameraTap}>
			<svg
				viewBox="0 0 24 24"
				aria-hidden="true"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M4 8.5h3l1.5-2h7L17 8.5h3v10H4z" />
				<circle cx="12" cy="13" r="3.2" />
			</svg>
		</button>
		{#if driving}
			<button type="button" aria-label="Back on track" {...respawnTap}>
				<svg
					viewBox="0 0 24 24"
					aria-hidden="true"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M5 8.5a8 8 0 1 1-1 6" />
					<path d="M5 4.5v4.2h4.2" />
				</svg>
			</button>
		{/if}
		<button type="button" aria-label="Full screen" disabled={!app.canFullscreen} {...fullscreenTap}>
			<svg
				viewBox="0 0 24 24"
				aria-hidden="true"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M9 4H4v5 M15 4h5v5 M9 20H4v-5 M15 20h5v-5" />
			</svg>
		</button>
	</div>

	{#if driving}
		<div class="steer">
			<button
				type="button"
				class="drive"
				class:held={active.left}
				aria-label="Steer left"
				data-steer="left"
				onpointerdown={(e) => press(e, 'left')}
				onpointermove={moveSteer}
				onpointerup={release}
				onpointercancel={release}
				onlostpointercapture={release}
			>
				<svg
					viewBox="0 0 24 24"
					aria-hidden="true"
					fill="none"
					stroke="currentColor"
					stroke-width="3"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M14.5 5.5 8 12l6.5 6.5" />
				</svg>
			</button>
			<button
				type="button"
				class="drive"
				class:held={active.right}
				aria-label="Steer right"
				data-steer="right"
				onpointerdown={(e) => press(e, 'right')}
				onpointermove={moveSteer}
				onpointerup={release}
				onpointercancel={release}
				onlostpointercapture={release}
			>
				<svg
					viewBox="0 0 24 24"
					aria-hidden="true"
					fill="none"
					stroke="currentColor"
					stroke-width="3"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M9.5 5.5 16 12l-6.5 6.5" />
				</svg>
			</button>
		</div>

		<div class="pedals">
			<button
				type="button"
				class="brake"
				class:held={active.brake}
				aria-label="Brake"
				onpointerdown={(e) => press(e, 'brake')}
				onpointerup={release}
				onpointercancel={release}
				onlostpointercapture={release}
			>
				<svg
					viewBox="0 0 24 24"
					aria-hidden="true"
					fill="none"
					stroke="currentColor"
					stroke-width="2.6"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M6 9.5 12 15.5l6-6" />
				</svg>
				<span>Brake</span>
			</button>
			<button
				type="button"
				class="gas"
				class:held={active.throttle}
				aria-label="Gas"
				onpointerdown={(e) => press(e, 'throttle')}
				onpointerup={release}
				onpointercancel={release}
				onlostpointercapture={release}
			>
				<svg
					viewBox="0 0 24 24"
					aria-hidden="true"
					fill="none"
					stroke="currentColor"
					stroke-width="2.8"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M6 14.5 12 8.5l6 6" />
				</svg>
				<span>Gas</span>
			</button>
		</div>
	{/if}
</div>

<style>
	.touch {
		--drive: clamp(3.2rem, 15vh, 4rem);
		position: fixed;
		inset: 0;
		z-index: 25;
		display: none;
		pointer-events: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}

	@media (hover: none) and (pointer: coarse) {
		.touch {
			display: block;
		}
	}

	.touch button {
		pointer-events: auto;
		touch-action: none;
		padding: 0;
		border: 1px solid rgb(255 255 255 / 0.24);
		color: var(--ink);
		background:
			linear-gradient(180deg, rgb(255 255 255 / 0.18), rgb(255 255 255 / 0.05)),
			rgb(22 28 46 / 0.72);
		box-shadow:
			0 4px 12px rgb(0 0 0 / 0.24),
			inset 0 1px 0 rgb(255 255 255 / 0.22);
	}

	.touch button:active,
	.touch button.held {
		transform: scale(0.94);
		filter: brightness(1.18);
	}

	.system {
		position: absolute;
		top: calc(0.4rem + env(safe-area-inset-top));
		left: 50%;
		translate: -50%;
		display: flex;
		gap: 0.32rem;
	}

	.system button {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 0.75rem;
		background:
			linear-gradient(180deg, rgb(30 38 62 / 0.82), rgb(15 20 34 / 0.78)), rgb(15 20 34 / 0.8);
	}

	.system svg {
		width: 1.08rem;
		height: 1.08rem;
	}

	.steer {
		position: absolute;
		left: calc(0.5rem + env(safe-area-inset-left));
		bottom: calc(0.5rem + env(safe-area-inset-bottom));
		display: flex;
		gap: 0.45rem;
	}

	.drive {
		display: grid;
		place-items: center;
		width: var(--drive);
		height: var(--drive);
		border-radius: 1.35rem;
	}

	.drive svg {
		width: 46%;
		height: 46%;
	}

	.touch .drive.held,
	.touch .drive:active {
		background:
			linear-gradient(180deg, rgb(255 255 255 / 0.32), rgb(255 255 255 / 0.14)), rgb(40 52 84 / 0.7);
	}

	.pedals {
		position: absolute;
		right: calc(0.5rem + env(safe-area-inset-right));
		bottom: calc(0.5rem + env(safe-area-inset-bottom));
		display: flex;
		align-items: flex-end;
		gap: 0.45rem;
	}

	.pedals button {
		display: grid;
		place-items: center;
		align-content: center;
		gap: 0.06rem;
		font-size: 0.64rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		line-height: 1;
		text-transform: uppercase;
	}

	.pedals svg {
		width: 1.45rem;
		height: 1.45rem;
	}

	.touch .brake {
		width: calc(var(--drive) * 0.9);
		height: calc(var(--drive) * 0.94);
		border-radius: 1.15rem;
		background:
			linear-gradient(180deg, rgb(240 50 58 / 0.62), rgb(135 20 30 / 0.62)), rgb(40 16 22 / 0.6);
	}

	.touch .brake.held,
	.touch .brake:active {
		background: linear-gradient(180deg, rgb(255 84 92 / 0.88), rgb(180 28 40 / 0.85));
	}

	.touch .gas {
		width: calc(var(--drive) * 1.12);
		height: calc(var(--drive) * 1.12);
		border-radius: 1.35rem;
		color: #2b2000;
		background: linear-gradient(180deg, #ffe36e, #f7ad28);
		box-shadow:
			0 5px 14px rgb(0 0 0 / 0.26),
			inset 0 2px 0 rgb(255 255 255 / 0.55);
	}

	.touch .gas.held,
	.touch .gas:active {
		background: linear-gradient(180deg, #fff09a, #ffbf3f);
	}

	@media (prefers-reduced-motion: reduce) {
		.touch button {
			transition: none;
		}
	}
</style>
