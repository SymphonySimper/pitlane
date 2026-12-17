<script lang="ts">
	// The room you are in. Press it to copy the link for your friends.
	import { app } from '#lib/app.svelte.ts';

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		try {
			await navigator.clipboard.writeText(app.link);
		} catch {
			// No clipboard without HTTPS, as on a LAN: the old way still works there.
			const field = document.createElement('textarea');
			field.value = app.link;
			field.style.cssText = 'position: fixed; opacity: 0';
			document.body.append(field);
			field.select();
			const ok = document.execCommand('copy');
			field.remove();
			if (!ok) {
				app.notice = app.link;
				return;
			}
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 2000);
	}
</script>

<button type="button" onclick={copy} aria-label="Copy the link to {app.room || 'the open lobby'}">
	<strong>{app.room || 'Open'}</strong>
	<span role="status">{copied ? 'Copied!' : 'Copy link'}</span>
</button>

<style>
	/* A ticket with a stub, the same size whatever it says. */
	button {
		--top: var(--gold);
		--side: #d9a520;
		display: grid;
		align-content: center;
		width: 6.6rem;
		height: 2.7rem;
		padding: 0 0.55rem 3px;
		overflow: hidden;
		border-radius: 0.6rem;
		background:
			repeating-linear-gradient(var(--ink) 0 3px, transparent 3px 6px) 0.4rem 0 / 2px 100% no-repeat,
			repeating-linear-gradient(var(--ink) 0 3px, transparent 3px 6px) calc(100% - 0.4rem) 0 / 2px
				100% no-repeat,
			var(--top);
		line-height: 1.1;
		text-align: center;
	}

	button:hover {
		--top: #ffe583;
		--side: #e0b23a;
	}

	strong {
		font-size: 1.25rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		line-height: 1.1;
	}

	span {
		font-size: 0.75rem;
	}

	@media (hover: none) and (pointer: coarse) {
		button {
			width: 5.8rem;
			height: 2.3rem;
		}

		strong {
			font-size: 1.05rem;
		}

		span {
			font-size: 0.68rem;
		}
	}
</style>
