<script lang="ts">
	// The picture a title stands in: sky, hills and the HUD's strip of road. It takes no part in the layout.
	// It is drawn from the bottom right corner at one size, so a wider plate shows more road, not a bigger one.
	import type { Snippet } from 'svelte';

	const { children }: { children: Snippet } = $props();
	const ROAD = 'M-20 60C70 48 170 70 270 62S430 56 510 62 660 68 730 58 790 48 830 46';
</script>

<div class="plate">
	<svg viewBox="0 0 800 72" aria-hidden="true" fill="none" stroke-linecap="round">
		<!-- High enough to be all there on a tall plate and not at all on a low one. -->
		<circle cx="752" cy="-3" r="12" fill="#ffe58a" />
		<path
			d="M560-9a7 7 0 0 1 13-3 8 8 0 0 1 14 3 4 4 0 0 1 0 8H562a4 4 0 0 1-2-8ZM318-9a7 7 0 0 1 13-3 8 8 0 0 1 14 3 4 4 0 0 1 0 8H320a4 4 0 0 1-2-8Z"
			fill="#fff"
			fill-opacity="0.85"
		/>
		<path
			d="M-10 44C50 24 120 28 190 42S330 22 400 36 520 46 580 38 690 18 740 26 790 32 820 26V90H-10Z"
			fill="#b4dd92"
		/>
		<path
			d="M-10 52C70 36 150 52 240 50S400 38 480 50 620 52 680 44 770 30 820 38V90H-10Z"
			fill="#8ccb63"
		/>
		<path d={ROAD} transform="translate(0 4)" stroke="#1a2138" stroke-width="13" />
		<path d={ROAD} stroke="#1a2138" stroke-width="13" />
		<path d={ROAD} stroke="#fff" stroke-width="10.4" />
		<path
			d={ROAD}
			stroke="#f07ab4"
			stroke-width="10.4"
			stroke-dasharray="7"
			stroke-linecap="butt"
		/>
		<path d={ROAD} stroke="#1a2138" stroke-width="8" />
		<path d={ROAD} stroke="#f7f8fb" stroke-width="6.4" />
	</svg>
	{@render children()}
</div>

<style>
	.plate {
		position: relative;
		overflow: hidden;
		border: 2px solid #1a2138;
		border-radius: 0.95rem;
		background: linear-gradient(#8fd2f2, #d3effa);
	}

	svg {
		position: absolute;
		right: 0;
		bottom: 0;
		width: 800px;
		height: 72px;
		overflow: visible;
	}
</style>
