<script lang="ts">
	// On a phone held upright: the race is landscape-only. CSS shows this only for portrait touch screens.
	import { app } from '#lib/app.svelte.ts';
	import { upright } from '#lib/device.svelte.ts';
	import { Phase } from '#lib/sim/race.ts';

	// Turning the phone upright mid-race shouldn't let an offline race keep running behind the gate.
	$effect(() => {
		void app.screen; // also catches a race loaded straight into portrait with `?solo`
		if (!upright.matches) return;
		app.clearTouch();
		if (app.race && !app.online && app.race.phase !== Phase.OVER) app.setPaused(true);
	});
</script>

<div class="gate" role="dialog" aria-label="Turn your phone sideways" aria-modal="true">
	<div class="card">
		<div class="phone" aria-hidden="true"><i></i></div>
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
			background:
				radial-gradient(circle at 50% 30%, rgb(44 56 92 / 0.55), transparent 55%), #101420;
			text-align: center;
		}
	}

	.card {
		display: grid;
		justify-items: center;
		gap: 0.85rem;
		width: min(20rem, 100%);
		padding: 1.75rem 1.4rem 1.5rem;
		border: 1px solid var(--panel-edge);
		border-radius: 1.75rem;
		background: linear-gradient(180deg, rgb(29 36 58 / 0.92), rgb(15 20 33 / 0.94));
		box-shadow:
			0 18px 50px rgb(0 0 0 / 0.4),
			inset 0 1px 0 rgb(255 255 255 / 0.12);
	}

	.phone {
		display: grid;
		place-items: center;
		width: 4.6rem;
		height: 4.6rem;
		border-radius: 1.3rem;
		background: rgb(255 255 255 / 0.07);
		color: var(--gold);
	}

	.phone i {
		display: block;
		width: 1.35rem;
		height: 2.45rem;
		border: 0.18rem solid currentColor;
		border-radius: 0.4rem;
		animation: tip 2.4s ease-in-out infinite;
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
		color: var(--gold);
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
		.phone i {
			animation: none;
			transform: rotate(-90deg);
		}
	}
</style>
