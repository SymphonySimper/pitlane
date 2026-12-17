<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import Dialog from './Dialog.svelte';
</script>

<Dialog title="Paused">
	{#if app.online}
		<p>The race goes on without you.</p>
	{/if}
	<button class="primary" onclick={() => app.setPaused(false)}>Resume</button>
	<!-- Disabled rather than removed, so nothing moves when the lead passes to someone else. -->
	<button disabled={app.online && !app.isLeader} onclick={() => app.restart()}>Restart race</button>
	{#if app.online}
		<button disabled={!app.isLeader} onclick={() => app.toLobby()}>Everyone to the lobby</button>
	{/if}
	<button class="quit" onclick={() => app.leave()}>{app.online ? 'Leave' : 'Quit to menu'}</button>
</Dialog>

<style>
	button {
		min-height: 2.6rem;
	}

	.quit {
		color: var(--soft);
	}

	@media (hover: none) and (pointer: coarse) {
		button {
			min-height: 2.25rem;
			padding: 0.35rem 0.8rem;
			font-size: 0.88rem;
		}

		.primary {
			font-size: 0.98rem;
		}
	}
</style>
