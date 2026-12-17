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
		width: 6.5rem;
		height: 3.6rem;
		padding: 0;
		overflow: hidden;
		line-height: 1.2;
		text-align: center;
	}

	strong {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--gold);
	}

	span {
		font-size: 0.85rem;
		color: var(--soft);
	}
</style>
