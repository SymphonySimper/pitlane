<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { saveSettings, settings } from '#lib/settings.svelte.ts';
	import { MAX_CARS, TRACK_IDS, TRACK_NAMES, teamColor, type TrackId } from '#lib/sim/config.ts';
	import DriverFields from './DriverFields.svelte';
	import Friends from './Friends.svelte';
	import Invite from './Invite.svelte';
	import Settings from './Settings.svelte';
	import Ticket from './Ticket.svelte';

	// Once connected, only the leader picks the race.
	const canPick = $derived(!app.online || app.isLeader);
	const uid = $props.id();
	let dialog = $state<'settings' | 'friends' | null>(null);
	/** The button that opened it, to give the focus back to. */
	let opener: HTMLElement | null = null;

	/** The one line of text that changes. It has its own reserved space, so nothing below it ever moves. */
	const status = $derived.by(() => {
		if (app.connecting) return 'Connecting…';
		if (!app.online) return 'Bouncy cartoon racing with your friends';
		if (app.serverRacing) return "A race is on. You'll be on the grid for the next one.";
		if (app.isLeader)
			return 'You lead. Copy the link for your friends, and start when everyone is in.';
		return `Waiting for ${app.leaderName} to start the race.`;
	});

	// Going in or out of a room changes the top of the panel, which a small window may have scrolled away.
	let panel: HTMLElement;
	$effect(() => {
		void app.online;
		panel.scrollTop = 0;
	});

	function open(which: 'settings' | 'friends') {
		opener = document.activeElement as HTMLElement | null;
		dialog = which;
	}

	function close() {
		dialog = null;
		opener?.focus();
	}

	function pickTrack(id: TrackId) {
		settings.track = id;
		saveSettings();
		void app.backdrop();
	}
</script>

{#snippet stepper(label: string, key: 'laps' | 'bots', lo: number, hi: number)}
	<div class="stepper">
		<label for="{uid}-{key}">{label}</label>
		<button
			type="button"
			aria-label="Fewer {key}"
			disabled={settings[key] <= lo}
			onclick={() => settings[key]--}
		>
			−
		</button>
		<input
			id="{uid}-{key}"
			type="number"
			min={lo}
			max={hi}
			bind:value={
				() => settings[key],
				(v) => (settings[key] = Math.min(Math.max(Math.round(Number(v) || lo), lo), hi))
			}
			onchange={saveSettings}
		/>
		<button
			type="button"
			aria-label="More {key}"
			disabled={settings[key] >= hi}
			onclick={() => settings[key]++}
		>
			+
		</button>
	</div>
{/snippet}

<!-- Nothing here may move or resize when something changes: every part has a fixed size in every state. -->
<main bind:this={panel}>
	<header>
		<h1>Pitlane</h1>
		{#if app.online}<Ticket />{/if}
		{#if app.notice}
			<p class="notice" role="alert">{app.notice}</p>
		{:else}
			<p>{status}</p>
		{/if}
	</header>

	{#if !app.online}
		<section class="who" aria-label="Driver">
			<DriverFields />
		</section>
	{:else}
		<section class="who" aria-label="Lobby">
			<ul class="roster">
				{#each { length: MAX_CARS }, k}
					{@const p = app.players[k]}
					{#if p}
						<li class="taken" class:me={p.id === app.me} style:--main={teamColor(p.team)}>
							<span>{p.name}</span>
							{#if p.id === app.leader}<b title="Leads the lobby">★</b>{/if}
						</li>
					{:else}
						<li aria-hidden="true"></li>
					{/if}
				{/each}
			</ul>
		</section>
	{/if}

	<div class="stack">
		<section aria-label="Race" class:hidden={!canPick}>
			<div class="tracks" role="radiogroup" aria-label="Track">
				{#each TRACK_IDS as id (id)}
					<button
						type="button"
						role="radio"
						class={id}
						aria-checked={settings.track === id}
						onclick={() => pickTrack(id)}
					>
						{TRACK_NAMES[id]}
					</button>
				{/each}
			</div>
			<div class="steppers">
				{@render stepper('Laps', 'laps', 1, 50)}
				{@render stepper('Bots', 'bots', 0, MAX_CARS - 1)}
			</div>
			<button
				type="button"
				class="powerups"
				role="switch"
				aria-checked={settings.items}
				onclick={() => {
					settings.items = !settings.items;
					saveSettings();
				}}
			>
				<span>Powerups</span>
				<b>{settings.items ? 'On' : 'Off'}</b>
			</button>
		</section>
		{#if !canPick}
			<p class="picking">{app.leaderName} picks the track, laps, bots and powerups.</p>
		{/if}
	</div>

	<section class="go" aria-label="Start">
		{#if app.online}
			<button
				class="primary"
				disabled={!app.isLeader || app.serverRacing}
				onclick={() => app.startOnline()}
			>
				Start race
			</button>
			<button onclick={() => app.leave()}>Leave lobby</button>
		{:else}
			<button class="primary" onclick={() => app.solo()}>Race the bots</button>
			<button class="friends" disabled={app.connecting} onclick={() => open('friends')}>
				Race friends
			</button>
		{/if}
	</section>

	<button type="button" onclick={() => open('settings')}>Settings and controls</button>
</main>

{#if dialog === 'settings'}
	<Settings {close} />
{:else if dialog === 'friends'}
	<Friends {close} />
{:else if app.invite}
	<Invite />
{/if}

<style>
	main {
		position: fixed;
		inset: 1.25rem auto 1.25rem 1.25rem;
		width: min(25rem, calc(100vw - 2.5rem));
		height: fit-content;
		max-height: calc(100vh - 2.5rem);
		overflow-y: auto;
		/* Space for the scrollbar is always there, so it can't push anything when it appears. */
		scrollbar-gutter: stable both-edges;
		scrollbar-width: thin;
		display: grid;
		gap: 1rem;
		padding: 1.25rem 0.75rem;
		border-radius: 1.5rem;
		border: 2px solid var(--panel-edge);
		background: var(--panel);
	}

	h1 {
		font-size: 3.4rem;
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.01em;
	}

	/* The ticket hangs in the corner, outside the flow: the header is the same with or without it. */
	header {
		position: relative;
	}

	header > :global(button) {
		position: absolute;
		top: 0;
		right: 0;
	}

	header p {
		height: 2lh;
		margin-top: 0.35rem;
		overflow: hidden;
		color: var(--soft);
	}

	header .notice {
		color: #ffcf8a;
	}

	section {
		display: grid;
		gap: 0.75rem;
	}

	/* As tall as six rows of drivers, on your own or in the lobby. */
	.who {
		height: 9.25rem;
		align-content: space-between;
	}

	.stack {
		display: grid;
	}

	.stack > * {
		grid-area: 1 / 1;
	}

	.hidden {
		visibility: hidden;
	}

	.picking {
		place-self: center;
		text-align: center;
		color: var(--soft);
	}

	.tracks {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}

	.tracks button {
		display: grid;
		place-items: end start;
		min-height: 4.6rem;
		padding: 0.6rem 0.8rem;
		font-weight: 600;
		color: #141826;
	}

	.meadow {
		background: linear-gradient(#9fd4f5 45%, #6fae4a 46%, #518a38);
	}

	.desert {
		background: linear-gradient(#f6dcb4 45%, #e29a58 46%, #c9753f);
	}

	.snow {
		background: linear-gradient(#a9c8ea 45%, #f4f8ff 46%, #cfdff2);
	}

	.tropic {
		background: linear-gradient(#8fe0ef 45%, #2fa9bd 46%, #2fa9bd 66%, #f2dfae 67%);
	}

	.steppers {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}

	.stepper {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.3rem;
	}

	.stepper label {
		grid-column: 1 / -1;
		color: var(--soft);
	}

	.stepper button {
		width: 2.5rem;
		padding: 0.45rem 0;
		font-size: 1.2rem;
	}

	.stepper input {
		padding: 0.6rem 0.2rem;
		text-align: center;
		appearance: textfield;
	}

	.stepper input::-webkit-inner-spin-button {
		appearance: none;
	}

	.powerups {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		height: 2.8rem;
		font-weight: 600;
	}

	.powerups b {
		color: var(--gold);
	}

	.powerups[aria-checked='false'] b {
		color: var(--soft);
	}

	.go {
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		white-space: nowrap;
	}

	.friends {
		background: #2b6fe0;
		font-size: 1.2rem;
		font-weight: 600;
	}

	.friends:hover {
		background: #4384ef;
	}

	.roster {
		height: 9.25rem;
		display: grid;
		grid-template: repeat(6, 1fr) / repeat(2, minmax(0, 1fr));
		grid-auto-flow: column;
		gap: 0 0.75rem;
	}

	.roster li {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		line-height: 1;
	}

	.roster li::before {
		content: '';
		flex: none;
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 50%;
		background: var(--main, var(--field));
	}

	.roster span {
		overflow: hidden;
		padding-block: 0.15em;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.roster .me,
	.roster b {
		color: var(--gold);
	}
</style>
