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
	/* The same size whatever it says. */
	button {
		display: grid;
		align-content: center;
		width: 6.4rem;
		height: 2.6rem;
		padding: 0;
		overflow: hidden;
		border-color: rgb(255 216 77 / 0.34);
		background:
			linear-gradient(180deg, rgb(255 216 77 / 0.18), rgb(255 216 77 / 0.06)),
			rgb(255 255 255 / 0.06);
		line-height: 1.15;
		text-align: center;
	}

	button:hover {
		background:
			linear-gradient(180deg, rgb(255 216 77 / 0.26), rgb(255 216 77 / 0.1)),
			rgb(255 255 255 / 0.08);
	}

	strong {
		font-size: 1.22rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		line-height: 1.15;
		color: var(--gold);
	}

	span {
		font-size: 0.72rem;
		line-height: 1.15;
		color: var(--soft);
	}

	@media (hover: none) and (pointer: coarse) {
		button {
			width: 5.4rem;
			height: 2.45rem;
		}

		strong {
			font-size: 1.06rem;
		}

		span {
			font-size: 0.64rem;
		}
	}
</style>
