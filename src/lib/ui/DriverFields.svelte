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
	input {
		width: 100%;
		height: 2.35rem;
		font-size: 0.97rem;
	}

	.teams {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.36rem;
	}

	button {
		height: 1.72rem;
		padding: 0;
		border: 1px solid rgb(255 255 255 / 0.25);
		border-radius: 0.65rem;
		background: linear-gradient(135deg, var(--main) 0 58%, var(--accent) 58% 100%);
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.3),
			0 2px 0 rgb(0 0 0 / 0.22);
	}

	button:hover {
		background: linear-gradient(135deg, var(--main) 0 58%, var(--accent) 58% 100%);
		filter: brightness(1.08);
	}

	button[aria-checked='true'] {
		border-color: rgb(255 255 255 / 0.5);
	}

	@media (hover: none) and (pointer: coarse) {
		input {
			height: 2.15rem;
			padding: 0.3rem 0.65rem;
			font-size: 1rem;
		}

		.teams {
			gap: 0.3rem;
		}

		button {
			height: 1.95rem;
			border-radius: 0.55rem;
		}
	}
</style>
