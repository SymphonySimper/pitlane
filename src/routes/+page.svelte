<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { upright } from '#lib/device.svelte.ts';
	import { options } from '#lib/settings.svelte.ts';
	import Menu from '#lib/ui/Menu.svelte';
	import Hud from '#lib/ui/Hud.svelte';
	import Pause from '#lib/ui/Pause.svelte';
	import Plane from '#lib/ui/Plane.svelte';
	import Results from '#lib/ui/Results.svelte';
	import RotateGate from '#lib/ui/RotateGate.svelte';
	import Stats from '#lib/ui/Stats.svelte';

	function canvas(node: HTMLCanvasElement) {
		void app.boot(node);
		return () => app.engine?.dispose();
	}

	function heroCanvas(node: HTMLCanvasElement) {
		app.attachHero(node);
	}

	// The renderer switches between the menu's comic panel and the full-screen race.
	$effect(() => {
		void app.screen;
		app.engine?.resize();
	});
</script>

<svelte:window
	onpointerdown={() => app.gesture()}
	onpointerup={() => app.gesture()}
	onkeydown={() => app.gesture()}
/>
<svelte:document onvisibilitychange={() => app.hidden(document.hidden)} />

<div class="app" inert={upright.matches}>
	{#if app.screen === 'menu'}
		<div class="paper-bg" aria-hidden="true"></div>
	{/if}
	<canvas class="hero-car" class:show={app.screen === 'menu'} {@attach heroCanvas}></canvas>
	<canvas class:backdrop={app.screen === 'menu'} {@attach canvas}></canvas>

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
			<div class="lap" aria-hidden="true"><i><Plane /></i></div>
			<span class="outlined">{app.loading}</span>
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

	.paper-bg {
		position: fixed;
		inset: 0;
		background: #fdf3da radial-gradient(rgb(140 108 55 / 0.07) 1px, transparent 1.2px) 0 0 / 12px
			12px;
	}

	canvas {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
		touch-action: none;
	}

	/* In the menu the live track is the comic's big panel: the canvas keeps its box and only clips. */
	canvas.backdrop {
		clip-path: var(--comic-clip, polygon(0 0, 0 0, 0 0, 0 0));
		pointer-events: none;
	}

	/* The player's car only, drawn over the page so it can break out of the panel. */
	.hero-car {
		display: none;
		z-index: 2;
		clip-path: var(--hero-clip, polygon(0 0, 0 0, 0 0, 0 0));
		pointer-events: none;
	}

	.hero-car.show {
		display: block;
	}

	.loading {
		position: fixed;
		inset: 0;
		z-index: 70;
		display: grid;
		place-items: end center;
		padding: 1.5rem;
		font-size: 0.95rem;
		font-weight: 600;
		pointer-events: none;
	}

	.loading.cover {
		place-content: center;
		place-items: center;
		gap: 0.9rem;
		font-size: 1.7rem;
		font-weight: 700;
		background: linear-gradient(#58aede, #c4e9f8);
		pointer-events: auto;
	}

	/* The plane flies laps of a round road. */
	.lap {
		display: none;
		width: 5rem;
		height: 5rem;
		border: 0.7rem solid #f7f8fb;
		border-radius: 50%;
		outline: 3px solid #1a2138;
		background: radial-gradient(#79bd55 66%, #1a2138 67%);
		animation: spin 1.6s linear infinite;
	}

	.cover .lap {
		display: block;
	}

	.lap i {
		display: block;
		width: 1.7rem;
		margin: -1.25rem auto 0;
		rotate: 90deg;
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
		.lap {
			animation: none;
		}
	}

	@media (hover: none) and (pointer: coarse) {
		.loading {
			padding: 0.8rem;
			font-size: 0.8rem;
		}

		.loading.cover {
			font-size: 1.2rem;
		}
	}
</style>
