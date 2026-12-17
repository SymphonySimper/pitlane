<script lang="ts">
	// On a phone held upright: the race is landscape-only. CSS shows this only for portrait touch screens.
	import { app } from '#lib/app.svelte.ts';
	import { upright } from '#lib/device.svelte.ts';
	import { Phase } from '#lib/sim/race.ts';
	import Plane from './Plane.svelte';
	import TitlePlate from './TitlePlate.svelte';

	// Turning the phone upright mid-race shouldn't let an offline race keep running behind the gate.
	$effect(() => {
		void app.screen; // also catches a race loaded straight into portrait with `?solo`
		if (!upright.matches) return;
		app.clearTouch();
		if (app.race && !app.online && app.race.phase !== Phase.OVER) app.setPaused(true);
	});
</script>

<div class="gate" role="dialog" aria-label="Turn your phone sideways" aria-modal="true">
	<div class="card paper">
		<TitlePlate>
			<div class="phone" aria-hidden="true"><Plane /></div>
		</TitlePlate>
		<h2>Turn your phone sideways</h2>
		<p>Pitlane is made for landscape racing.</p>
		{#if app.canFullscreen}
			<button type="button" class="primary" onclick={() => app.landscape()}>
				Full screen &amp; lock
			</button>
		{:else}
			<p class="hint">Turn off rotation lock, then turn your phone sideways.</p>
		{/if}
	</div>
</div>

<style>
	.gate {
		display: none;
	}

	@media (orientation: portrait) and (hover: none) and (pointer: coarse) {
		.gate {
			position: fixed;
			inset: 0;
			z-index: 200;
			display: grid;
			place-items: center;
			padding: calc(1.5rem + env(safe-area-inset-top)) 1.5rem
				calc(1.5rem + env(safe-area-inset-bottom));
			background: linear-gradient(#58aede, #c4e9f8 62%, #8ccb63 62.1%, #79bd55);
			text-align: center;
		}
	}

	.card {
		display: grid;
		gap: 0.85rem;
		width: min(20rem, 100%);
		padding: 0.8rem 0.8rem 1.1rem;
	}

	/* A toy phone with you on its screen, which is the right way up once it is turned. */
	.phone {
		position: relative;
		display: grid;
		align-items: center;
		width: 3.4rem;
		height: 5.8rem;
		margin: 1.1rem auto 1.4rem;
		padding: 0 0.7rem;
		border: 4px solid #1a2138;
		border-radius: 0.9rem;
		background: linear-gradient(to left, #a5dcf5 0 45%, #8ccb63 45%);
		box-shadow: 0 0 0 3px #fff;
		animation: tip 2.4s ease-in-out infinite;
	}

	.phone :global(svg) {
		rotate: 90deg;
	}

	h2 {
		font-size: 1.55rem;
		font-weight: 700;
		line-height: 1.1;
	}

	p {
		color: var(--soft);
		font-size: 0.95rem;
	}

	.hint {
		color: var(--ink);
		font-weight: 600;
	}

	button {
		width: 100%;
		margin-top: 0.25rem;
	}

	@keyframes tip {
		0%,
		30%,
		100% {
			transform: rotate(0deg);
		}
		55%,
		75% {
			transform: rotate(-90deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.phone {
			animation: none;
			transform: rotate(-90deg);
		}
	}
</style>
