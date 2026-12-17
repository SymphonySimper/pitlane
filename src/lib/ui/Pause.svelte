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
	<button onclick={() => app.leave()}>{app.online ? 'Leave' : 'Quit to menu'}</button>
</Dialog>

<style>
	p {
		text-align: center;
		color: var(--soft);
	}
</style>
