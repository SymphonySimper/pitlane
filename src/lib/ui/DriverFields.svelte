<script lang="ts">
	// Your name and your car's colours.
	import { app } from '#lib/app.svelte.ts';
	import { saveSettings, settings } from '#lib/settings.svelte.ts';
	import { TEAMS } from '#lib/sim/config.ts';
	import Face from './Face.svelte';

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
	{#each TEAMS.keys() as k (k)}
		<button
			type="button"
			role="radio"
			aria-checked={settings.team === k}
			aria-label="Colours {k + 1}"
			onclick={() => pickTeam(k)}
		>
			<Face team={k} />
		</button>
	{/each}
</div>

<style>
	input {
		width: 100%;
		height: 2.4rem;
		font-size: 1rem;
		font-weight: 600;
	}

	.teams {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.4rem 0.5rem;
	}

	/* Ten drivers to pick from, each in the colours of a car. */
	button {
		--top: var(--paper-low);
		display: grid;
		place-items: center;
		height: 1.8rem;
		padding: 0;
		border: 0;
		border-radius: 0.7rem;
		box-shadow: none;
		font-size: 1.1rem;
	}

	button:hover,
	button[aria-checked='true'] {
		--top: #ffe9a3;
	}

	button[aria-checked='true'] {
		box-shadow:
			inset 0 0 0 2px var(--ink),
			0 0 0 3px var(--gold);
	}

	@media (min-height: 46rem) {
		button {
			height: 2.3rem;
			font-size: 1.35rem;
		}
	}

	@media (hover: none) and (pointer: coarse) {
		input {
			height: 2.2rem;
			padding: 0.3rem 0.65rem;
		}

		.teams {
			gap: 0.35rem 0.4rem;
		}

		button {
			height: 2rem;
			font-size: 1.15rem;
		}
	}
</style>
