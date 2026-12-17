<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { saveSettings, settings } from '#lib/settings.svelte.ts';
	import { MAX_CARS, TRACK_IDS, TRACK_NAMES, type TrackId } from '#lib/sim/config.ts';
	import DriverFields from './DriverFields.svelte';
	import Face from './Face.svelte';
	import Friends from './Friends.svelte';
	import Invite from './Invite.svelte';
	import Plane from './Plane.svelte';
	import Settings from './Settings.svelte';
	import Ticket from './Ticket.svelte';
	import TitlePlate from './TitlePlate.svelte';
	import TrackScene from './TrackScene.svelte';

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
<main class="paper" bind:this={panel}>
	<header>
		<TitlePlate>
			<div class="brand">
				<span class="plane"><Plane /></span>
				<h1 class="outlined">Pitlane</h1>
			</div>
			{#if app.online}<Ticket />{/if}
		</TitlePlate>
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
						<li class="taken" class:me={p.id === app.me}>
							<Face team={p.team} />
							<span>{p.name}</span>
							<b class:on={p.id === app.leader} aria-hidden="true" title="Leads the lobby">★</b>
						</li>
					{:else}
						<li aria-hidden="true"><i></i></li>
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
						<TrackScene {id} />
						<span class="name outlined">{TRACK_NAMES[id]}</span>
						<span class="check" aria-hidden="true">✓</span>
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
				<i class="switch" aria-hidden="true"></i>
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
				<span class="icon play" aria-hidden="true"></span>
				<span>Start race</span>
			</button>
			<button onclick={() => app.leave()}>
				<span class="icon leave" aria-hidden="true"></span>
				<span>Leave lobby</span>
			</button>
		{:else}
			<button class="primary" onclick={() => app.solo()}>
				<span class="icon play" aria-hidden="true"></span>
				<span>Race the bots</span>
			</button>
			<button class="friends" disabled={app.connecting} onclick={() => open('friends')}>
				<span class="icon people" aria-hidden="true"></span>
				<span>Race friends</span>
			</button>
		{/if}
	</section>

	<button type="button" class="settings-button" onclick={() => open('settings')}>
		<span class="icon gear" aria-hidden="true"></span>
		<span>Settings and controls</span>
	</button>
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
		inset: 1rem auto auto 1rem;
		width: min(25.5rem, calc(100vw - 2rem));
		height: fit-content;
		/* Less the side of the card, which hangs below it. */
		max-height: calc(100vh - 2.2rem);
		max-height: calc(100dvh - 2.2rem);
		overflow-y: auto;
		/* Space for the scrollbar is always there, so it can't push anything when it appears. */
		scrollbar-gutter: stable both-edges;
		scrollbar-width: thin;
		display: grid;
		gap: 0.45rem;
		padding: 0.55rem 0.55rem 0.6rem;
	}

	.brand {
		position: relative;
		width: fit-content;
		padding: 0.2rem 0 0.75rem 0.8rem;
	}

	h1 {
		--edge: 7px;
		font-size: 2.9rem;
		font-weight: 700;
		line-height: 1;
	}

	/* Taking off from the end of the name. */
	.plane {
		position: absolute;
		top: 0.35rem;
		left: calc(100% + 0.9rem);
		width: 1.7rem;
		rotate: 62deg;
	}

	/* The ticket hangs in the corner, outside the flow: the header is the same with or without it. */
	header :global(button) {
		position: absolute;
		top: 0.55rem;
		right: 0.55rem;
	}

	header p {
		height: 2lh;
		margin-top: 0.35rem;
		padding-inline: 0.15rem;
		overflow: hidden;
		color: var(--soft);
		font-size: 0.88rem;
		line-height: 1.25;
	}

	header .notice {
		color: #b01f2c;
		font-weight: 600;
	}

	section {
		display: grid;
		gap: 0.5rem;
	}

	/* As tall as six rows of drivers, on your own or in the lobby. */
	.who {
		height: 7rem;
		align-content: center;
		gap: 0.45rem;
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
		padding: 0.5rem;
		text-align: center;
		color: var(--soft);
	}

	.tracks {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.55rem;
	}

	.tracks button {
		position: relative;
		display: grid;
		align-content: end;
		justify-items: start;
		height: 3rem;
		padding: 0.2rem 0.5rem 0.3rem;
		overflow: hidden;
		background: var(--sky);
		box-shadow: 0 2px 0 var(--ink);
		line-height: 1.15;
		text-align: left;
	}

	.tracks button:hover {
		filter: brightness(1.06);
	}

	.tracks button[aria-checked='true'] {
		box-shadow:
			0 0 0 3px var(--gold),
			0 0 0 5px var(--ink);
	}

	.name {
		position: relative;
		font-size: 1rem;
		font-weight: 700;
	}

	.check {
		position: absolute;
		top: 0.2rem;
		right: 0.2rem;
		display: grid;
		place-items: center;
		width: 1.25rem;
		height: 1.25rem;
		border: 2px solid var(--ink);
		border-radius: 50%;
		background: var(--gold);
		font-size: 0.7rem;
		font-weight: 700;
		line-height: 1;
		opacity: 0;
		transition: opacity 120ms;
	}

	[aria-checked='true'] > .check {
		opacity: 1;
	}

	.steppers {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.55rem;
	}

	.stepper {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.16rem;
		padding: 0.25rem 0.35rem 0.4rem;
		border-radius: 0.85rem;
		background: var(--paper-low);
	}

	.stepper label {
		grid-column: 1 / -1;
		color: var(--soft);
		font-size: 0.8rem;
		font-weight: 600;
		line-height: 1.1;
		text-align: center;
	}

	.stepper button {
		width: 2.1rem;
		height: 1.85rem;
		padding: 0 0 3px;
		border-radius: 0.6rem;
		font-size: 1.1rem;
		font-weight: 700;
		line-height: 1;
	}

	.stepper input {
		padding: 0.15rem;
		border-color: transparent;
		border-radius: 0.55rem;
		background: none;
		box-shadow: none;
		font-size: 1.15rem;
		font-weight: 700;
		line-height: 1.2;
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
		gap: 0.5rem;
		width: 100%;
		height: 2.25rem;
		padding: 0 0.7rem 2px;
	}

	.switch {
		position: relative;
		flex: none;
		width: 2.5rem;
		height: 1.35rem;
		margin-left: auto;
		border: 2px solid var(--ink);
		border-radius: 999px;
		background: #b9c3d6;
		transition: background 120ms;
	}

	.switch::after {
		content: '';
		position: absolute;
		top: -2px;
		left: -2px;
		width: 1.35rem;
		height: 1.35rem;
		border: 2px solid var(--ink);
		border-radius: 50%;
		background: #fff;
		box-shadow: inset -1px -2px 0 #c3cfe2;
		transition: translate 120ms;
	}

	.powerups[aria-checked='true'] .switch {
		background: var(--green);
	}

	.powerups[aria-checked='true'] .switch::after {
		translate: 1.15rem;
	}

	.powerups b {
		width: 2rem;
		font-size: 0.95rem;
		text-align: right;
	}

	.go {
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		white-space: nowrap;
	}

	.go button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		height: 2.55rem;
		padding: 0 0.6rem 3px;
		white-space: nowrap;
	}

	.icon {
		display: block;
		flex: none;
		width: 1.1rem;
		height: 1.1rem;
		background: currentColor;
		-webkit-mask: var(--icon) center / contain no-repeat;
		mask: var(--icon) center / contain no-repeat;
	}

	.play {
		--icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M8 5.5v13l10-6.5z'/%3E%3C/svg%3E");
	}

	.leave {
		--icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M10 5H5v14h5 M14 8l4 4-4 4 M18 12H9'/%3E%3C/svg%3E");
	}

	.people {
		--icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='9' cy='8.5' r='3'/%3E%3Cpath d='M3.5 19c.4-3.1 2.5-5 5.5-5s5.1 1.9 5.5 5 M16 6.2a2.8 2.8 0 0 1 0 5.2 M17.5 14.4c1.7.6 2.8 2.2 3 4.6'/%3E%3C/svg%3E");
	}

	.gear {
		--icon: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='3.2'/%3E%3Cpath d='M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z'/%3E%3C/svg%3E");
	}

	.friends {
		--top: #3b7df0;
		--side: #1c50b4;
		color: #fff;
		font-size: 1.14rem;
		font-weight: 700;
	}

	.friends:hover {
		--top: #4b8bfa;
		--side: #215ac6;
	}

	.settings-button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.45rem;
		height: 2.25rem;
		padding: 0 1rem 2px;
		font-size: 0.94rem;
	}

	.roster {
		height: 100%;
		display: grid;
		grid-template: repeat(6, 1fr) / repeat(2, minmax(0, 1fr));
		grid-auto-flow: column;
		gap: 0 0.7rem;
		padding: 0.25rem 0.6rem;
		border-radius: 0.85rem;
		background: var(--paper-low);
	}

	.roster li {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		min-width: 0;
		min-height: 0;
		font-size: 0.92rem;
		line-height: 1;
	}

	.roster :global(svg),
	.roster i {
		flex: none;
		width: 1rem;
		height: 1.08rem;
	}

	/* An empty place on the grid. */
	.roster i::before {
		content: '';
		display: block;
		width: 0.76rem;
		height: 0.76rem;
		margin: 0.2rem 0.12rem;
		border: 2px solid #d6c294;
		border-radius: 50%;
	}

	.roster span {
		overflow: hidden;
		padding-block: 0.15em;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.roster .me span {
		color: #c01c29;
		font-weight: 700;
	}

	.roster b {
		color: #a86c00;
		opacity: 0;
		font-size: 0.85rem;
		transition: opacity 120ms;
	}

	.roster b.on {
		opacity: 1;
	}

	/* A tall window has room for bigger pictures. */
	@media (min-height: 46rem) {
		main {
			gap: 0.75rem;
			padding-block: 0.8rem 0.95rem;
		}

		.brand {
			padding: 0.65rem 0 1.6rem 0.9rem;
		}

		h1 {
			--edge: 8px;
			font-size: 3.5rem;
		}

		.plane {
			top: 0.7rem;
			width: 2.1rem;
		}

		.who {
			height: 8.4rem;
			gap: 0.6rem;
		}

		.tracks button {
			height: 4.5rem;
			padding-bottom: 0.4rem;
		}

		.name {
			font-size: 1.1rem;
		}

		.powerups {
			height: 2.4rem;
		}

		.go button {
			height: 3.1rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.check,
		.switch,
		.switch::after,
		.roster b {
			transition: none;
		}
	}

	/* Phones and tablets in landscape: two compact columns, with room for every control. */
	@media (hover: none) and (pointer: coarse) {
		main {
			inset: calc(0.4rem + env(safe-area-inset-top)) calc(0.45rem + env(safe-area-inset-right)) auto
				calc(0.45rem + env(safe-area-inset-left));
			width: min(
				38rem,
				calc(100vw - 0.9rem - env(safe-area-inset-left) - env(safe-area-inset-right))
			);
			max-height: calc(100vh - 1.05rem);
			max-height: calc(100dvh - 1.05rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
			grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
			grid-template-areas:
				'head head'
				'who race'
				'go race'
				'settings race';
			grid-template-rows: auto auto auto auto;
			align-items: start;
			column-gap: 0.7rem;
			row-gap: 0.35rem;
			padding: 0.4rem 0.4rem 0.45rem;
		}

		header {
			grid-area: head;
		}

		.brand {
			padding: 0.1rem 0 0.4rem 0.7rem;
		}

		h1 {
			--edge: 5.5px;
			font-size: 2.1rem;
		}

		.plane {
			top: 0.3rem;
			width: 1.25rem;
		}

		header :global(button) {
			top: 0.1rem;
			right: 0.25rem;
		}

		header p {
			margin-top: 0.2rem;
			font-size: 0.8rem;
			line-height: 1.15;
		}

		.who {
			position: relative;
			grid-area: who;
			height: 6.8rem;
			gap: 0.35rem;
		}

		.stack {
			grid-area: race;
			align-self: center;
		}

		.go {
			grid-area: go;
			gap: 0.4rem;
		}

		main > .settings-button {
			grid-area: settings;
		}

		section {
			gap: 0.45rem;
		}

		.tracks {
			gap: 0.45rem;
		}

		.tracks button {
			height: 2.85rem;
			padding: 0.2rem 0.4rem;
			border-radius: 0.75rem;
		}

		.name {
			--edge: 3.5px;
			font-size: 0.86rem;
		}

		.check {
			top: 0.15rem;
			right: 0.15rem;
			width: 1.1rem;
			height: 1.1rem;
			font-size: 0.6rem;
		}

		.steppers {
			gap: 0.45rem;
		}

		.stepper {
			padding: 0.15rem 0.3rem 0.35rem;
			border-radius: 0.75rem;
		}

		.stepper label {
			font-size: 0.74rem;
		}

		.stepper input {
			font-size: 1rem;
		}

		.powerups {
			height: 2.15rem;
			font-size: 0.88rem;
		}

		.go button {
			height: 2.5rem;
			padding-inline: 0.2rem;
			gap: 0.2rem;
			font-size: 0.88rem;
		}

		.go .primary,
		.go .friends {
			font-size: 0.94rem;
		}

		.go .icon {
			width: 0.92rem;
			height: 0.92rem;
		}

		.settings-button {
			height: 2.15rem;
			font-size: 0.84rem;
		}

		.roster {
			position: absolute;
			inset: 0;
		}

		.roster li {
			font-size: 0.8rem;
			gap: 0.3rem;
		}

		.picking {
			font-size: 0.85rem;
		}
	}
</style>
