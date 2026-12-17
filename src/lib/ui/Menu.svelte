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

	const TRACK_HINTS: Record<TrackId, string> = {
		meadow: 'Rolling hills',
		desert: 'Red canyon',
		snow: 'Pine forest',
		tropic: 'Palm island'
	};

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
		<div class="brand">
			<span class="flag" aria-hidden="true"></span>
			<h1>Pitlane</h1>
		</div>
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
							<b class:on={p.id === app.leader} aria-hidden="true" title="Leads the lobby">★</b>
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
						<span class="scene" aria-hidden="true"></span>
						<span class="name">{TRACK_NAMES[id]}</span>
						<span class="tag" aria-hidden="true">{TRACK_HINTS[id]}</span>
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
		width: min(25rem, calc(100vw - 2rem));
		height: fit-content;
		max-height: calc(100vh - 2rem);
		max-height: calc(100dvh - 2rem);
		overflow-y: auto;
		/* Space for the scrollbar is always there, so it can't push anything when it appears. */
		scrollbar-gutter: stable both-edges;
		scrollbar-width: thin;
		display: grid;
		gap: 0.55rem;
		padding: 0.85rem 0.95rem 0.9rem;
		border-radius: 1.5rem;
		border: 1px solid var(--panel-edge);
		background: linear-gradient(180deg, rgb(31 39 63 / 0.92), rgb(13 18 31 / 0.92)), var(--panel);
		box-shadow: var(--panel-shadow);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}

	.flag {
		flex: none;
		width: 2.35rem;
		height: 2.35rem;
		border-radius: 0.72rem;
		border: 1px solid rgb(255 255 255 / 0.35);
		background: repeating-conic-gradient(#f8fafc 0 25%, #1a2133 0 50%) 0 0 / 0.78rem 0.78rem;
		box-shadow:
			0 3px 10px rgb(0 0 0 / 0.28),
			inset 0 0 0 2px rgb(255 216 77 / 0.8);
	}

	h1 {
		font-size: 2.75rem;
		font-weight: 700;
		line-height: 0.95;
		letter-spacing: -0.015em;
		text-shadow: 0 2px 0 rgb(0 0 0 / 0.25);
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
		margin-top: 0.25rem;
		overflow: hidden;
		color: var(--soft);
		font-size: 0.88rem;
		line-height: 1.25;
	}

	header .notice {
		color: #ffcf8a;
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
		min-height: 3rem;
		padding: 0.38rem 0.65rem;
		overflow: hidden;
		border: 1px solid rgb(255 255 255 / 0.3);
		border-radius: 0.9rem;
		background: none;
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.45),
			0 3px 10px rgb(0 0 0 / 0.18);
		font-weight: 700;
		line-height: 1.12;
		color: #101624;
		text-align: left;
		isolation: isolate;
	}

	.tracks button:hover {
		background: none;
	}

	.tracks button:hover .scene {
		filter: brightness(1.06) saturate(1.04);
	}

	.tracks button[aria-checked='true'] {
		box-shadow:
			0 0 0 2px #121724,
			0 0 0 5px #fff,
			0 8px 18px rgb(0 0 0 / 0.26);
	}

	.scene {
		position: absolute;
		inset: 0;
		z-index: 0;
		pointer-events: none;
		transition: filter 140ms;
	}

	.scene::before {
		content: '';
		position: absolute;
		top: 16%;
		right: 14%;
		width: 18%;
		aspect-ratio: 1;
		border-radius: 50%;
		background: rgb(255 250 214 / 0.85);
	}

	.scene::after {
		content: '';
		position: absolute;
		inset: auto 0 0 0;
		height: 46%;
		background: linear-gradient(transparent, rgb(0 0 0 / 0.14));
	}

	.meadow .scene {
		background:
			radial-gradient(ellipse 95% 52% at 22% 55%, #7dc460 0 60%, transparent 61%),
			radial-gradient(ellipse 85% 48% at 82% 57%, #67ac4c 0 60%, transparent 61%),
			linear-gradient(#9bd4f4 0 45%, #c5e8f7 45% 52%, #6db14f 52% 100%);
	}

	.desert .scene {
		background:
			radial-gradient(ellipse 85% 46% at 76% 56%, #d68245 0 60%, transparent 61%),
			radial-gradient(ellipse 78% 42% at 18% 58%, #e6a15c 0 60%, transparent 61%),
			linear-gradient(#f6dcb4 0 46%, #f1c68e 46% 54%, #d9884e 54% 100%);
	}

	.snow .scene {
		background:
			radial-gradient(ellipse 85% 48% at 28% 56%, #ffffff 0 60%, transparent 61%),
			radial-gradient(ellipse 80% 44% at 80% 58%, #dbe9fa 0 60%, transparent 61%),
			linear-gradient(#a9c8ea 0 46%, #cfe2f8 46% 54%, #f4f8ff 54% 100%);
	}

	.tropic .scene {
		background:
			radial-gradient(ellipse 80% 42% at 78% 60%, #f7e7b8 0 60%, transparent 61%),
			linear-gradient(#8fe0ef 0 38%, #38b7c9 38% 58%, #2fa9bd 58% 64%, #f2dfae 64% 100%);
	}

	.name,
	.tag {
		position: relative;
		z-index: 1;
	}

	.name {
		font-size: 0.92rem;
	}

	.tag {
		font-size: 0.62rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		line-height: 1.2;
		text-transform: uppercase;
		opacity: 0.72;
	}

	.check {
		position: absolute;
		top: 0.35rem;
		right: 0.35rem;
		z-index: 2;
		display: grid;
		place-items: center;
		width: 1.1rem;
		height: 1.1rem;
		border-radius: 50%;
		background: #121724;
		color: var(--gold);
		font-size: 0.68rem;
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
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.16rem;
		padding: 0.22rem 0.3rem 0.28rem;
		border: 1px solid rgb(255 255 255 / 0.07);
		border-radius: 0.85rem;
		background: rgb(0 0 0 / 0.14);
	}

	.stepper label {
		grid-column: 1 / -1;
		padding-left: 0.25rem;
		color: var(--muted);
		font-size: 0.66rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		line-height: 1.1;
		text-transform: uppercase;
	}

	.stepper button {
		width: 2rem;
		padding: 0.28rem 0;
		border-radius: 0.6rem;
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.1;
	}

	.stepper input {
		padding: 0.28rem 0.15rem;
		border-radius: 0.55rem;
		background: transparent;
		box-shadow: none;
		font-size: 0.98rem;
		font-weight: 600;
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
		padding: 0 0.7rem;
		font-weight: 600;
	}

	.switch {
		position: relative;
		flex: none;
		width: 2.35rem;
		height: 1.25rem;
		margin-left: auto;
		border-radius: 999px;
		background:
			radial-gradient(circle at 22% 50%, #fff 0 0.36rem, transparent 0.38rem),
			rgb(255 255 255 / 0.13);
		box-shadow: inset 0 1px 2px rgb(0 0 0 / 0.32);
	}

	.powerups[aria-checked='true'] .switch {
		background:
			radial-gradient(circle at 78% 50%, #fff 0 0.36rem, transparent 0.38rem),
			linear-gradient(90deg, #e2a91e, var(--gold));
	}

	.powerups b {
		width: 2rem;
		color: var(--soft);
		font-size: 0.9rem;
		text-align: right;
	}

	.powerups[aria-checked='true'] b {
		color: var(--gold);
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
		min-height: 2.55rem;
		padding: 0.5rem 1rem;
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
		border-color: rgb(255 255 255 / 0.24);
		background: linear-gradient(180deg, #4b8ffb, #2869e0);
		box-shadow:
			inset 0 1px 0 rgb(255 255 255 / 0.34),
			0 3px 0 #194aa6,
			0 8px 18px rgb(47 124 246 / 0.22);
		font-size: 1.14rem;
		font-weight: 600;
	}

	.friends:hover {
		filter: brightness(1.08);
	}

	.settings-button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.45rem;
		min-height: 2.25rem;
		padding: 0.45rem 1rem;
		color: var(--soft);
		font-size: 0.94rem;
	}

	.settings-button .icon {
		width: 1rem;
		height: 1rem;
		opacity: 0.82;
	}

	.settings-button:hover {
		color: var(--ink);
	}

	.roster {
		height: 100%;
		display: grid;
		grid-template: repeat(6, 1fr) / repeat(2, minmax(0, 1fr));
		grid-auto-flow: column;
		gap: 0 0.7rem;
	}

	.roster li {
		display: flex;
		gap: 0.45rem;
		align-items: center;
		min-width: 0;
		font-size: 0.92rem;
		line-height: 1;
	}

	.roster li::before {
		content: '';
		flex: none;
		width: 0.72rem;
		height: 0.72rem;
		border-radius: 50%;
		background: var(--main, rgb(255 255 255 / 0.1));
		box-shadow: 0 0 0 1px rgb(255 255 255 / 0.18);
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

	.roster b {
		opacity: 0;
		font-size: 0.78rem;
		transition: opacity 120ms;
	}

	.roster b.on {
		opacity: 1;
	}

	@media (prefers-reduced-motion: reduce) {
		.scene,
		.check,
		.switch,
		.roster b {
			transition: none;
		}
	}

	/* Phones and tablets in landscape: two compact columns, with room for every control. */
	@media (hover: none) and (pointer: coarse) {
		main {
			inset: calc(0.45rem + env(safe-area-inset-top)) calc(0.45rem + env(safe-area-inset-right))
				auto calc(0.45rem + env(safe-area-inset-left));
			width: min(
				38rem,
				calc(100vw - 0.9rem - env(safe-area-inset-left) - env(safe-area-inset-right))
			);
			max-height: calc(100vh - 0.9rem);
			max-height: calc(100dvh - 0.9rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
			grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
			grid-template-areas:
				'head head'
				'who race'
				'go race'
				'settings race';
			grid-template-rows: auto auto auto auto;
			align-items: start;
			column-gap: 0.7rem;
			row-gap: 0.45rem;
			padding: 0.68rem 0.75rem 0.72rem;
			border-radius: 1.2rem;
		}

		header {
			grid-area: head;
		}

		.brand {
			gap: 0.5rem;
		}

		.flag {
			width: 2rem;
			height: 2rem;
			border-radius: 0.6rem;
			background-size: 0.66rem 0.66rem;
		}

		h1 {
			font-size: 2.15rem;
		}

		header p {
			max-width: calc(100% - 7rem);
			margin-top: 0.12rem;
			font-size: 0.8rem;
			line-height: 1.25;
		}

		.who {
			position: relative;
			grid-area: who;
			height: 6.9rem;
			align-content: center;
			gap: 0.32rem;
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
			gap: 0.42rem;
		}

		.tracks button {
			min-height: 2.95rem;
			padding: 0.34rem 0.48rem;
			border-radius: 0.75rem;
		}

		.name {
			font-size: 0.82rem;
		}

		.tag {
			display: none;
		}

		.check {
			top: 0.25rem;
			right: 0.25rem;
			width: 0.95rem;
			height: 0.95rem;
			font-size: 0.58rem;
		}

		.steppers {
			gap: 0.42rem;
		}

		.stepper {
			padding: 0.2rem 0.24rem 0.26rem;
			border-radius: 0.72rem;
		}

		.stepper label {
			font-size: 0.66rem;
			line-height: 1.1;
		}

		.stepper button {
			width: 1.85rem;
			padding: 0.22rem 0;
			font-size: 0.98rem;
		}

		.stepper input {
			padding: 0.22rem 0.1rem;
			font-size: 0.95rem;
		}

		.powerups {
			height: 2.1rem;
			font-size: 0.88rem;
		}

		.switch {
			width: 2.1rem;
			height: 1.12rem;
			background:
				radial-gradient(circle at 22% 50%, #fff 0 0.32rem, transparent 0.34rem),
				rgb(255 255 255 / 0.13);
		}

		.powerups[aria-checked='true'] .switch {
			background:
				radial-gradient(circle at 78% 50%, #fff 0 0.32rem, transparent 0.34rem),
				linear-gradient(90deg, #e2a91e, var(--gold));
		}

		.go button {
			min-height: 2.45rem;
			padding: 0.36rem 0.3rem;
			gap: 0.25rem;
			font-size: 0.88rem;
		}

		.go .primary {
			font-size: 0.95rem;
		}

		.go .friends {
			font-size: 0.92rem;
		}

		.go .icon {
			width: 0.92rem;
			height: 0.92rem;
		}

		.settings-button {
			min-height: 2.15rem;
			padding: 0.3rem 0.5rem;
			font-size: 0.82rem;
		}

		.settings-button .icon {
			width: 0.88rem;
			height: 0.88rem;
		}

		.roster {
			position: absolute;
			inset: 0;
		}

		.roster li {
			font-size: 0.76rem;
			gap: 0.3rem;
		}

		.roster li::before {
			width: 0.56rem;
			height: 0.56rem;
		}

		.roster b {
			font-size: 0.66rem;
		}

		.picking {
			font-size: 0.85rem;
		}
	}
</style>
