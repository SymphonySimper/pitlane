<script lang="ts">
	// The home page is one page of a race comic: a big live-track panel, your driver or the lobby cast,
	// four track panels, the race setup strip and a GO! panel. Every control sits at a fixed place.
	import { onDestroy } from 'svelte';
	import { app } from '#lib/app.svelte.ts';
	import { touch } from '#lib/device.svelte.ts';
	import { saveSettings, settings } from '#lib/settings.svelte.ts';
	import { MAX_CARS, TEAMS, TRACK_NAMES, type TrackId } from '#lib/sim/config.ts';
	import Face from './Face.svelte';
	import Friends from './Friends.svelte';
	import Invite from './Invite.svelte';
	import Settings from './Settings.svelte';
	import {
		COMIC_ICONS,
		comicArt,
		layoutFor,
		type Box,
		type ComicLayout,
		type ComicMode
	} from './comicArt.ts';

	const uid = $props.id();

	let dialog = $state<'settings' | 'friends' | null>(null);
	/** The button that opened it, to give the focus back to. */
	let opener: HTMLElement | null = null;
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;

	const readSafe = () => {
		if (typeof document === 'undefined') return { top: 0, right: 0, bottom: 0, left: 0 };
		const probe = document.createElement('div');
		probe.style.cssText =
			'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
		document.body.append(probe);
		const style = getComputedStyle(probe);
		const num = (value: string) => Number.parseFloat(value) || 0;
		const insets = {
			top: num(style.paddingTop),
			right: num(style.paddingRight),
			bottom: num(style.paddingBottom),
			left: num(style.paddingLeft)
		};
		probe.remove();
		return insets;
	};

	const startVw = typeof window === 'undefined' ? 1 : window.innerWidth;
	const startVh = typeof window === 'undefined' ? 1 : window.innerHeight;
	const startSafe = readSafe();
	let vw = $state(startVw);
	let vh = $state(startVh);
	let safe = $state(startSafe);
	const phone = $derived(touch.matches);
	const L = $derived(layoutFor(phone));

	const fit = (l: ComicLayout, w: number, h: number, insets: typeof safe) => {
		const availW = Math.max(1, w - insets.left - insets.right);
		const availH = Math.max(1, h - insets.top - insets.bottom);
		const s = Math.min(availW / l.w, availH / l.h);
		return {
			s,
			x: insets.left + (availW - l.w * s) / 2,
			y: insets.top + (availH - l.h * s) / 2
		};
	};
	const stage = $derived(fit(L, vw, vh, safe));

	/** Cut the live canvas to the big panel's shape, so the real track shows through it. */
	function placeCanvas(l: ComicLayout, s: { x: number; y: number; s: number }) {
		if (typeof document === 'undefined') return;
		const root = document.documentElement.style;
		// The menu scene is the same camera crop as the mock-up: it is laid out over the stage, then
		// clipped by the canvas CSS to the splash panel's polygon.
		const scene = l.phone
			? { x: -28, y: -13, w: 509, h: 237.5 }
			: { x: -6, y: -8, w: 1120, h: 672 };
		root.setProperty('--comic-splash-x', `${s.x + scene.x * s.s}px`);
		root.setProperty('--comic-splash-y', `${s.y + scene.y * s.s}px`);
		root.setProperty('--comic-splash-w', `${scene.w * s.s}px`);
		root.setProperty('--comic-splash-h', `${scene.h * s.s}px`);
		const points = l.splash
			.map(([px, py]) => `${(s.x + px * s.s).toFixed(2)}px ${(s.y + py * s.s).toFixed(2)}px`)
			.join(', ');
		root.setProperty('--comic-clip', `polygon(${points})`);
		// The hero car may only cross the panel's bottom edge onto the track strip, never the controls.
		const allowed: [number, number][] = l.phone
			? [
					[-9, -9],
					[453, -9],
					[438, 183],
					[441, 298],
					[-9, 298]
				]
			: [
					[26, 26],
					[1056, 26],
					[1006, 534.2],
					[998, 684],
					[26, 684]
				];
		const heroPoints = allowed
			.map(([px, py]) => `${(s.x + px * s.s).toFixed(2)}px ${(s.y + py * s.s).toFixed(2)}px`)
			.join(', ');
		root.setProperty('--hero-clip', `polygon(${heroPoints})`);
	}

	// Set the canvas box before the first paint, then keep it in step with resizing.
	if (typeof window !== 'undefined') {
		const firstL = layoutFor(touch.matches);
		placeCanvas(firstL, fit(firstL, startVw, startVh, startSafe));
	}
	$effect(() => {
		placeCanvas(L, stage);
		app.engine?.resize();
	});

	function resized() {
		vw = window.innerWidth;
		vh = window.innerHeight;
		safe = readSafe();
	}

	onDestroy(() => clearTimeout(copyTimer));

	const mode = $derived.by((): ComicMode =>
		app.online ? (app.isLeader ? 'lobby' : 'wait') : 'solo'
	);
	const locked = $derived(app.online && !app.isLeader);

	const status = $derived.by(() => {
		if (app.connecting) return 'Connecting…';
		if (!app.online) return '';
		if (app.serverRacing) return "A race is on. You'll be on the grid for the next one.";
		if (app.isLeader) return 'You lead! Copy the link, then start when everyone is in.';
		return `Waiting for ${app.leaderName} to start the race.`;
	});

	const artwork = $derived(
		comicArt(
			{
				phone,
				mode,
				track: settings.track,
				team: settings.team,
				room: app.room || 'Open',
				leaderName: app.leaderName,
				bubble: Boolean(app.notice || status)
			},
			L
		)
	);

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

	function pickTeam(team: number) {
		settings.team = team;
		saveSettings();
		void app.backdrop();
	}

	function bump(key: 'laps' | 'bots', delta: number, lo: number, hi: number) {
		settings[key] = Math.min(Math.max(settings[key] + delta, lo), hi);
		saveSettings();
	}

	async function copyLink() {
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
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copied = false), 2000);
	}

	const at = (b: Box) => `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;`;
	const emptySeat =
		'<svg viewBox="-54 -66 108 120" aria-hidden="true"><path d="M-11-44C-12-62 10-66 13-44A46 46 0 1 1-11-44Z" fill="#ecd6a2"/><path d="M-38-6C-32-20 32-20 38-6 41 17 25 31 0 31S-41 17-38-6Z" fill="#fbefcf"/></svg>';
</script>

<svelte:window onresize={resized} />

<!-- Nothing here may move or resize when something changes: every part has a fixed place and size. -->
<main class="comic" class:pc={!phone} class:phone class:waiting={locked}>
	<div
		class="stage"
		style:width={`${L.w}px`}
		style:height={`${L.h}px`}
		style:transform={`translate(${stage.x}px, ${stage.y}px) scale(${stage.s})`}
	>
		<h1 class="sr-only">Pitlane</h1>
		<div class="art">{@html artwork}</div>

		<p class="says" class:notice={Boolean(app.notice)} role="status" style={at(L.controls.status)}>
			<span class="say">{app.notice || status}</span>
		</p>

		{#if !app.online}
			<input
				class="name"
				type="text"
				aria-label="Your name"
				placeholder="Your name"
				maxlength="16"
				autocomplete="nickname"
				bind:value={settings.name}
				onchange={saveSettings}
				style={at(L.controls.name)}
			/>
			<div class="teams" role="radiogroup" aria-label="Car colours" style={at(L.controls.teams)}>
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
		{:else}
			<button
				type="button"
				class="key gold copy"
				class:second={!phone}
				class:third={phone}
				aria-label="Copy the link to room {app.room || 'the open lobby'}"
				onclick={copyLink}
				style={at(L.controls.copy)}
			>
				{@html COMIC_ICONS.link}<span role="status">{copied ? 'Copied!' : 'Copy link'}</span>
			</button>
			<ul class="roster" aria-label="Drivers in the lobby" style={at(L.controls.roster)}>
				{#each { length: MAX_CARS }, k}
					{@const p = app.players[k]}
					<li class={p ? 'taken' : 'empty'} class:me={p?.id === app.me}>
						{#if p}
							<Face team={p.team} />
							<span>{p.name}{p.id === app.me && !phone ? ' (you)' : ''}</span>
							<b class:on={p.id === app.leader} title="Leads the lobby">{@html COMIC_ICONS.star}</b>
						{:else}
							{@html emptySeat}
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		{#each L.controls.tracks as t (t.name)}
			<button
				type="button"
				role="radio"
				class="track"
				class:locked
				aria-checked={settings.track === t.name}
				aria-label={TRACK_NAMES[t.name]}
				disabled={locked}
				title={locked ? `${app.leaderName} picks the track` : TRACK_NAMES[t.name]}
				onclick={() => pickTrack(t.name)}
				style="{at(t)}clip-path:{t.clip};"
			></button>
		{/each}

		{#snippet numberStep(
			label: string,
			key: 'laps' | 'bots',
			icon: string,
			box: Box,
			lo: number,
			hi: number
		)}
			<div class="step" role="group" aria-label="{label} setting" style={at(box)}>
				<b>{@html icon}{label}</b>
				<button
					type="button"
					class="key"
					aria-label="Fewer {key}"
					disabled={locked || settings[key] <= lo}
					onclick={() => bump(key, -1, lo, hi)}
				>
					−
				</button>
				<input
					id="{uid}-{key}"
					class="num"
					type="number"
					min={lo}
					max={hi}
					aria-label={label}
					disabled={locked}
					bind:value={
						() => settings[key],
						(v) => (settings[key] = Math.min(Math.max(Math.round(Number(v) || lo), lo), hi))
					}
					onchange={saveSettings}
				/>
				<button
					type="button"
					class="key"
					aria-label="More {key}"
					disabled={locked || settings[key] >= hi}
					onclick={() => bump(key, 1, lo, hi)}
				>
					+
				</button>
			</div>
		{/snippet}

		{@render numberStep('Laps', 'laps', COMIC_ICONS.laps, L.controls.steps[0], 1, 50)}
		{@render numberStep('Bots', 'bots', COMIC_ICONS.bots, L.controls.steps[1], 0, MAX_CARS - 1)}

		<button
			type="button"
			class="step power"
			role="switch"
			aria-checked={settings.items}
			aria-label="Powerups {settings.items ? 'on' : 'off'}"
			disabled={locked}
			onclick={() => {
				settings.items = !settings.items;
				saveSettings();
			}}
			style={at(L.controls.steps[2])}
		>
			<b>{@html COMIC_ICONS.gift}Powerups</b>
			<span class="switch" aria-hidden="true"></span>
			<i class="state" aria-hidden="true">
				<span class:shown={settings.items}>On</span>
				<span class:shown={!settings.items}>Off</span>
			</i>
		</button>

		<button
			type="button"
			class="key red primary"
			aria-label={app.online ? 'Start race' : 'Race the bots'}
			disabled={locked || (app.online && app.serverRacing)}
			onclick={() => (app.online ? app.startOnline() : app.solo())}
			style={at(L.controls.primary)}
		>
			{@html COMIC_ICONS.play}<span class="btn-label" aria-hidden="true">
				<span class="ghost">Race the bots</span>
				<span class="here">{app.online ? 'Start race' : 'Race the bots'}</span>
			</span>
		</button>

		{#if app.online}
			<button
				type="button"
				class="key second leave"
				onclick={() => app.leave()}
				style={at(L.controls.secondary)}
			>
				{@html COMIC_ICONS.leave}Leave lobby
			</button>
		{:else}
			<button
				type="button"
				class="key blue second friends"
				disabled={app.connecting}
				onclick={() => open('friends')}
				style={at(L.controls.secondary)}
			>
				{@html COMIC_ICONS.people}Race friends
			</button>
		{/if}

		<button
			type="button"
			class="key third two"
			onclick={() => open('settings')}
			style={at(L.controls.settings)}
		>
			{@html COMIC_ICONS.gear}<span>
				{#if phone}Settings<br />and controls{:else}Settings and controls{/if}
			</span>
		</button>
	</div>
</main>

{#if dialog === 'settings'}
	<Settings {close} />
{:else if dialog === 'friends'}
	<Friends {close} />
{:else if app.invite}
	<Invite />
{/if}

<style>
	.comic {
		--ink: #1a2138;
		--red: #e63036;
		--gold: #ffd23f;
		--blue: #2b6be4;
		--green: #2f9a62;
		--focus: #2b6be4;
		position: fixed;
		inset: 0;
		overflow: hidden;
		font-family: 'Fredoka Variable', system-ui, sans-serif;
		font-weight: 600;
		line-height: 1.35;
		color: var(--ink);
	}

	.stage {
		position: absolute;
		top: 0;
		left: 0;
		transform-origin: 0 0;
	}

	.stage > * {
		position: absolute;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		border: 0;
	}

	.art {
		inset: 0;
		pointer-events: none;
	}

	.art :global(svg) {
		display: block;
		width: 100%;
		height: 100%;
	}

	button,
	input {
		font: inherit;
		color: inherit;
	}

	/* Inked keys: hand-cut corners, a flat shade along the bottom and a solid shadow. */
	.key {
		--top: #fffdf6;
		--side: #e3d3a8;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5em;
		padding: 0 0.6em 0.22em;
		border: var(--line) solid var(--ink);
		border-radius: var(--cut);
		background: var(--top);
		box-shadow:
			inset 0 calc(var(--line) * -1.5) 0 var(--side),
			var(--line) calc(var(--line) * 1.35) 0 var(--ink);
		font-weight: 600;
		line-height: 1.1;
		white-space: nowrap;
		cursor: pointer;
		transition:
			transform 90ms,
			box-shadow 90ms,
			background 120ms;
	}

	.key :global(svg) {
		flex: none;
		width: 1.25em;
		height: 1.25em;
	}

	.key:hover:not(:disabled) {
		--top: #ffefb0;
		--side: #e8c860;
	}

	.key:active:not(:disabled) {
		transform: translate(2px, 3px);
		box-shadow:
			inset 0 calc(var(--line) * -0.6) 0 var(--side),
			1px 1px 0 var(--ink);
	}

	.key.red {
		--top: #e8343a;
		--side: #ae1829;
		color: #fff;
		font-weight: 700;
	}

	.key.red:hover:not(:disabled) {
		--top: #f5484d;
		--side: #bf1b2f;
	}

	.key.blue {
		--top: #2f72ec;
		--side: #1a4bab;
		color: #fff;
		font-weight: 700;
	}

	.key.blue:hover:not(:disabled) {
		--top: #4585f8;
		--side: #205ac6;
	}

	.key.gold {
		--top: var(--gold);
		--side: #dba51f;
	}

	.key.gold:hover:not(:disabled) {
		--top: #ffe071;
		--side: #e0ae2a;
	}

	.key.two {
		text-align: left;
		white-space: normal;
	}

	/* Same box, so nothing around it moves: only the ink dries up. */
	.key:disabled {
		--top: #d9d5cc;
		--side: #bab6ae;
		color: #5c6178;
		cursor: default;
	}

	:focus-visible {
		outline: 4px solid var(--blue);
		outline-offset: 3px;
	}

	/* --- Speech bubble ------------------------------------------------------------- */

	.says {
		display: block;
		line-height: 1.16;
		overflow: hidden;
	}

	.say {
		display: block;
		height: 100%;
		text-align: center;
		text-wrap: balance;
	}

	.says.notice {
		color: #b01f2c;
		line-height: 1.08;
	}

	.pc .says.notice .say {
		padding-top: 1px;
	}

	.btn-label {
		display: grid;
		grid-template-columns: 1fr;
		align-items: center;
		width: 6.3em;
	}

	.btn-label > * {
		grid-area: 1 / 1;
		width: 100%;
		text-align: center;
	}

	.btn-label .ghost {
		visibility: hidden;
	}

	/* --- Driver fields ------------------------------------------------------------- */

	.name {
		min-width: 0;
		padding: 0 0.6em;
		border: var(--line) solid var(--ink);
		border-radius: 0.45em 0.6em 0.4em 0.65em / 0.6em 0.4em 0.65em 0.45em;
		background: #fffdf6;
		box-shadow: inset 0 4px 0 rgb(26 33 56 / 0.1);
		font-weight: 700;
	}

	.name::placeholder {
		color: #69718c;
		opacity: 1;
	}

	.teams {
		display: grid;
		grid-template: repeat(2, minmax(0, 1fr)) / repeat(5, minmax(0, 1fr));
	}

	.teams button {
		--top: #f6e5bb;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: 14px 11px 15px 10px;
		background: #f6e5bb;
		box-shadow: inset 0 0 0 2px #dcc48a;
		font-weight: 600;
		cursor: pointer;
		transition: background 120ms;
	}

	.teams button:hover:not(:disabled) {
		--top: #ffeaa5;
		background: #ffeaa5;
	}

	.teams button:active:not(:disabled) {
		transform: none;
		box-shadow: inset 0 0 0 2px #dcc48a;
	}

	.teams button[aria-checked='true'] {
		background: var(--gold);
		box-shadow: inset 0 0 0 var(--line) var(--ink);
	}

	.teams :global(svg) {
		width: auto;
		height: var(--face);
	}

	/* --- Lobby roster -------------------------------------------------------------- */

	.roster {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.roster li {
		display: flex;
		align-items: center;
		min-width: 0;
		gap: 0.45em;
		padding: 0 0.5em 0 0.35em;
		border-radius: 11px 9px 12px 8px;
		background: #fffdf6;
		box-shadow: inset 0 0 0 2px var(--ink);
		line-height: 1;
	}

	.roster li.empty {
		background: none;
		box-shadow: inset 0 0 0 2px #d9c18a;
	}

	.roster li.me {
		background: var(--gold);
		font-weight: 700;
	}

	.roster :global(svg) {
		flex: none;
		width: auto;
		height: var(--head);
	}

	.roster span {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		padding-block: 0.2em;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.roster b {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.4em;
		height: 1.4em;
		opacity: 0;
	}

	.roster b.on {
		opacity: 1;
	}

	.roster b :global(svg) {
		width: 1.25em;
		height: 1.25em;
	}

	.copy {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5em;
		padding: 0 0.5em 0.22em;
	}

	.copy span {
		display: block;
		flex: none;
		width: 5em;
		text-align: center;
	}

	/* --- Track panels -------------------------------------------------------------- */

	.track {
		border: 0;
		padding: 0;
		border-radius: 0;
		background: transparent;
		box-shadow: none;
		font-weight: inherit;
		cursor: pointer;
		transition: background 120ms;
	}

	.track:hover:not(:disabled) {
		--top: transparent;
		--side: transparent;
		background: rgb(255 255 255 / 0.16);
	}

	.track:active:not(:disabled) {
		transform: none;
		box-shadow: none;
	}

	.track[role='radio'][aria-checked='true'] {
		box-shadow: none;
	}

	.track:focus-visible {
		background: rgb(43 107 228 / 0.34);
	}

	.track:disabled {
		cursor: default;
	}

	.track:disabled:hover {
		background: transparent;
	}

	/* --- Setup strip --------------------------------------------------------------- */

	.step {
		display: grid;
		align-items: center;
		padding: 0;
		border: 0;
		background: none;
		box-shadow: none;
		border-radius: 0;
		font-weight: inherit;
		text-align: left;
		cursor: default;
	}

	.step:active:not(:disabled) {
		transform: none;
		box-shadow: none;
	}

	.step > b {
		display: flex;
		align-items: center;
		gap: 0.4em;
		line-height: 1;
		font-weight: 600;
		white-space: nowrap;
	}

	.step > b :global(svg) {
		width: 1.5em;
		height: 1.5em;
	}

	.step .num {
		width: 100%;
		min-width: 0;
		padding: 0;
		border: 0;
		border-radius: 0;
		background: none;
		box-shadow: none;
		font-weight: 700;
		line-height: 1;
		text-align: center;
		appearance: textfield;
	}

	.step .num::-webkit-inner-spin-button,
	.step .num::-webkit-outer-spin-button {
		appearance: none;
	}

	.step > button.key {
		border-radius: 14px 11px 15px 10px;
		padding: 0 0 0.1em;
	}

	.step.power {
		border: 0;
		padding: 0;
		background: none;
		text-align: left;
		cursor: pointer;
	}

	.step.power:disabled,
	.step.power:disabled:hover {
		--top: transparent;
		--side: transparent;
		background: none;
		cursor: default;
	}

	.comic button:disabled {
		opacity: 1;
		filter: none;
	}

	.step .num:disabled {
		color: var(--ink);
		opacity: 1;
		-webkit-text-fill-color: var(--ink);
	}

	.switch {
		position: relative;
		display: block;
		border: var(--line) solid var(--ink);
		border-radius: 99px;
		background: #b9bccb;
		transition: background 120ms;
	}

	.switch::after {
		content: '';
		position: absolute;
		top: calc(var(--line) * -1);
		left: calc(var(--line) * -1);
		height: calc(100% + var(--line) * 2);
		aspect-ratio: 1;
		border: var(--line) solid var(--ink);
		border-radius: 50%;
		background: #fffdf6;
		transition: translate 120ms;
	}

	[aria-checked='true'] > .switch {
		background: var(--green);
	}

	[aria-checked='true'] > .switch::after {
		translate: var(--throw);
	}

	.power i {
		font-style: normal;
		font-weight: 700;
	}

	.power .state {
		display: inline-grid;
		justify-items: end;
		min-width: 0;
		overflow: hidden;
	}

	.power .state > span {
		grid-area: 1 / 1;
		visibility: hidden;
	}

	.power .state > span.shown {
		visibility: visible;
	}

	/* --- Desktop ------------------------------------------------------------------- */

	.comic.pc {
		--line: 4px;
		--throw: 32px;
		--face: 68px;
		--cut: 22px 15px 24px 13px / 15px 22px 13px 24px;
		--head: 38px;
		font-size: 20px;
	}

	.pc .says {
		padding-top: 8px;
		font-size: 24px;
	}

	.pc .says.notice {
		font-size: 20px;
	}

	.pc .name {
		font-size: 30px;
	}

	.pc .teams {
		gap: 9px;
	}

	.pc .roster {
		grid-template: repeat(6, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr));
		grid-auto-flow: column;
		gap: 6px 10px;
		font-size: 20px;
	}

	.pc .step {
		grid-template-columns: 114px 50px 48px 50px;
	}

	.pc .step > button.key {
		height: 52px;
		font-size: 30px;
	}

	.pc .step .num {
		font-size: 34px;
	}

	.pc .step > b {
		font-size: 22px;
	}

	.pc .step.power {
		grid-template-columns: 148px 70px 46px;
	}

	.pc .switch {
		width: 70px;
		height: 38px;
	}

	.pc .power i {
		font-size: 22px;
		text-align: right;
	}

	.pc .primary {
		font-size: 42px;
	}

	.pc .second {
		font-size: 25px;
	}

	.pc .third {
		font-size: 19px;
	}

	/* --- Phone in landscape -------------------------------------------------------- */

	.comic.phone {
		--line: 2.5px;
		--throw: 20px;
		--face: 42px;
		--cut: 13px 9px 14px 8px / 9px 13px 8px 14px;
		--head: 20px;
		font-size: 14px;
	}

	.phone .says {
		padding-top: 1px;
		font-size: 13.5px;
	}

	.phone .says.notice {
		font-size: 11.5px;
	}

	.phone .name {
		font-size: 18px;
	}

	.phone .teams {
		gap: 5px;
	}

	.phone .teams button {
		border-radius: 10px 8px 11px 7px;
		box-shadow: inset 0 0 0 1.5px #dcc48a;
	}

	.phone .teams button[aria-checked='true'] {
		box-shadow: inset 0 0 0 2.5px var(--ink);
	}

	.phone .roster {
		grid-template: repeat(4, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr));
		gap: 4px 5px;
		font-size: 12.5px;
	}

	.phone .roster li {
		border-radius: 8px 6px 8px 6px;
		box-shadow: inset 0 0 0 1.5px var(--ink);
		gap: 4px;
		padding-inline: 4px;
	}

	.phone .roster li.empty {
		box-shadow: inset 0 0 0 1.5px #d9c18a;
	}

	.phone .step {
		grid-template: 18px 44px / 44px 1fr 44px;
	}

	.phone .step > b {
		grid-column: 1 / -1;
		justify-content: center;
		font-size: 14px;
		line-height: 1;
	}

	.phone .step > button.key {
		height: 42px;
		font-size: 22px;
	}

	.phone .step .num {
		font-size: 22px;
	}

	.phone .step.power {
		grid-template-columns: 56px 1fr;
		column-gap: 6px;
		padding-inline: 10px;
	}

	.phone .switch {
		width: 50px;
		height: 30px;
	}

	.phone .power i {
		font-size: 17px;
	}

	.phone .primary {
		font-size: 26px;
	}

	.phone .second {
		font-size: 17px;
	}

	.phone .third {
		font-size: 14px;
	}

	@media (prefers-reduced-motion: reduce) {
		*,
		*::before,
		*::after {
			transition: none !important;
		}
	}
</style>
