// Messages between the browser and the game server (server/main.ts), over one WebSocket at /ws.
// Control messages are JSON text. Car snapshots are binary: a Float64 header [sender peer, sender time]
// then Float32 [car index, Car.snapshot()...] repeated. Clients send 0 as the sender; the server fills it in.

import type { Item, ItemUse } from './items.ts';
import type { ResultRow } from './race.ts';
import type { RaceConfig } from './setup.ts';

export type Player = { id: number; name: string; team: number };

/** The room anyone can walk into. Every other room has a code of four letters. */
export const OPEN_ROOM = '';
/** Asks for a new room with a code nobody is using. */
export const NEW_ROOM = 'new';

export type ClientMessage =
	| { t: 'hello'; name: string; team: number; room: string }
	| { t: 'start'; laps: number; bots: number; track: string; items: boolean }
	| { t: 'item'; item: Item; x: number; y: number }
	| { t: 'lobby' }
	| { t: 'loaded' };

export type ServerMessage =
	| { t: 'welcome'; id: number; room: string }
	| { t: 'rejected'; reason: string }
	| { t: 'roster'; players: Player[]; leader: number; racing: boolean }
	| { t: 'start'; config: RaceConfig }
	| { t: 'lights'; elapsed: number }
	| ({ t: 'item' } & ItemUse)
	| { t: 'left'; id: number }
	| { t: 'over'; results: ResultRow[] }
	| { t: 'toLobby' };

const HEADER = 16;

export function encodeStates(sender: number, time: number, data: Float32Array): ArrayBuffer {
	const buf = new ArrayBuffer(HEADER + data.byteLength);
	const head = new Float64Array(buf, 0, 2);
	head[0] = sender;
	head[1] = time;
	new Float32Array(buf, HEADER).set(data);
	return buf;
}

/** Null for anything that isn't whole, finite numbers: a NaN would spread from car to car. */
export function decodeStates(
	buf: ArrayBuffer
): { sender: number; time: number; data: Float32Array } | null {
	if (buf.byteLength < HEADER || (buf.byteLength - HEADER) % 4 !== 0) return null;
	const head = new Float64Array(buf, 0, 2);
	const data = new Float32Array(buf, HEADER);
	if (!Number.isFinite(head[1]) || !data.every(Number.isFinite)) return null;
	return { sender: head[0]!, time: head[1]!, data };
}

/** Rewrite the sender in place: the server stamps who a snapshot really came from. */
export function stampSender(buf: ArrayBuffer, sender: number): void {
	new Float64Array(buf, 0, 1)[0] = sender;
}

/** Player names: trimmed, at most 16 characters, never empty. */
export const cleanName = (name: unknown): string =>
	(typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 16) : '') || 'Driver';

/** OPEN_ROOM, NEW_ROOM or a room code in capitals. Null for anything else. */
export function cleanRoom(room: unknown): string | null {
	if (room === undefined || room === OPEN_ROOM) return OPEN_ROOM;
	if (room === NEW_ROOM) return NEW_ROOM;
	return typeof room === 'string' && /^[a-z]{4}$/i.test(room) ? room.toUpperCase() : null;
}
