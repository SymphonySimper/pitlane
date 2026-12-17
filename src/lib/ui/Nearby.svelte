<script lang="ts">
	// Arrows around your car for drivers close behind or alongside. They fade with distance and point the
	// way the other car is from you, in its team colour.
	import { app } from '#lib/app.svelte.ts';
	import { hex, teamColors } from '#lib/sim/config.ts';

	let width = $state(typeof window === 'undefined' ? 0 : window.innerWidth);
	let height = $state(typeof window === 'undefined' ? 0 : window.innerHeight);

	const arrows = $derived.by(() => {
		const cx = width * 0.5;
		const cy = height * 0.59;
		const rx = width * 0.15;
		const ry = height * 0.185;
		return app.hud.nearby.map((a) => {
			const rad = (a.bearing * Math.PI) / 180;
			return {
				index: a.index,
				x: cx + Math.sin(rad) * rx,
				y: cy - Math.cos(rad) * ry,
				turn: a.bearing,
				strength: a.strength,
				main: hex(teamColors(a.team)[0])
			};
		});
	});
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} />

{#if arrows.length}
	<div class="nearby" aria-hidden="true">
		{#each arrows as a (a.index)}
			<svg
				class="near"
				viewBox="-40 -40 80 80"
				style:--x="{a.x}px"
				style:--y="{a.y}px"
				style:--turn="{a.turn}deg"
				style:--main={a.main}
				style:opacity={a.strength}
			>
				<path class="ink" d="M0 -34 L32 4 L14 4 L0 21 L-14 4 L-32 4 Z" transform="translate(0 7)" />
				<path
					class="side"
					d="M0 -34 L32 4 L14 4 L0 21 L-14 4 L-32 4 Z"
					transform="translate(0 4)"
				/>
				<path class="top" d="M0 -34 L32 4 L14 4 L0 21 L-14 4 L-32 4 Z" />
				<path class="shine" d="M-15 1 L-1 -17" />
			</svg>
		{/each}
	</div>
{/if}

<style>
	.nearby {
		position: fixed;
		inset: 0;
		pointer-events: none;
	}

	.near {
		position: absolute;
		top: 0;
		left: 0;
		overflow: visible;
		width: clamp(2.4rem, 7.2vh, 4rem);
		height: clamp(2.4rem, 7.2vh, 4rem);
		transform: translate(calc(var(--x) - 50%), calc(var(--y) - 50%)) rotate(var(--turn));
		filter: drop-shadow(0 3px 2px rgb(11 18 38 / 0.45));
	}

	path {
		stroke-linejoin: round;
	}

	.ink {
		fill: #1a2138;
		stroke: #1a2138;
		stroke-width: 8;
	}

	.side {
		fill: color-mix(in srgb, var(--main) 72%, #10162a);
		stroke: #1a2138;
		stroke-width: 8;
	}

	.top {
		fill: var(--main);
		stroke: #1a2138;
		stroke-width: 8;
	}

	.shine {
		fill: none;
		stroke: #fff;
		stroke-width: 4.5;
		stroke-linecap: round;
		opacity: 0.45;
	}
</style>
