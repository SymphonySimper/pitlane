<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { hex, teamColors } from '#lib/sim/config.ts';

	const SIZE = 200;

	// The circuit from above with a dot per car. The outline is an SVG path drawn once; the dots are moved
	// from the race every HUD update.
	const race = app.race!;
	const t = race.track;
	let loX = Infinity;
	let loY = Infinity;
	let hiX = -Infinity;
	let hiY = -Infinity;
	for (let i = 0; i < t.count; i++) {
		loX = Math.min(loX, t.px[i]!);
		hiX = Math.max(hiX, t.px[i]!);
		loY = Math.min(loY, t.py[i]!);
		hiY = Math.max(hiY, t.py[i]!);
	}
	const scale = (SIZE * 0.9) / Math.max(hiX - loX, hiY - loY);
	const x = (v: number) => (v - (loX + hiX) / 2) * scale + SIZE / 2;
	const y = (v: number) => (v - (loY + hiY) / 2) * scale + SIZE / 2;

	const corners = Array.from({ length: Math.ceil(t.count / 4) }, (_, k) => k * 4);
	const path = `M${corners.map((i) => `${x(t.px[i]!).toFixed(1)} ${y(t.py[i]!).toFixed(1)}`).join('L')}Z`;

	const dots = $derived.by(() => {
		void app.hud.current; // redraw with the HUD
		void app.hud.speed;
		const followed = app.engine?.followed();
		return race.cars
			.filter((c) => !c.retired)
			.map((c) => ({
				index: c.index,
				x: x(c.x),
				y: y(c.y),
				me: c === followed,
				color: hex(teamColors(c.team)[0])
			}))
			.sort((a, b) => Number(a.me) - Number(b.me));
	});
</script>

<svg viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true">
	<path d={path} class="edge" />
	<path d={path} class="road" />
	<circle cx={x(t.px[0]!)} cy={y(t.py[0]!)} r="3.5" fill="#fff" />
	{#each dots as d (d.index)}
		<circle
			r={d.me ? 6 : 4.5}
			fill={d.me ? '#ffd84d' : d.color}
			stroke="#141826"
			stroke-width={d.me ? 2.5 : 1}
			transform="translate({d.x} {d.y})"
		/>
	{/each}
</svg>

<style>
	svg {
		position: fixed;
		left: 1rem;
		bottom: 1rem;
		width: 13rem;
		pointer-events: none;
	}

	path {
		fill: none;
		stroke-linejoin: round;
	}

	.edge {
		stroke: rgb(20 24 38 / 0.7);
		stroke-width: 8;
	}

	.road {
		stroke: #e6e9f0;
		stroke-width: 3.5;
	}
</style>
