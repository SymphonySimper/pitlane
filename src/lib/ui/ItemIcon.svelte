<script lang="ts">
	// A small pictogram for each powerup, drawn in the current colour. `Item.NONE` is the empty slot.
	import { Item } from '#lib/sim/items.ts';

	const { item }: { item: Item } = $props();
</script>

<svg
	viewBox="0 0 24 24"
	aria-hidden="true"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
>
	{#if item === Item.BOOST}
		<path
			fill="currentColor"
			stroke="none"
			d="M12.5 2c.8 4 5 5.3 5 10a5.5 5.5 0 0 1-11 0c0-2 1-3.4 2.2-4.3.1 1.8.8 2.6 1.7 2.9C10 8 10.8 5.6 12.5 2z"
		/>
		<path d="M12 21v-4" />
	{:else if item === Item.PUDDLE}
		<path
			fill="currentColor"
			stroke="none"
			d="M12 3c3 4.5 6.2 7.2 6.2 10.8a6.2 6.2 0 0 1-12.4 0C5.8 10.2 9 7.5 12 3z"
		/>
		<path d="M9 14.5a3 3 0 0 0 2.5 2.5" stroke="#fff" stroke-width="1.4" />
	{:else if item === Item.BUBBLE}
		<circle cx="12" cy="12" r="8.5" />
		<path d="M7.5 10.5a5 5 0 0 1 3.5-3.4" stroke-width="1.6" />
		<circle cx="15" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
	{:else if item === Item.SPRING}
		<path d="M12 19V8 M7.5 12.5 12 8l4.5 4.5 M6 4h12" />
		<path d="M5 20h14" stroke-width="1.5" />
	{:else if item === Item.GIANT}
		<rect x="8.5" y="8.5" width="7" height="7" rx="1.5" fill="currentColor" stroke="none" />
		<path d="M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5" />
	{:else if item === Item.HORN}
		<path d="M3 10v4h3l8 5V5l-8 5H3z" fill="currentColor" stroke="none" />
		<path d="M17.5 9.5a4.2 4.2 0 0 1 0 5 M7 13.5l1.2 4.5" />
	{:else if item === Item.PLUNGER}
		<path d="M12 10v11" />
		<path d="M5.5 4h13v2a6.5 6.5 0 0 1-13 0V4z" fill="currentColor" stroke="none" />
	{:else}
		<circle cx="12" cy="12" r="8.5" stroke-dasharray="2.5 3.2" />
		<path d="M9.5 12h5" />
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
