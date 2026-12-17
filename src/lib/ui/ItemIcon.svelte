<script lang="ts">
	// A small toy for each powerup, in flat two-tone colours. `Item.NONE` is the empty hand.
	import { Item } from '#lib/sim/items.ts';

	const { item }: { item: Item } = $props();
</script>

<svg viewBox="-60 -60 120 120" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
	{#if item === Item.BOOST}
		<g transform="rotate(38)">
			<path fill="#ff8a1f" d="M-15 27C-23 42-10 48-8 62 0 57 2 60 3 66 14 58 22 44 15 27Z" />
			<path fill="#ffe066" d="M-7 28C-11 39-3 42 0 51 6 44 11 38 7 28Z" />
			<path fill="#c21c2b" d="M-20 2C-36 10-37 22-35 34L-17 24ZM20 2C36 10 37 22 35 34L17 24Z" />
			<path fill="#fffdf6" d="M0-58C22-42 27-12 17 27H-17C-27-12-22-42 0-58Z" />
			<path fill="#c9d6e6" d="M5-52C21-38 24-10 15.5 24H3C11-4 13-30 5-52Z" />
			<path fill="#f0323a" d="M0-58C11-50 18-39 20.5-27 8-22-8-22-20.5-27-18-39-11-50 0-58Z" />
			<circle cy="-6" r="10.5" fill="#49b7e8" />
			<path d="M-6-8A7 7 0 0 1 1-13" fill="none" stroke="#fff" stroke-width="3.5" />
		</g>
	{:else if item === Item.PUDDLE}
		<path
			fill="#2b8fd6"
			d="M-50 26C-54 12-36 8-24 10-14 0 14 0 24 9 38 4 54 12 50 26 47 40 26 38 14 42-2 50-20 44-28 41-40 43-48 37-50 26Z"
		/>
		<path
			fill="#6cc6ff"
			d="M-42 22C-40 14-28 16-20 17-8 8 12 8 20 16 32 12 44 16 42 24 36 32 20 28 8 33-8 38-18 32-26 32-36 33-42 29-42 22Z"
		/>
		<path fill="#2b8fd6" d="M4-52C20-30 25-23 25-12A21 21 0 0 1-17-12C-17-23-10-32 4-52Z" />
		<path
			fill="#6cc6ff"
			d="M4-52C12-40 17-26 14-14 11-2-2 6-11 2-15-2-17-7-17-12-17-23-10-32 4-52Z"
		/>
		<path d="M-8-12C-8-18-5-23-2-27" fill="none" stroke="#fff" stroke-width="5" />
	{:else if item === Item.BUBBLE}
		<circle r="46" fill="#9fe8ff" fill-opacity="0.45" stroke="#dff8ff" stroke-width="7" />
		<path d="M-29-9A31 31 0 0 1-8-30" fill="none" stroke="#fff" stroke-width="9" />
		<path d="M30 14A33 33 0 0 1 12 31" fill="none" stroke="#fff" stroke-width="6" />
		<circle cx="3" cy="-33" r="4.5" fill="#fff" />
	{:else if item === Item.SPRING}
		<path
			d="M-22 30 22 20-22 8 22-4-22-16 20-26"
			fill="none"
			stroke="#8fa3bd"
			stroke-width="10"
			transform="translate(0 3)"
		/>
		<path d="M-22 30 22 20-22 8 22-4-22-16 20-26" fill="none" stroke="#eef3fa" stroke-width="8" />
		<rect x="-38" y="32" width="76" height="17" rx="7" fill="#2f9a62" />
		<rect x="-34" y="-47" width="68" height="18" rx="8" fill="#c21c2b" />
		<rect x="-34" y="-47" width="68" height="11" rx="5.5" fill="#f5504f" />
	{:else if item === Item.GIANT}
		<path fill="#7a35d6" d="M-50 10C-50-6-40-12-28-13L-16-38H18L30-13C44-12 52-4 52 10V22H-50Z" />
		<path fill="#a667f0" d="M-50 8C-50-6-40-12-28-13L-16-38H18L30-13C44-12 52-6 52 8Z" />
		<path fill="#d8f1ff" d="M-17-14-9-30H-1V-14ZM6-30H13L21-14H6Z" />
		<circle cx="-27" cy="24" r="22" fill="#232c47" />
		<circle cx="28" cy="24" r="22" fill="#232c47" />
		<circle cx="-27" cy="24" r="9" fill="#ffcf33" />
		<circle cx="28" cy="24" r="9" fill="#ffcf33" />
	{:else if item === Item.HORN}
		<path d="M41-24C49-10 49 8 41 22" fill="none" stroke="#fff" stroke-width="7" />
		<path fill="#e09a1a" d="M-22-7 22-34C29-38 32-34 32-28V26C32 32 29 36 22 32L-22 8Z" />
		<path fill="#ffcf33" d="M-22-7 22-34C29-38 32-34 32-28V6L-22 2Z" />
		<circle cx="-35" cy="1" r="19" fill="#c21c2b" />
		<path fill="#f5504f" d="M-54 1A19 19 0 0 1-18-8C-22 8-38 14-51 11-53 8-54 5-54 1Z" />
	{:else if item === Item.PLUNGER}
		<g transform="rotate(32)">
			<path d="M0-4V52" stroke="#a8713a" stroke-width="13" />
			<path d="M-2-4V51" stroke="#e0aa66" stroke-width="7" />
			<path fill="#c21c2b" d="M-36-32C-36-8-24 6 0 6S36-8 36-32Z" />
			<path fill="#f5504f" d="M-36-32C-36-8-24 6-6 6 10-2 18-16 19-32Z" />
			<rect x="-42" y="-44" width="84" height="16" rx="8" fill="#e0353c" />
		</g>
	{:else}
		<circle
			r="38"
			fill="none"
			stroke="#fff"
			stroke-opacity="0.75"
			stroke-width="6"
			stroke-dasharray="14 15.84"
		/>
	{/if}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
