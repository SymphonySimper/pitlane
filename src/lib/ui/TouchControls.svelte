<script lang="ts">
	// On-screen driving controls for phones and tablets. Shown only on touch screens by CSS.
	//
	// The left thumb steers: the stick comes to wherever it lands in the lower left, and how far it slides
	// sideways from there is how hard the car turns. The right thumb has the pedals. The powerup above them
	// is part of the HUD.
	import { app } from '#lib/app.svelte.ts';
	import type { TouchPedal } from '#lib/game/input.ts';
	import { clamp } from '#lib/sim/math.ts';
	import { tap } from './tap.ts';

	const { driving = true }: { driving?: boolean } = $props();

	/** How far the thumb slides for full lock, and how little counts as nothing, in pixels. */
	const REACH = 46;
	const DEAD = 4;
	/** How far the knob travels, and how near the screen's edge the middle of the stick may come. */
	const TRAVEL = 22;
	const MARGIN = 54;

	let zone: HTMLElement | undefined = $state();
	let ring: HTMLElement | undefined = $state();
	/** The finger on the stick. Another one landing in the area changes nothing. */
	let finger: number | null = null;
	let landed = 0;
	/** How far the stick has come from its place, and how it is held: -1 is full left here, 1 full right. */
	let moved = $state({ x: 0, y: 0 });
	let lean = $state(0);

	const pedals = new Map<number, TouchPedal>();
	const held = $state<Record<TouchPedal, boolean>>({ throttle: false, brake: false });

	const pauseTap = tap(() => app.setPaused(true));
	const respawnTap = tap(() => app.respawn());

	function capture(e: PointerEvent): void {
		e.preventDefault();
		try {
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		} catch {
			// A synthetic event may have no active pointer to capture.
		}
	}

	function steer(to: number): void {
		lean = to;
		app.steerTouch(-to); // the sim counts left as positive
	}

	function grab(e: PointerEvent): void {
		capture(e);
		if (finger !== null || !zone || !ring) return;
		finger = e.pointerId;
		landed = e.clientX;
		const area = zone.getBoundingClientRect();
		const home = { x: area.left + ring.offsetLeft, y: area.top + ring.offsetTop };
		const half = ring.offsetWidth / 2;
		moved = {
			x: Math.max(e.clientX, area.left + MARGIN) - home.x - half,
			y: Math.min(e.clientY, area.bottom - MARGIN) - home.y - half
		};
		steer(0);
	}

	function slide(e: PointerEvent): void {
		if (e.pointerId !== finger) return;
		const by = e.clientX - landed;
		const past = Math.max(Math.abs(by) - DEAD, 0) / (REACH - DEAD);
		steer(Math.sign(by) * clamp(past, 0, 1));
	}

	function letGo(e: PointerEvent): void {
		if (e.pointerId !== finger) return;
		finger = null;
		moved = { x: 0, y: 0 };
		steer(0);
	}

	function sync(): void {
		for (const pedal of ['throttle', 'brake'] as const) {
			const on = [...pedals.values()].includes(pedal);
			if (held[pedal] === on) continue;
			held[pedal] = on;
			app.pressTouch(pedal, on);
		}
	}

	function press(e: PointerEvent, pedal: TouchPedal): void {
		capture(e);
		pedals.set(e.pointerId, pedal);
		sync();
	}

	function release(e: PointerEvent): void {
		if (pedals.delete(e.pointerId)) sync();
	}

	function reset(): void {
		finger = null;
		moved = { x: 0, y: 0 };
		lean = 0;
		pedals.clear();
		held.throttle = held.brake = false;
		app.clearTouch();
	}

	$effect(() => {
		if (!driving) reset();
		return reset;
	});
</script>

<svelte:window onblur={reset} />
<svelte:document onvisibilitychange={reset} />

<div
	class="touch"
	role="group"
	aria-label="Touch controls"
	oncontextmenu={(e) => e.preventDefault()}
>
	{#if driving}
		<div
			class="steer"
			role="group"
			aria-label="Steering"
			bind:this={zone}
			onpointerdown={grab}
			onpointermove={slide}
			onpointerup={letGo}
			onpointercancel={letGo}
			onlostpointercapture={letGo}
		>
			<div class="ring" bind:this={ring} style:translate="{moved.x}px {moved.y}px">
				<svg viewBox="-52 -52 104 104" aria-hidden="true" fill="none" stroke-linecap="round">
					<circle r="45" fill="#1a2138" fill-opacity="0.22" />
					<circle r="45" stroke="#1a2138" stroke-opacity="0.35" stroke-width="8.5" />
					<circle r="45" stroke="#fff" stroke-width="5.5" />
					<g stroke="#ffcf33" stroke-width="5.5">
						<path d="M-37.3 25.2A45 45 0 0 1-37.3-25.2" opacity={lean < 0 ? 1 : 0} />
						<path d="M37.3-25.2A45 45 0 0 1 37.3 25.2" opacity={lean > 0 ? 1 : 0} />
					</g>
					<path
						d="M-31.5-5-36 0-31.5 5M31.5-5 36 0 31.5 5"
						stroke="#fff"
						stroke-width="3.4"
						stroke-linejoin="round"
					/>
				</svg>
				<svg
					class="knob"
					viewBox="-52 -52 104 104"
					aria-hidden="true"
					style:translate="{lean * TRAVEL}px"
				>
					<circle r="21" fill="#c3cfe2" stroke="#1a2138" stroke-width="4" />
					<path d="M-21 0A21 21 0 0 1 20-6C15 11-4 19-15 14.7A21 21 0 0 1-21 0Z" fill="#fff" />
					<path
						d="M0-11 9 7 0 3-9 7Z"
						fill="#e0262d"
						stroke="#e0262d"
						stroke-width="2"
						stroke-linejoin="round"
					/>
				</svg>
			</div>
		</div>

		<div class="pedals">
			{#each [['Brake', 'brake'], ['Gas', 'throttle']] as const as [name, pedal] (pedal)}
				<button
					type="button"
					class={pedal}
					class:held={held[pedal]}
					aria-label={name}
					onpointerdown={(e) => press(e, pedal)}
					onpointerup={release}
					onpointercancel={release}
					onlostpointercapture={release}
				>
					<span class="slab">
						<svg
							viewBox="0 0 24 12"
							aria-hidden="true"
							fill="none"
							stroke="#fff"
							stroke-width="4.6"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d={pedal === 'brake' ? 'M3 2 12 10 21 2' : 'M3 10 12 2 21 10'} />
						</svg>
						<span class="name">{name}</span>
					</span>
				</button>
			{/each}
		</div>
	{/if}

	<div class="system" role="group" aria-label="Race controls">
		<button type="button" aria-label="Pause" {...pauseTap}>
			<svg viewBox="-21 -21 42 42" aria-hidden="true">
				<rect x="-8" y="-9" width="5.5" height="18" rx="2" fill="#fff" />
				<rect x="2.5" y="-9" width="5.5" height="18" rx="2" fill="#fff" />
			</svg>
		</button>
		<!-- Disabled rather than removed, so Pause stays where it is. -->
		<button type="button" aria-label="Back on track" disabled={!driving} {...respawnTap}>
			<svg viewBox="-21 -21 42 42" aria-hidden="true">
				<path
					d="M-7.5-4.5A8.7 8.7 0 1 1-8.5 2.5"
					fill="none"
					stroke="#fff"
					stroke-width="3.4"
					stroke-linecap="round"
				/>
				<path d="M-12-11.5V-1.5H-2Z" fill="#fff" />
			</svg>
		</button>
	</div>
</div>

<style>
	.touch {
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

	/* Every button is an area to touch, larger than the picture in it. */
	.touch button {
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		background: none;
		box-shadow: none;
		pointer-events: auto;
		touch-action: none;
	}

	.touch button:active {
		transform: none;
	}

	.steer {
		position: absolute;
		left: 0;
		bottom: 0;
		width: 40%;
		height: 58%;
		pointer-events: auto;
		touch-action: none;
	}

	.ring {
		position: absolute;
		left: calc(var(--hud-left) + 0.6rem);
		bottom: calc(0.85rem + env(safe-area-inset-bottom));
		width: 6.5rem;
		height: 6.5rem;
		pointer-events: none;
	}

	.ring svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	/* 9 pixels of each area are around the slab. Its bottom edge is the screen's, less the safe area. */
	.pedals {
		position: absolute;
		right: calc(var(--hud-right) - 0.5rem);
		bottom: env(safe-area-inset-bottom);
		display: flex;
		gap: 0.6rem;
	}

	.pedals button {
		width: 4.6rem;
		height: 5.25rem;
	}

	.pedals .throttle {
		width: 4.9rem;
	}

	.slab {
		display: grid;
		place-items: center;
		align-content: center;
		gap: 0.3rem;
		width: 3.75rem;
		height: 3.75rem;
		border: 4px solid #fff;
		border-radius: 1.15rem;
		background: rgb(212 47 59 / 0.66);
		box-shadow:
			0 0 0 1.5px rgb(26 33 56 / 0.35),
			inset 0 0 0 1.5px rgb(26 33 56 / 0.35);
	}

	.throttle .slab {
		width: 4.15rem;
		height: 4.15rem;
		background: rgb(47 154 98 / 0.66);
	}

	.slab svg {
		width: 1.4rem;
		height: 0.7rem;
	}

	.name {
		color: #fff;
		font-size: 1rem;
		font-weight: 700;
		line-height: 1;
		-webkit-text-stroke: 3.2px #1a2138;
		paint-order: stroke fill;
	}

	.held .slab {
		border-color: #ffcf33;
		background: rgb(226 60 72 / 0.9);
		transform: scale(0.95);
	}

	.throttle.held .slab {
		background: rgb(56 178 114 / 0.9);
	}

	.system {
		position: absolute;
		top: calc(0.4rem + env(safe-area-inset-top));
		left: 50%;
		translate: -50%;
		display: flex;
		gap: 0.6rem;
	}

	.system button {
		width: 2.75rem;
		height: 2.75rem;
	}

	.system svg {
		width: 1.95rem;
		height: 1.95rem;
		border-radius: 50%;
		background: rgb(26 33 56 / 0.5);
	}

	.system button:active svg {
		background: rgb(26 33 56 / 0.8);
	}
</style>
