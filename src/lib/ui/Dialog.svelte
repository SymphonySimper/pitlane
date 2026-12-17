<script lang="ts">
	import type { Snippet } from 'svelte';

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
	<div class="box" role="dialog" aria-label={title} {@attach focusFirst}>
		<h2>{title}</h2>
		{#if close}
			<button class="close" type="button" aria-label="Close" onclick={close}>
				<svg
					viewBox="0 0 24 24"
					aria-hidden="true"
					fill="none"
					stroke="currentColor"
					stroke-width="2.4"
					stroke-linecap="round"
				>
					<path d="M6 6l12 12M18 6 6 18" />
				</svg>
			</button>
		{/if}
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
			calc(0.75rem + env(safe-area-inset-bottom)) calc(0.75rem + env(safe-area-inset-left));
		background: rgb(7 10 19 / 0.62);
	}

	.box {
		position: relative;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr);
		gap: 0.9rem;
		min-width: min(20rem, 100%);
		max-width: 100%;
		max-height: 100%;
		overflow: hidden;
		padding: 1.25rem 1.15rem 1.45rem;
		border-radius: 1.5rem;
		border: 1px solid var(--panel-edge);
		background: linear-gradient(180deg, rgb(32 40 65 / 0.97), rgb(14 19 33 / 0.97));
		box-shadow:
			0 24px 60px rgb(0 0 0 / 0.45),
			inset 0 1px 0 rgb(255 255 255 / 0.1);
	}

	.content {
		display: grid;
		gap: 0.9rem;
		align-content: start;
		min-height: 0;
		overflow-y: auto;
		overflow-x: hidden;
		scrollbar-gutter: stable both-edges;
		scrollbar-width: thin;
		padding: 0.15rem;
		margin: -0.15rem;
	}

	h2 {
		padding: 0 1.8rem;
		font-size: 1.95rem;
		font-weight: 700;
		line-height: 1.15;
		text-align: center;
	}

	.close {
		position: absolute;
		top: 0.75rem;
		right: 0.75rem;
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		padding: 0;
		border-radius: 0.65rem;
		color: var(--soft);
		background: rgb(255 255 255 / 0.08);
		box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.1);
	}

	.close:hover {
		color: var(--ink);
	}

	.close svg {
		width: 0.95rem;
		height: 0.95rem;
	}

	.box :global(p) {
		text-align: center;
		color: var(--soft);
	}

	@media (hover: none) and (pointer: coarse) {
		.box {
			max-height: calc(100vh - 1rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
			max-height: calc(100dvh - 1rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
			gap: 0.65rem;
			padding: 0.9rem 0.9rem 1.05rem;
			border-radius: 1.15rem;
		}

		.content {
			gap: 0.65rem;
		}

		h2 {
			font-size: 1.55rem;
		}

		.close {
			top: 0.55rem;
			right: 0.55rem;
			width: 2.1rem;
			height: 2.1rem;
		}
	}
</style>
