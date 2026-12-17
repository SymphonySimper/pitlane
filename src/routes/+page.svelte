<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { options } from '#lib/settings.svelte.ts';
	import Menu from '#lib/ui/Menu.svelte';
	import Hud from '#lib/ui/Hud.svelte';
	import Pause from '#lib/ui/Pause.svelte';
	import Results from '#lib/ui/Results.svelte';
	import Stats from '#lib/ui/Stats.svelte';

	function canvas(node: HTMLCanvasElement) {
		void app.boot(node);
		return () => app.engine?.dispose();
	}
</script>

<svelte:window onpointerdown={() => app.gesture()} onkeydown={() => app.gesture()} />
<svelte:document onvisibilitychange={() => app.hidden(document.hidden)} />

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

<style>
	canvas {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}

	.loading {
		position: fixed;
		inset: 0;
		display: grid;
		place-items: end;
		padding: 1.5rem;
		font-size: 1.25rem;
		pointer-events: none;
	}

	.loading.cover {
		place-items: center;
		font-size: 1.8rem;
		background: #141826;
		pointer-events: auto;
	}

	.loading span::after {
		content: '…';
	}
</style>
