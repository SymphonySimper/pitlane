// Ties the engine, the game server connection and the UI together. Components read `app` and call its
// methods; the engine reports back through hooks. The engine (and three.js) loads after the menu shows.

import type { Engine } from '#lib/game/engine.ts';
import { Net, socketUrl } from '#lib/game/net.ts';
import type { Action } from '#lib/game/input.ts';
import { SERVER_PEER, isTrackId } from '#lib/sim/config.ts';
import { IDLE_RPM, REDLINE } from '#lib/sim/physics.ts';
import type { Player, ServerMessage } from '#lib/sim/protocol.ts';
import {
	Phase,
	soloConfig,
	type Race,
	type RaceConfig,
	type RaceEvents,
	type ResultRow
} from '#lib/sim/race.ts';
import type { Car } from '#lib/sim/car.ts';
import { options, saveSettings, settings } from './settings.svelte.ts';

export type TowerRow = {
	index: number;
	name: string;
	team: number;
	gap: string;
	player: boolean;
	followed: boolean;
};

const emptyHud = () => ({
	phase: Phase.LOADING as Phase,
	lap: 1,
	laps: 1,
	finished: false,
	current: 0,
	last: -1,
	best: -1,
	speed: 0,
	gear: 'N',
	revs: 0,
	lights: 0,
	spectating: ''
});

class App {
	screen = $state<'menu' | 'race'>('menu');
	/** What is loading, if anything: shown over the canvas. */
	loading = $state('');
	notice = $state('');
	connecting = $state(false);
	paused = $state(false);
	timing = $state(true);
	message = $state({ text: '', id: 0 });
	hud = $state(emptyHud());
	tower = $state.raw<TowerRow[]>([]);
	results = $state.raw<ResultRow[] | null>(null);

	/** The lobby. Empty when not connected. */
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
				settings.quality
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
			if ('join' in options) {
				if (options.join) settings.server = options.join;
				this.join();
			}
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
		else if (a === 'mute') this.setVolume(settings.volume, !settings.muted);
		else if (a === 'fullscreen') {
			if (document.fullscreenElement) void document.exitFullscreen();
			else void document.documentElement.requestFullscreen().catch(() => {});
		}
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
		const player = { name: settings.name || 'Driver', team: settings.team };
		const { laps, bots, track } = settings;
		void this.load(soloConfig({ laps, bots, track, player }), false);
	}

	spectate(): void {
		this.leave(false);
		const { laps, bots, track } = settings;
		void this.load(soloConfig({ laps, bots: bots + 1, track, player: null }), false);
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

	join(): void {
		this.net?.close();
		this.players = [];
		this.notice = '';
		this.connecting = true;
		saveSettings();
		const hello = { name: settings.name || 'Driver', team: settings.team };
		try {
			this.net = new Net(socketUrl(settings.server), hello, {
				message: (msg) => this.onServer(msg),
				states: (sender, time, data) => this.race?.receiveStates(sender, time, data),
				closed: (reason) => {
					const racing = this.screen === 'race' || this.loading !== '';
					this.net = null;
					this.leave(racing);
					this.notice = reason;
				}
			});
		} catch {
			this.connecting = false;
			this.notice = `"${settings.server}" is not a server address.`;
		}
	}

	startOnline(): void {
		saveSettings();
		const { laps, bots, track } = settings;
		this.net?.send({ t: 'start', laps, bots, track });
	}

	toLobby(): void {
		if (this.net) this.net.send({ t: 'lobby' });
		else this.leave();
	}

	private onServer(msg: ServerMessage): void {
		switch (msg.t) {
			case 'welcome':
				this.me = msg.id;
				this.connecting = false;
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

	// --- HUD --------------------------------------------------------------------

	private updateHud(): void {
		const race = this.race;
		const car = this.engine?.followed();
		if (!race || !car) return;
		const t = race.timing[car.index]!;
		const h = this.hud;
		const running = race.phase >= Phase.RACING && t.finish < 0;
		h.phase = race.phase;
		h.laps = race.laps;
		h.lap = Math.min(t.laps + 1, race.laps);
		h.finished = t.finish >= 0;
		h.current = running ? race.clock - t.lapStart : Math.max(t.finish, 0);
		h.last = t.laps > 0 ? t.last : -1;
		h.best = Number.isFinite(t.best) ? t.best : -1;
		h.speed = Math.round(car.speed() * 3.6);
		h.gear =
			car.locked && car.speed() < 1 ? 'N' : car.forwardSpeed() < -0.5 ? 'R' : String(car.gear);
		h.revs = Math.min(Math.max((car.rpm - IDLE_RPM) / (REDLINE - IDLE_RPM), 0), 1);
		h.lights = race.lights;
		h.spectating = race.player ? '' : car.name;
		if (--this.towerTimer <= 0) {
			this.towerTimer = 4; // five times a second
			this.tower = this.towerRows(race, car);
		}
	}

	private towerRows(race: Race, followed: Car): TowerRow[] {
		// Gaps are from the last split, so they lag an overtake: never show less than the car ahead has.
		let ahead = 0;
		const gap = (car: Car, place: number) => {
			const seconds = race.gapToLeader(car);
			if (seconds >= 0) ahead = Math.max(ahead, seconds);
			return this.gap(race, car, place, seconds < 0 ? -1 : ahead);
		};
		return race.order.map((car, k) => ({
			index: car.index,
			name: car.name,
			team: car.team,
			gap: gap(car, k),
			player: car === race.player,
			followed: car === followed
		}));
	}

	private gap(race: Race, car: Car, place: number, seconds: number): string {
		if (car.retired) return 'OUT';
		if (race.phase < Phase.RACING) return '';
		if (place === 0) return 'Leader';
		const leader = race.order[0]!;
		const finish = race.timing[car.index]!.finish;
		if (finish >= 0) return `+${(finish - race.timing[leader.index]!.finish).toFixed(3)}`;
		const down = Math.floor((leader.distance - car.distance) / race.track.length);
		if (down >= 1) return `+${down} LAP`;
		return seconds >= 0 ? `+${seconds.toFixed(1)}` : '';
	}
}

export const app = new App();
