<script lang="ts">
	// Your name and your car's colours.
	import { app } from '#lib/app.svelte.ts';
	import { saveSettings, settings } from '#lib/settings.svelte.ts';
	import { TEAMS, hex } from '#lib/sim/config.ts';

	const { focus = false }: { focus?: boolean } = $props();

	function pickTeam(team: number) {
		settings.team = team;
		saveSettings();
		void app.backdrop();
	}
</script>

<input
	type="text"
	aria-label="Your name"
	placeholder="Your name"
	maxlength="16"
	autocomplete="nickname"
	bind:value={settings.name}
	onchange={saveSettings}
	{@attach (node) => {
		if (focus) node.focus({ preventScroll: true });
	}}
/>
<div class="teams" role="radiogroup" aria-label="Car colours">
	{#each TEAMS as [main, accent], k (k)}
		<button
			type="button"
			role="radio"
			aria-checked={settings.team === k}
			aria-label="Colours {k + 1}"
			style:--main={hex(main)}
			style:--accent={hex(accent)}
			onclick={() => pickTeam(k)}
		></button>
	{/each}
</div>

<style>
	.teams {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.65rem;
	}

	button {
		height: 2.4rem;
		padding: 0;
		border: 4px solid var(--accent);
		background: var(--main);
	}
</style>
