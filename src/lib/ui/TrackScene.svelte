<script lang="ts">
	// A track as a little paper diorama. It fills its parent and takes no part in the layout. What there is to
	// see stands on the right, clear of the name.
	import type { TrackId } from '#lib/sim/config.ts';

	const { id }: { id: TrackId } = $props();
</script>

<svg
	viewBox="0 0 170 64"
	preserveAspectRatio="xMaxYMax slice"
	aria-hidden="true"
	stroke="#1a2138"
	stroke-width="2"
	stroke-linejoin="round"
	stroke-linecap="round"
>
	{#if id === 'meadow'}
		<rect width="170" height="64" fill="#a5dcf5" stroke="none" />
		<path d="M-5 44C30 22 62 26 92 40S150 24 180 34V70H-5Z" fill="#b4dd92" />
		<path d="M-5 52C40 38 90 54 130 48S170 46 180 48V70H-5Z" fill="#7cc257" />
		<path d="M148 50V38M124 52V43" stroke-width="3.5" />
		<circle cx="148" cy="30" r="10.5" fill="#4fa548" />
		<circle cx="124" cy="37" r="7.5" fill="#f39cc3" />
	{:else if id === 'desert'}
		<rect width="170" height="64" fill="#ffe3b0" stroke="none" />
		<path d="M84 50 90 29H104L108 22H130L136 36 146 38 152 52Z" fill="#e58a4a" />
		<path d="M97 37H126M112 29H124" stroke="#b9602f" />
		<path d="M-5 48C40 38 90 54 130 48S170 46 180 48V70H-5Z" fill="#f2b566" />
		<path d="M150 54V28M150 45H141V37M150 41H159V33" stroke-width="9" />
		<path d="M150 54V28M150 45H141V37M150 41H159V33" stroke="#4fa548" stroke-width="5" />
	{:else if id === 'snow'}
		<rect width="170" height="64" fill="#a9cdf0" stroke="none" />
		<path d="M62 52 92 18 108 36 122 22 152 52Z" fill="#8d9cc0" />
		<path d="M81 30.5 92 18 102 29.5 96 33 91 28 86 34Z" fill="#fff" />
		<path d="M-5 50C40 38 90 54 130 48S170 46 180 48V70H-5Z" fill="#f7fbff" />
		<path d="M146 56V50" stroke-width="4" />
		<path d="M146 14 154 27H150L158 39H153L161 51H131L139 39H134L142 27H138Z" fill="#3c9a7c" />
		<path d="M146 14 151 22 146 25 141 22Z" fill="#fff" />
	{:else}
		<rect width="170" height="64" fill="#b5ebf5" stroke="none" />
		<path d="M-5 36H180V70H-5Z" fill="#3fb9d3" />
		<path d="M20 44H34M52 41H62M78 45H92" stroke="#b5ebf5" />
		<path d="M70 70C90 48 130 44 180 48V70Z" fill="#f6dda4" />
		<path d="M140 52C142 42 141 34 137 26" stroke-width="7.5" />
		<path d="M140 52C142 42 141 34 137 26" stroke="#b5794a" stroke-width="3.5" />
		<path
			d="M137 26C130 17 121 18 116 25 124 23 129 25 137 26 129 28 124 33 123 40 130 36 134 32 137 26 141 32 146 36 153 37 152 30 146 26 137 26 144 22 151 21 158 24 154 15 144 15 137 26Z"
			fill="#4fb45a"
		/>
	{/if}
</svg>

<style>
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
