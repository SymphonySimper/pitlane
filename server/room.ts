// A room: a lobby and its races, for up to a grid of players. Rooms know nothing of each other. They live
// in memory only: one opens when its first player walks in and is gone when the last one leaves.
//
// Whoever has been in longest leads: they pick the track, laps and bots and start races. The room simulates
// the bots and relays every player's snapshots to the others; each browser simulates its own car. The room
// also follows the players' cars, to time the race and decide when it is over.

import { randomInt } from 'node:crypto';
import type { WebSocket } from 'ws';
import {
	MAX_CARS,
	SERVER_PEER,
	TEAMS,
	TICK,
	TRACK_IDS,
	isTrackId,
	type TrackId
} from '#lib/sim/config.ts';
import {
	NEW_ROOM,
	cleanName,
	cleanRoom,
	decodeStates,
	encodeStates,
	stampSender,
	type ClientMessage,
	type Player,
	type ServerMessage
} from '#lib/sim/protocol.ts';
import type { ItemUse } from '#lib/sim/items.ts';
import { Phase, Race, SEND_INTERVAL } from '#lib/sim/race.ts';
import { onlineConfig } from '#lib/sim/setup.ts';
import { loadTrack } from './tracks.ts';

const LOBBY_RETURN = 30; // seconds of results before everyone goes back to the lobby
const LOAD_TIMEOUT = 15;
const MAX_BUFFERED = 256 * 1024; // skip snapshots to a player this far behind
/** Letters of a new code. Without vowels, so it can't spell anything. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

export type Socket = Pick<WebSocket, 'readyState' | 'OPEN' | 'bufferedAmount' | 'send'>;
type Member = { ws: Socket; player: Player; loaded: boolean };

const now = () => performance.now() / 1000;

export function send(ws: Socket, msg: ServerMessage): void {
	if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

export class Room {
	readonly code: string;
	race: Race | null = null;
	/** In the order they came. */
	private readonly members = new Map<number, Member>();
	/** Seconds the race has been loading, then seconds it has been over. */
	private waited = 0;
	private sendTimer = 0;

	constructor(code: string) {
		this.code = code;
	}

	get size(): number {
		return this.members.size;
	}

	/** The one who has been here longest, or 0. */
	private get leader(): number {
		return this.members.keys().next().value ?? 0;
	}

	private log(text: string): void {
		console.log(`[${this.code || 'open'}] ${text}`);
	}

	// --- Sending --------------------------------------------------------------

	private broadcast(msg: ServerMessage): void {
		const text = JSON.stringify(msg);
		for (const { ws } of this.members.values()) if (ws.readyState === ws.OPEN) ws.send(text);
	}

	private relay(states: ArrayBuffer, from: number): void {
		for (const [id, { ws }] of this.members)
			if (id !== from && ws.readyState === ws.OPEN && ws.bufferedAmount < MAX_BUFFERED)
				ws.send(states);
	}

	private roster(): void {
		const players = [...this.members.values()].map((m) => m.player);
		this.broadcast({ t: 'roster', players, leader: this.leader, racing: this.race !== null });
	}

	// --- Players --------------------------------------------------------------

	join(id: number, ws: Socket, name: unknown, team: unknown): void {
		const player = {
			id,
			name: cleanName(name),
			team: typeof team === 'number' && TEAMS[team] ? team : 0
		};
		this.members.set(id, { ws, player, loaded: false });
		this.log(`${player.name} joined (${this.size} in)`);
		send(ws, { t: 'welcome', id, room: this.code });
		this.roster();
	}

	leave(id: number): void {
		const member = this.members.get(id);
		if (!member) return;
		this.members.delete(id);
		this.log(`${member.player.name} left (${this.size} in)`);
		this.race?.retirePeer(id);
		this.broadcast({ t: 'left', id });
		this.roster();
	}

	onMessage(id: number, msg: ClientMessage): void {
		switch (msg.t) {
			case 'start':
				// The leader can also restart a race that is on, but not twice while it loads.
				if (id === this.leader && this.race?.phase !== Phase.LOADING)
					this.start(Number(msg.laps), Number(msg.bots), msg.track, msg.items === true);
				return;
			case 'item': {
				// A player using what they hold: only for their own car, in a race with powerups, once a second.
				// `itemUsed` announces it to the others (see `announce` below).
				const use = this.race?.checkItem(id, msg.item, msg.x, msg.y);
				if (use) this.race!.itemUsed(use);
				return;
			}
			case 'lobby':
				if (id === this.leader && this.race) this.backToLobby();
				return;
			case 'loaded':
				this.members.get(id)!.loaded = true;
				// A straggler joins the light sequence where it is.
				if (this.race && this.race.phase !== Phase.LOADING)
					send(this.members.get(id)!.ws, { t: 'lights', elapsed: this.race.lightsElapsed });
				return;
		}
	}

	/** A player's snapshot of their own car. */
	onStates(id: number, raw: ArrayBuffer): void {
		const states = this.race && decodeStates(raw);
		if (!states) return;
		this.race!.receiveStates(id, states.time, states.data);
		stampSender(raw, id);
		this.relay(raw, id);
	}

	// --- Races ----------------------------------------------------------------

	start(laps: number, bots: number, trackId: unknown, items = false): void {
		const track = loadTrack(isTrackId(trackId) ? trackId : (TRACK_IDS[0] as TrackId));
		const players = [...this.members.values()].map((m) => m.player);
		const config = onlineConfig({ players, laps, bots, track: track.id, items });
		this.race = new Race(track, config, {
			me: SERVER_PEER,
			host: true,
			now,
			events: {
				decided: (results) => this.broadcast({ t: 'over', results }),
				item: (use, local) => this.announce(use, local)
			}
		});
		this.waited = 0;
		for (const m of this.members.values()) m.loaded = false;
		const power = config.items ? ', powerups' : '';
		this.log(`Race: ${track.name}, ${config.laps} laps, ${config.entries.length} cars${power}`);
		this.roster();
		this.broadcast({ t: 'start', config });
	}

	/**
	 * Tell the other machines a car used an item. `local` ones were decided by the bots in this room, so
	 * everyone hears of them; the rest came from a player who has already applied it to their own car.
	 */
	private announce(use: ItemUse, local: boolean): void {
		const text = JSON.stringify({ t: 'item', ...use });
		const from = local ? 0 : (this.race?.cars[use.car]?.authority ?? 0);
		for (const [id, { ws }] of this.members)
			if (id !== from && ws.readyState === ws.OPEN) ws.send(text);
	}

	private backToLobby(): void {
		this.race = null;
		this.log('Back to the lobby');
		this.roster();
		this.broadcast({ t: 'toLobby' });
	}

	/** One tick of the race, if there is one. */
	step(): void {
		const race = this.race;
		if (!race) return;
		if (race.phase === Phase.LOADING) {
			this.waited += TICK;
			const ready = race.cars.every(
				(c) => c.retired || (this.members.get(c.authority)?.loaded ?? true)
			);
			if (ready || this.waited > LOAD_TIMEOUT) {
				this.waited = 0;
				race.beginLights(0);
				this.broadcast({ t: 'lights', elapsed: 0 });
			}
		} else if (race.phase === Phase.OVER) {
			this.waited += TICK;
			if (this.waited > LOBBY_RETURN) return this.backToLobby();
		}
		race.tick(TICK);
		this.sendTimer += TICK;
		if (this.sendTimer >= SEND_INTERVAL) {
			this.sendTimer %= SEND_INTERVAL;
			const data = race.writeStates();
			if (data) this.relay(encodeStates(SERVER_PEER, now(), data), SERVER_PEER);
		}
	}
}

export class Rooms {
	private readonly rooms = new Map<string, Room>();
	private readonly max: number;

	constructor(max: number) {
		this.max = max;
	}

	/**
	 * Put a player in the room they asked for, opening it when nobody is in yet, so the link to a room goes
	 * on working after everyone left or the server restarted. Returns the room, or why they can't come in.
	 */
	join(
		id: number,
		ws: Socket,
		hello: { name: unknown; team: unknown; room: unknown }
	): Room | string {
		let code = cleanRoom(hello.room);
		if (code === null) return 'A room code is four letters.';
		if (code === NEW_ROOM) code = this.newCode();
		let room = this.rooms.get(code);
		if (!room) {
			if (this.rooms.size >= this.max) return 'Every room is taken. Try again in a while.';
			this.rooms.set(code, (room = new Room(code)));
		}
		if (room.size >= MAX_CARS) return 'This room is full.';
		room.join(id, ws, hello.name, hello.team);
		return room;
	}

	leave(id: number, room: Room): void {
		room.leave(id);
		if (room.size === 0) this.rooms.delete(room.code);
	}

	step(): void {
		for (const room of this.rooms.values()) room.step();
	}

	private newCode(): string {
		for (;;) {
			const code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
			if (!this.rooms.has(code)) return code;
		}
	}
}
