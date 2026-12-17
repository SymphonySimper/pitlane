<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { teamColor } from '#lib/sim/config.ts';

	// The circuit as a toy road, like the one under the speed: kerbs, a white top and thick sides, turned a
	// little and seen at a slant. It fills with gold as the lap goes by. The road is drawn once, in an SVG of
	// its own, so that moving the cars every HUD update never repaints it.
	const W = 224;
	const H = 150;
	/** The box the middle of the road has to fit in. The rest is for its width, its sides and the marker. */
	const ROAD_W = 194;
	const ROAD_H = 116;
	const CY = 70;
	const TURN = (-8 * Math.PI) / 180;
	const SLANT = 0.76;

	const race = app.race!;
	const t = race.track;
	const turnX = (px: number, py: number) => px * Math.cos(TURN) - py * Math.sin(TURN);
	const turnY = (px: number, py: number) => (px * Math.sin(TURN) + py * Math.cos(TURN)) * SLANT;

	let loX = Infinity;
	let loY = Infinity;
	let hiX = -Infinity;
	let hiY = -Infinity;
	for (let i = 0; i < t.count; i++) {
		const a = turnX(t.px[i]!, t.py[i]!);
		const b = turnY(t.px[i]!, t.py[i]!);
		loX = Math.min(loX, a);
		hiX = Math.max(hiX, a);
		loY = Math.min(loY, b);
		hiY = Math.max(hiY, b);
	}
	const scale = Math.min(ROAD_W / (hiX - loX), ROAD_H / (hiY - loY));
	const x = (px: number, py: number) => (turnX(px, py) - (loX + hiX) / 2) * scale + W / 2;
	const y = (px: number, py: number) => (turnY(px, py) - (loY + hiY) / 2) * scale + CY;

	const road = Array.from({ length: Math.ceil(t.count / 5) }, (_, k) => {
		const i = k * 5;
		return [x(t.px[i]!, t.py[i]!), y(t.px[i]!, t.py[i]!)] as const;
	});
	const path = `M${road.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L')}Z`;

	/** The way a direction on the ground points on the map, in degrees clockwise from up. */
	const bearing = (dx: number, dy: number) =>
		(Math.atan2(turnX(dx, dy), -turnY(dx, dy)) * 180) / Math.PI;
	const start = {
		x: x(t.px[0]!, t.py[0]!),
		y: y(t.px[0]!, t.py[0]!),
		turn: bearing(t.tx[0]!, t.ty[0]!)
	};

	/** How much of this lap the car has done, from 0 to 1. The grid is behind the line, so that is none of it. */
	const done = $derived.by(() => {
		void app.hud.seq;
		const car = app.engine?.followed();
		if (!car || car.distance <= 0) return 0;
		return app.hud.finished ? 1 : (car.distance / t.length) % 1;
	});

	const dots = $derived.by(() => {
		// Redraw on every HUD read. Do not key this on time or speed: after you finish, the time stops
		// and the speed drops to zero while the bots are still racing, which used to freeze the map.
		void app.hud.seq;
		const followed = app.engine?.followed();
		return race.cars
			.filter((c) => !c.retired)
			.map((c) => ({
				index: c.index,
				x: x(c.x, c.y),
				y: y(c.x, c.y),
				me: c === followed,
				color: teamColor(c.team)
			}))
			.sort((a, b) => Number(a.me) - Number(b.me));
	});
</script>

<div class="map" aria-hidden="true">
	<svg class="ribbon" viewBox="0 0 {W} {H}">
		<path d={path} class="shadow" transform="translate(0 13)" />
		<path d={path} class="ink" transform="translate(0 8)" />
		<path d={path} class="ink" transform="translate(0 4)" />
		<path d={path} class="side" transform="translate(0 5)" />
		<path d={path} class="ink" />
		<path d={path} class="kerb" />
		<path d={path} class="kerb pink" />
		<path d={path} class="edge" />
		<path d={path} class="road" />
	</svg>
	<svg class="cars" viewBox="0 0 {W} {H}">
		<path d={path} class="road done" pathLength="1" stroke-dasharray="{done} 2" />
		<g transform="translate({start.x} {start.y}) rotate({start.turn})">
			<path d="M-8 0H8" stroke="#1a2138" stroke-width="6.5" />
			<path d="M-6.5 0H6.5" stroke="#fff" stroke-width="3.6" stroke-dasharray="2.6 2.6" />
		</g>
		{#each dots as d (d.index)}
			<g transform="translate({d.x} {d.y})">
				{#if d.me}
					<!-- You: a larger white puck. -->
					<g class="me">
						<circle r="8.2" fill="#c3cfe2" stroke="#1a2138" stroke-width="3.4" />
						<circle cx="-0.9" cy="-1.3" r="6.1" fill="#fff" />
					</g>
				{:else}
					<circle class="dot" fill={d.color} />
				{/if}
			</g>
		{/each}
	</svg>
</div>

<style>
	.map {
		position: relative;
		width: 14rem;
		aspect-ratio: 224 / 150;
		--dot: 5px;
		--me: 1;
		--road: 1;
	}

	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	/* A layer of its own: the cars over it move 20 times a second. */
	.ribbon {
		will-change: transform;
	}

	path {
		stroke-linejoin: round;
	}

	.ribbon path,
	.road {
		fill: none;
		stroke-width: calc(var(--width) * var(--road));
	}

	.shadow {
		--width: 17px;
		stroke: rgb(11 18 38 / 0.28);
	}

	.ink {
		--width: 16.5px;
		stroke: #1a2138;
	}

	.side {
		--width: 13px;
		stroke: #33406a;
	}

	.kerb {
		--width: 13.5px;
		stroke: #fff;
	}

	.pink {
		stroke: #f07ab4;
		stroke-dasharray: 7;
	}

	.edge {
		--width: 10px;
		stroke: #1a2138;
	}

	.road {
		--width: 7.8px;
		stroke: #f7f8fb;
	}

	.done {
		stroke: #ffcf33;
	}

	.dot {
		r: var(--dot);
		stroke: #1a2138;
		stroke-width: calc(var(--dot) * 0.5);
	}

	.me {
		transform: scale(var(--me));
	}

	/* Half the size, so what is on the road shrinks less than the map does. */
	@media (hover: none) and (pointer: coarse) {
		.map {
			width: 7.1rem;
			--dot: 6.2px;
			--me: 1.3;
			--road: 1.15;
		}
	}
</style>
