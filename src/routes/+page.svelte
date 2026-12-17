<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { upright } from '#lib/device.svelte.ts';
	import { options } from '#lib/settings.svelte.ts';
	import Menu from '#lib/ui/Menu.svelte';
	import Hud from '#lib/ui/Hud.svelte';
	import Pause from '#lib/ui/Pause.svelte';
	import Results from '#lib/ui/Results.svelte';
	import RotateGate from '#lib/ui/RotateGate.svelte';
	import Stats from '#lib/ui/Stats.svelte';

	function canvas(node: HTMLCanvasElement) {
		void app.boot(node);
		return () => app.engine?.dispose();
	}
</script>

<svelte:window
	onpointerdown={() => app.gesture()}
	onpointerup={() => app.gesture()}
	onkeydown={() => app.gesture()}
/>
<svelte:document onvisibilitychange={() => app.hidden(document.hidden)} />

<div class="app" inert={upright.matches}>
	<canvas {@attach canvas}></canvas>

	{#if app.screen === 'menu'}
		<Menu />
	{:else}
		<Hud />
		{#if app.paused}
			<Pause />
		{:else if app.results}
			<Results results={app.results} />
		{/if}
	{/if}

	{#if app.loading}
		<div
			class="loading"
			class:cover={app.screen === 'race' || app.loading !== 'Loading'}
			role="status"
		>
			<span>{app.loading}</span>
		</div>
	{/if}

	{#if 'stats' in options}
		<Stats />
	{/if}
</div>

<RotateGate />

<style>
	.app {
		display: contents;
	}

	canvas {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		touch-action: none;
	}

	.loading {
		position: fixed;
		inset: 0;
		z-index: 70;
		display: grid;
		place-items: end center;
		padding: 1.5rem;
		color: var(--soft);
		font-size: 0.95rem;
		text-shadow: 0 2px 0 rgb(20 24 38 / 0.6);
		pointer-events: none;
	}

	.loading.cover {
		place-content: center;
		place-items: center;
		gap: 0.9rem;
		color: var(--ink);
		font-size: 1.55rem;
		font-weight: 600;
		background: radial-gradient(circle at 50% 38%, rgb(46 59 98 / 0.55), transparent 55%), #101420;
		pointer-events: auto;
	}

	.loading.cover::before {
		content: '';
		width: 3rem;
		height: 3rem;
		border-radius: 50%;
		border: 0.3rem solid rgb(255 255 255 / 0.13);
		border-top-color: var(--gold);
		animation: spin 0.85s linear infinite;
	}

	.loading span::after {
		content: '…';
	}

	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.loading.cover::before {
			animation-duration: 2.4s;
		}
	}

	@media (hover: none) and (pointer: coarse) {
		.loading {
			padding: 0.8rem;
			font-size: 0.8rem;
		}

		.loading.cover {
			font-size: 1.1rem;
		}

		.loading.cover::before {
			width: 2.2rem;
			height: 2.2rem;
		}
	}
</style>
