// Ties the engine, the game server connection and the UI together. Components read `app` and call its
// methods; the engine reports back through hooks. The engine (and three.js) loads after the menu shows.

import { replaceState } from '$app/navigation';
import type { Engine } from '#lib/game/engine.ts';
import { Net, socketUrl } from '#lib/game/net.ts';
import type { Action, TouchPedal } from '#lib/game/input.ts';
import { SERVER_PEER, isTrackId } from '#lib/sim/config.ts';
import {
	NEW_ROOM,
	OPEN_ROOM,
	cleanName,
	cleanRoom,
	type Player,
	type ServerMessage
} from '#lib/sim/protocol.ts';
import { Phase, type Race, type RaceEvents, type ResultRow } from '#lib/sim/race.ts';
import { soloConfig, type RaceConfig } from '#lib/sim/setup.ts';
import { emptyHud, readHud, towerRows, type TowerRow } from './hud.ts';
import { options, saveSettings, settings } from './settings.svelte.ts';

const canFullscreen = (): boolean =>
	typeof document !== 'undefined' &&
	Boolean(document.fullscreenEnabled) &&
	typeof document.documentElement.requestFullscreen === 'function';

class App {
	screen = $state<'menu' | 'race'>('menu');
	/** What is loading, if anything: shown over the canvas. */
	loading = $state('');
	notice = $state('');
	connecting = $state(false);
	paused = $state(false);
	/** Touch screens start with the short timing list so the tower leaves room for driving. */
	timing = $state(
		typeof matchMedia === 'undefined' || !matchMedia('(hover: none) and (pointer: coarse)').matches
	);
	readonly canFullscreen = canFullscreen();
	message = $state({ text: '', id: 0 });
	hud = $state(emptyHud());
	/** Goes up with every race. The HUD stays up from one race to the next, so key what belongs to one on it. */
	raceId = $state(0);
	tower = $state.raw<TowerRow[]>([]);
	results = $state.raw<ResultRow[] | null>(null);

	/** The code of the room we are in, or were in last. Empty for the open lobby. */
	room = $state(OPEN_ROOM);
	/** A room we have a link to, but not a name to go in with yet. */
	invite = $state('');
	/** Everyone in the room. Empty when not connected. */
	players = $state.raw<Player[]>([]);
	leader = $state(0);
	me = $state(0);
	/** The server has a race on. */
	serverRacing = $state(false);

	readonly online = $derived(this.players.length > 0);
	readonly isLeader = $derived(this.online && this.leader === this.me);
	readonly leaderName = $derived(
		this.players.find((p) => p.id === this.leader)?.name ?? 'the leader'
	);

	engine: Engine | null = null;
	private heroCanvas: HTMLCanvasElement | null = null;
	private net: Net | null = null;
	private messageTimer: ReturnType<typeof setTimeout> | undefined;
	private towerTimer = 0;
	private autostart = Number(options.autostart) || 0;
	/** Server messages that came in while the race was still loading. */
	private leftWhileLoading: number[] = [];
	private overWhileLoading: ResultRow[] | null = null;

	get race(): Race | null {
		return this.engine?.race ?? null;
	}

	// --- Start-up ---------------------------------------------------------------

	/** The transparent canvas above the menu page, where the player's car breaks out of its panel. */
	attachHero(canvas: HTMLCanvasElement): void {
		this.heroCanvas = canvas;
	}

	async boot(canvas: HTMLCanvasElement): Promise<void> {
		this.loading = 'Loading';
		try {
			const { Engine } = await import('#lib/game/engine.ts');
			this.engine = new Engine(
				canvas,
				{
					action: (a) => this.action(a),
					hud: () => this.updateHud(),
					states: (data) => this.net?.sendStates(data)
				},
				settings.quality,
				this.heroCanvas
			);
		} catch (e) {
			console.error(e);
			this.loading = '';
			this.notice =
				'This game needs WebGL 2. Try another browser, or turn on hardware acceleration.';
			return;
		}
		this.engine.audio.setVolume(settings.volume, settings.muted);
		if ('solo' in options) this.solo();
		else if ('spectate' in options) this.spectate();
		else {
			await this.backdrop();
			this.followLink();
		}
	}

	/** `?join` goes to the open lobby, and `?room=KART` is what the link to a room looks like. */
	private followLink(): void {
		if ('join' in options) {
			if (options.join) settings.server = options.join;
			this.join(OPEN_ROOM);
		} else if ('room' in options) {
			// The room is on the server the link names, not on one this player used before.
			settings.server = options.server ?? '';
			const room = cleanRoom(options.room);
			if (room === null) this.notice = 'That link is broken: a room code is four letters.';
			else if (settings.name || room === NEW_ROOM || room === OPEN_ROOM) this.join(room);
			else this.invite = room;
		}
	}

	/** The first click or key press lets the browser play sound. */
	gesture(): void {
		this.engine?.audio.unlock();
	}

	/** Show the menu's track. Also called when the player picks another. */
	async backdrop(): Promise<void> {
		this.screen = 'menu';
		this.results = null;
		this.paused = false;
		try {
			await this.engine?.showMenu(settings.track, settings.team);
		} catch (e) {
			this.fail(e);
		}
		if (this.screen === 'menu') this.loading = '';
	}

	private fail(e: unknown): void {
		console.error(e);
		this.notice = 'Could not load the track. Check your connection and try again.';
		this.loading = '';
	}

	private action(a: Action): void {
		if (a === 'pause') this.setPaused(!this.paused);
		else if (a === 'timing') this.timing = !this.timing;
		else if (a === 'item') this.useItem();
		else if (a === 'mute') this.setVolume(settings.volume, !settings.muted);
		else if (a === 'fullscreen') this.toggleFullscreen();
	}

	/** Hold or release a touch pedal. */
	pressTouch(pedal: TouchPedal, on: boolean): void {
		this.engine?.pressTouch(pedal, on);
	}

	/** Steer with the touch stick, from -1 (right) to 1 (left). */
	steerTouch(steer: number): void {
		this.engine?.steerTouch(steer);
	}

	clearTouch(): void {
		this.engine?.clearTouch();
	}

	private async lockLandscape(): Promise<void> {
		try {
			const orientation = screen.orientation as ScreenOrientation & {
				lock?: (kind: OrientationLockType) => Promise<void>;
			};
			await orientation?.lock?.('landscape');
		} catch {
			// Desktop browsers and iOS don't allow locking: the rotate prompt handles those.
		}
	}

	/** Go full screen (and on a phone, ask for landscape) from a tap or the F key. */
	toggleFullscreen(): void {
		if (document.fullscreenElement) {
			void document.exitFullscreen();
			return;
		}
		const request = document.documentElement.requestFullscreen?.();
		if (request) void request.then(() => this.lockLandscape()).catch(() => {});
		else void this.lockLandscape();
	}

	/** From the rotate prompt: full screen and landscape where the browser allows it. */
	landscape(): void {
		if (document.fullscreenElement) void this.lockLandscape();
		else this.toggleFullscreen();
	}

	camera(): void {
		this.engine?.act('camera');
	}

	respawn(): void {
		this.engine?.act('respawn');
	}

	setVolume(volume: number, muted: boolean): void {
		settings.volume = volume;
		settings.muted = muted;
		this.engine?.audio.setVolume(volume, muted);
		saveSettings();
	}

	// --- Races ------------------------------------------------------------------

	solo(): void {
		this.leave(false);
		const { laps, bots, track, items } = settings;
		void this.load(soloConfig({ laps, bots, track, items, player: this.driver }), false);
	}

	private get driver() {
		return { name: cleanName(settings.name), team: settings.team };
	}

	spectate(): void {
		this.leave(false);
		const { laps, bots, track, items } = settings;
		void this.load(soloConfig({ laps, bots: bots + 1, track, items }), false);
	}

	private async load(config: RaceConfig, online: boolean): Promise<void> {
		const engine = this.engine;
		if (!engine) return;
		saveSettings();
		this.notice = '';
		this.results = null;
		this.paused = false;
		this.loading = 'Loading the track';
		this.leftWhileLoading = [];
		this.overWhileLoading = null;
		const events: RaceEvents = {
			message: (text, seconds) => this.say(text, seconds),
			over: (results) => {
				this.setPaused(false);
				this.results = results;
			},
			// This machine decided its own car used an item: the others have to hear about it.
			item: (use, local) => {
				if (local) this.net?.send({ t: 'item', item: use.item, x: use.x, y: use.y });
			}
		};
		let ready: boolean;
		try {
			const me = online ? this.me : SERVER_PEER;
			ready = await engine.startRace({ config, me, host: !online, online, events });
		} catch (e) {
			this.leave();
			this.fail(e);
			return;
		}
		if (!ready) return;
		this.loading = '';
		this.raceId++;
		this.hud = emptyHud();
		this.tower = [];
		this.towerTimer = 0;
		this.screen = 'race';
		(document.activeElement as HTMLElement | null)?.blur();
		this.updateHud();
		const race = engine.race!;
		for (const id of this.leftWhileLoading) race.retirePeer(id);
		if (this.overWhileLoading) race.finish(this.overWhileLoading);
		if (online) this.net?.send({ t: 'loaded' });
		else race.beginLights(0);
	}

	/** Use the powerup in hand: the item key, the gamepad button or the HUD slot. */
	useItem(): void {
		if (this.screen !== 'race' || this.paused) return;
		this.race?.usePlayerItem();
		(document.activeElement as HTMLElement | null)?.blur();
	}

	private say(text: string, seconds: number): void {
		clearTimeout(this.messageTimer);
		this.message = { text, id: this.message.id + 1 };
		this.messageTimer = setTimeout(() => (this.message.text = ''), seconds * 1000);
	}

	/** Offline this freezes the race; online it goes on without you. */
	setPaused(on: boolean): void {
		const race = this.race;
		if (!race || (on && race.phase === Phase.OVER)) return;
		this.paused = on;
		race.paused = on;
		if (this.engine && !this.net) {
			this.engine.frozen = on;
			this.engine.audio.suspend(on);
		}
	}

	hidden(isHidden: boolean): void {
		if (isHidden && this.race && !this.net && this.race.phase !== Phase.OVER) this.setPaused(true);
		this.engine?.audio.suspend(isHidden || (this.paused && !this.net));
	}

	restart(): void {
		this.engine?.audio.suspend(false);
		if (this.net) this.startOnline();
		else this.solo();
	}

	/** Back to the menu, dropping the connection if there is one. */
	leave(menu = true): void {
		if (this.net) this.showRoom(null);
		this.net?.close();
		this.net = null;
		this.connecting = false;
		this.players = [];
		this.serverRacing = false;
		this.engine?.audio.suspend(false);
		this.paused = false;
		this.message.text = '';
		if (menu) void this.backdrop();
	}

	// --- Online -----------------------------------------------------------------

	/** Go into a room by its code, NEW_ROOM or OPEN_ROOM. */
	join(room: string): void {
		this.net?.close();
		this.players = [];
		this.notice = this.invite = '';
		this.connecting = true;
		saveSettings();
		try {
			this.net = new Net(
				socketUrl(settings.server),
				{ ...this.driver, room },
				{
					message: (msg) => this.onServer(msg),
					states: (sender, time, data) => this.race?.receiveStates(sender, time, data),
					closed: (reason) => {
						const racing = this.screen === 'race' || this.loading !== '';
						this.net = null; // first, so the address keeps the room: reloading goes back in
						this.leave(racing);
						this.notice = reason;
					}
				}
			);
		} catch {
			this.connecting = false;
			this.notice = `"${settings.server}" is not a server address.`;
		}
	}

	/** Keep the room in the address bar, so a reload comes back to it. */
	private showRoom(room: string | null): void {
		const url = new URL(location.href);
		if (url.searchParams.get('room') === room) return;
		if (room) url.searchParams.set('room', room);
		else url.searchParams.delete('room');
		replaceState(url, {});
	}

	/** What to send friends so they end up in this room. */
	get link(): string {
		const url = new URL(location.pathname, location.href);
		if (this.room === OPEN_ROOM) url.searchParams.set('join', settings.server);
		else {
			url.searchParams.set('room', this.room);
			if (settings.server) url.searchParams.set('server', settings.server);
		}
		return url.href.replace(/=$/, '');
	}

	startOnline(): void {
		saveSettings();
		const { laps, bots, track, items } = settings;
		this.net?.send({ t: 'start', laps, bots, track, items });
	}

	toLobby(): void {
		if (this.net) this.net.send({ t: 'lobby' });
		else this.leave();
	}

	private onServer(msg: ServerMessage): void {
		switch (msg.t) {
			case 'welcome':
				this.me = msg.id;
				this.room = msg.room;
				this.connecting = false;
				this.showRoom(msg.room || null);
				return;
			case 'roster':
				this.players = msg.players;
				this.leader = msg.leader;
				this.serverRacing = msg.racing;
				if (
					this.autostart &&
					this.isLeader &&
					msg.players.length >= this.autostart &&
					!msg.racing
				) {
					this.autostart = 0;
					this.startOnline();
				}
				return;
			case 'start':
				if (isTrackId(msg.config.track)) void this.load(msg.config, true);
				return;
			case 'lights':
				this.race?.beginLights(msg.elapsed);
				return;
			case 'item':
				this.race?.itemUsed(msg);
				return;
			case 'left':
				if (this.loading) this.leftWhileLoading.push(msg.id);
				else this.race?.retirePeer(msg.id);
				return;
			case 'over':
				if (this.loading) this.overWhileLoading = msg.results;
				else this.race?.finish(msg.results);
				return;
			case 'toLobby':
				if (this.screen === 'race' || this.loading) void this.backdrop();
				return;
		}
	}

	private updateHud(): void {
		const race = this.race;
		const car = this.engine?.followed();
		if (!race || !car) return;
		readHud(this.hud, race, car);
		if (--this.towerTimer <= 0) {
			this.towerTimer = 4; // five times a second
			this.tower = towerRows(race, car);
		}
	}
}

export const app = new App();
