<script lang="ts">
	// A driver in the running order: the game's round helmet with a crest and googly eyes, in team colours.
	import { hex, teamColors } from '#lib/sim/config.ts';

	const { team }: { team: number } = $props();
	const colors = $derived(teamColors(team));
</script>

<svg
	viewBox="-54 -66 108 120"
	aria-hidden="true"
	style:--main={hex(colors[0])}
	style:--trim={hex(colors[1])}
>
	<path class="trim" d="M-11-40C-12-62 10-66 13-42Z" stroke="#1a2138" stroke-width="6" />
	<circle class="dark" r="46" stroke="#1a2138" stroke-width="7" />
	<path class="main" d="M31.8-28.9A43 43 0 1 0-39.8 16.3 43 43 0 0 0 31.8-28.9Z" />
	<path class="trim" d="M-8-42.5C-6-34-6-28-7-18H7C7-28 7-34 9-42.2Z" />
	<path d="M-40-6C-34-22 34-22 40-6 43 18 26 33 0 33S-43 18-40-6Z" fill="#151a2b" />
	<circle cx="-16" cy="5" r="15" fill="#fff" />
	<circle cx="16" cy="5" r="15" fill="#fff" />
	<circle cx="-11" cy="6" r="7.5" fill="#10131f" />
	<circle cx="21" cy="6" r="7.5" fill="#10131f" />
</svg>

<style>
	svg {
		display: block;
		width: 1.35em;
		height: 1.5em;
	}

	.main {
		fill: var(--main);
	}

	.trim {
		fill: var(--trim);
	}

	.dark {
		fill: color-mix(in srgb, var(--main) 72%, #10162a);
	}
</style>
