<script lang="ts">
	// A number that doesn't jitter as it counts. The font's digits have different widths (it has no tabular
	// figures), so each gets a cell as wide as the widest.
	// With `pad`, missing leading digits leave an empty cell.
	const { value, pad = 0 }: { value: string | number; pad?: number } = $props();
</script>

{#each String(value).padStart(pad) as c, k (k)}{#if c === ' ' || (c >= '0' && c <= '9')}<i>
			{c}
		</i>{:else}{c}{/if}{/each}

<style>
	i {
		display: inline-block;
		width: 0.6em;
		font-style: normal;
		text-align: center;
	}
</style>
