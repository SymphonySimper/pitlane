<script lang="ts">
	import type { Snippet } from 'svelte';

	const { title, children, close }: { title: string; children: Snippet; close?: () => void } =
		$props();

	function focusFirst(node: HTMLElement) {
		node.querySelector('button')?.focus({ preventScroll: true });
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close?.()} />

<div class="dim">
	<div class="box" role="dialog" aria-label={title} {@attach focusFirst}>
		<h2>{title}</h2>
		{@render children()}
	</div>
</div>

<style>
	.dim {
		position: fixed;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 1rem;
		background: rgb(10 12 20 / 0.45);
	}

	.box {
		display: grid;
		gap: 1rem;
		min-width: min(20rem, 100%);
		max-height: 100%;
		overflow-y: auto;
		scrollbar-gutter: stable both-edges;
		scrollbar-width: thin;
		padding: 1.5rem 1.25rem 2rem;
		border-radius: 1.5rem;
		border: 2px solid var(--panel-edge);
		background: rgb(20 24 38 / 0.94);
	}

	h2 {
		font-size: 2.2rem;
		font-weight: 700;
		text-align: center;
	}
</style>
