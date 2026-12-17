<script lang="ts">
	import type { Snippet } from 'svelte';
	import TitlePlate from './TitlePlate.svelte';

	const { title, children, close }: { title: string; children: Snippet; close?: () => void } =
		$props();

	/** Unless something inside took the focus already; the primary action is the safe default. */
	function focusFirst(node: HTMLElement) {
		if (node.contains(document.activeElement)) return;
		const first =
			node.querySelector<HTMLButtonElement>('button.primary:not(.close)') ??
			node.querySelector<HTMLButtonElement>('button:not(.close)');
		first?.focus({ preventScroll: true });
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close?.()} />

<div class="dim">
	<div class="box paper" role="dialog" aria-label={title} {@attach focusFirst}>
		<TitlePlate>
			<h2 class="outlined">{title}</h2>
			{#if close}
				<button class="close" type="button" aria-label="Close" onclick={close}>
					<svg
						viewBox="0 0 24 24"
						aria-hidden="true"
						fill="none"
						stroke="currentColor"
						stroke-width="3.4"
						stroke-linecap="round"
					>
						<path d="M6 6l12 12M18 6 6 18" />
					</svg>
				</button>
			{/if}
		</TitlePlate>
		<div class="content">{@render children()}</div>
	</div>
</div>

<style>
	.dim {
		position: fixed;
		inset: 0;
		z-index: 60;
		display: grid;
		place-items: center;
		padding: calc(0.75rem + env(safe-area-inset-top)) calc(0.75rem + env(safe-area-inset-right))
			calc(1rem + env(safe-area-inset-bottom)) calc(0.75rem + env(safe-area-inset-left));
		background: rgb(22 40 78 / 0.55);
	}

	.box {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		gap: 0.7rem;
		min-width: min(21rem, 100%);
		max-width: 100%;
		max-height: 100%;
		overflow: hidden;
		padding: 0.8rem 0.8rem 1rem;
	}

	/* The padding is room for the focus rings, which would be cut off with the rest. */
	.content {
		display: grid;
		gap: 0.8rem;
		align-content: start;
		min-height: 0;
		overflow-y: auto;
		overflow-x: hidden;
		scrollbar-gutter: stable both-edges;
		scrollbar-width: thin;
		padding: 0.35rem;
		margin: -0.1rem -0.35rem -0.35rem;
	}

	h2 {
		--edge: 5.5px;
		position: relative;
		padding: 0.3rem 3rem 0.75rem;
		font-size: 1.8rem;
		font-weight: 700;
		line-height: 1.15;
		text-align: center;
	}

	.close {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		display: grid;
		place-items: center;
		width: 2.2rem;
		height: 2.2rem;
		padding: 0 0 2px;
		border-radius: 0.7rem;
	}

	.close svg {
		width: 1rem;
		height: 1rem;
	}

	.box :global(p) {
		text-align: center;
		color: var(--soft);
	}

	@media (hover: none) and (pointer: coarse) {
		.dim {
			padding: calc(0.4rem + env(safe-area-inset-top)) calc(0.75rem + env(safe-area-inset-right))
				calc(0.7rem + env(safe-area-inset-bottom)) calc(0.75rem + env(safe-area-inset-left));
		}

		.box {
			gap: 0.4rem;
			padding: 0.55rem 0.6rem 0.65rem;
		}

		.content {
			gap: 0.5rem;
		}

		h2 {
			--edge: 4.5px;
			padding-block: 0.15rem 0.5rem;
			font-size: 1.5rem;
		}

		.close {
			top: 0.1rem;
			right: 0.2rem;
		}
	}
</style>
