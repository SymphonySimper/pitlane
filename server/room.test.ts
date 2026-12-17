// Rooms with fake sockets: who gets in, who leads, and that no room hears another.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_CARS, TICK_RATE } from '#lib/sim/config.ts';
import {
	NEW_ROOM,
	OPEN_ROOM,
	decodeStates,
	encodeStates,
	type ServerMessage
} from '#lib/sim/protocol.ts';
import { Phase } from '#lib/sim/race.ts';
import { Room, Rooms, type Socket } from './room.ts';

class FakeSocket implements Socket {
	readyState = 1 as const;
	readonly OPEN = 1 as const;
	bufferedAmount = 0;
	messages: ServerMessage[] = [];
	states: ArrayBuffer[] = [];
	send(data: unknown): void {
		if (typeof data === 'string') this.messages.push(JSON.parse(data) as ServerMessage);
		else this.states.push(data as ArrayBuffer);
	}
	last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> {
		const found = this.messages.filter((m) => m.t === t).at(-1);
		if (!found) throw new Error(`no ${t} message`);
		return found as Extract<ServerMessage, { t: T }>;
	}
}

let rooms: Rooms;
let nextId: number;

function join(room: unknown, name = 'Ada') {
	const id = nextId++;
	const ws = new FakeSocket();
	const got = rooms.join(id, ws, { name, team: 0, room });
	return { id, ws, got, room: got as Room };
}

beforeEach(() => {
	vi.spyOn(console, 'log').mockImplementation(() => {});
	rooms = new Rooms(3);
	nextId = 2;
});

describe('rooms', () => {
	it('puts players with the same code together, whatever the case', () => {
		const a = join('KART');
		const b = join('kart', 'Bo');
		expect(b.got).toBe(a.got);
		expect(a.ws.last('welcome')).toMatchObject({ id: a.id, room: 'KART' });
		expect(a.ws.last('roster').players.map((p) => p.name)).toEqual(['Ada', 'Bo']);
		expect(join(OPEN_ROOM).got).not.toBe(a.got);
	});

	it('makes a new code for every new room', () => {
		const codes = [join(NEW_ROOM), join(NEW_ROOM)].map((p) => p.room.code);
		expect(codes[0]).toMatch(/^[A-Z]{4}$/);
		expect(codes[0]).not.toBe(codes[1]);
	});

	it('turns away bad codes, full rooms and one room too many', () => {
		expect(join('KARTS').got).toMatch(/four letters/);
		for (let k = 0; k < MAX_CARS; k++) expect(join('FULL').got).toBeInstanceOf(Room);
		expect(join('FULL').got).toMatch(/full/);
		join('AAAA');
		join('BBBB');
		expect(join('CCCC').got).toMatch(/Every room is taken/);
	});

	it('closes a room when the last player leaves', () => {
		const a = join('AAAA');
		const b = join('AAAA');
		rooms.leave(a.id, a.room);
		expect(join('AAAA').got).toBe(b.got);
		rooms.leave(b.id, b.room);
		rooms.leave(b.id + 1, b.room);
		expect(join('AAAA').got).not.toBe(b.got);
	});

	it('lets only the leader start, and passes the lead on', () => {
		const a = join('AAAA');
		const b = join('AAAA');
		const start = { t: 'start', laps: 1, bots: 0, track: 'snow', items: false } as const;
		b.room.onMessage(b.id, start);
		expect(b.room.race).toBeNull();
		rooms.leave(a.id, a.room);
		expect(b.ws.last('roster').leader).toBe(b.id);
		b.room.onMessage(b.id, start);
		expect(b.room.race).not.toBeNull();
		expect(b.ws.last('start').config).toMatchObject({ laps: 1, track: 'snow' });
	});

	it('keeps races apart', () => {
		const [a, b] = [join('AAAA'), join('AAAA')];
		const [c, d] = [join('BBBB'), join('BBBB')];
		a.room.onMessage(a.id, { t: 'start', laps: 1, bots: 2, track: 'meadow', items: false });
		for (const p of [a, b]) p.room.onMessage(p.id, { t: 'loaded' });
		for (let k = 0; k < TICK_RATE * 9; k++) rooms.step();
		expect(a.room.race!.phase).toBe(Phase.RACING);
		expect(a.ws.states.length).toBeGreaterThan(200); // the bots, 30 times a second
		a.ws.states = [];
		b.ws.states = [];
		a.room.onStates(a.id, encodeStates(0, 1, new Float32Array(10)));
		expect(a.ws.states.length).toBe(0);
		expect(decodeStates(b.ws.states[0]!)!.sender).toBe(a.id);
		expect(c.room.race).toBeNull();
		for (const p of [c, d]) {
			expect(p.ws.states).toEqual([]);
			expect(p.ws.messages.some((m) => m.t === 'start' || m.t === 'lights')).toBe(false);
		}
	});

	it('does not wait for ever for a player who never loads', () => {
		const a = join('AAAA');
		join('AAAA');
		a.room.onMessage(a.id, { t: 'start', laps: 1, bots: 0, track: 'meadow', items: false });
		a.room.onMessage(a.id, { t: 'loaded' });
		for (let k = 0; k < TICK_RATE * 14; k++) rooms.step();
		expect(a.room.race!.phase).toBe(Phase.LOADING);
		for (let k = 0; k < TICK_RATE * 2; k++) rooms.step();
		expect(a.room.race!.phase).toBe(Phase.LIGHTS);
	});

	it('starts with powerups only when the leader asks for them', () => {
		const a = join('AAAA');
		join('AAAA');
		a.room.onMessage(a.id, { t: 'start', laps: 1, bots: 0, track: 'snow', items: false });
		expect(a.ws.last('start').config.items).toBe(false);
		expect(a.room.race!.items).toBeNull();

		const c = join('BBBB');
		join('BBBB');
		c.room.onMessage(c.id, { t: 'start', laps: 1, bots: 2, track: 'meadow', items: true });
		expect(c.ws.last('start').config.items).toBe(true);
		expect(c.room.race!.items!.boxes.length).toBeGreaterThan(0);

		// Anything but a plain true counts as no.
		const e = join('CCCC');
		e.room.onMessage(e.id, {
			t: 'start',
			laps: 1,
			bots: 0,
			track: 'snow',
			items: 'yes' as unknown as boolean
		});
		expect(e.room.race!.items).toBeNull();
	});

	it('passes item uses to the other players, never back to the sender, and drops what cannot be true', () => {
		const [a, b, c] = [join('AAAA'), join('AAAA'), join('AAAA')];
		a.room.onMessage(a.id, { t: 'start', laps: 1, bots: 1, track: 'meadow', items: true });
		for (const p of [a, b, c]) p.room.onMessage(p.id, { t: 'loaded' });
		// A use before the green light is ignored.
		a.room.onMessage(b.id, { t: 'item', item: 6, x: 0, y: 0 });
		for (let k = 0; k < TICK_RATE * 9; k++) rooms.step();
		const race = a.room.race!;
		expect(race.phase).toBe(Phase.RACING);
		const bCar = race.cars.find((car) => car.authority === b.id)!;
		const cCar = race.cars.find((car) => car.authority === c.id)!;
		const bot = race.cars.find((car) => race.ais.has(car))!;
		const items = (p: typeof a) => p.ws.messages.filter((m) => m.t === 'item');
		expect(items(a)).toHaveLength(0);

		// A made-up item, a point far from the sender's own car, or a non-number: not believed.
		for (const bad of [
			{ item: 99, x: cCar.x, y: cCar.y },
			{ item: 0, x: cCar.x, y: cCar.y },
			{ item: 6, x: cCar.x + 500, y: cCar.y },
			{ item: 6, x: NaN, y: cCar.y }
		])
			a.room.onMessage(c.id, { t: 'item', ...bad } as any);
		expect(items(a)).toHaveLength(0);

		a.room.onMessage(b.id, { t: 'item', item: 6, x: bCar.x, y: bCar.y });
		expect(items(b)).toHaveLength(0); // the sender applied it already
		expect(items(a)).toHaveLength(1);
		expect(items(c)).toHaveLength(1);
		expect(items(a)[0]).toMatchObject({ t: 'item', car: bCar.index, item: 6 });
		// Again at once: too fast.
		a.room.onMessage(b.id, { t: 'item', item: 6, x: bCar.x, y: bCar.y });
		expect(items(a)).toHaveLength(1);

		// Bot uses are the server's own: everyone hears them.
		const fromBot = (p: typeof a) =>
			items(p).filter((m) => m.t === 'item' && m.car === bot.index).length;
		for (let k = 0; k < TICK_RATE * 60 && fromBot(a) === 0; k++) rooms.step();
		expect(fromBot(a)).toBeGreaterThan(0);
		expect(fromBot(b)).toBe(fromBot(a));
		expect(fromBot(c)).toBe(fromBot(a));
	});

	it('goes back to the lobby half a minute after a race', () => {
		const a = join('AAAA');
		a.room.onMessage(a.id, { t: 'start', laps: 1, bots: 1, track: 'desert', items: false });
		a.room.onMessage(a.id, { t: 'loaded' });
		// The player never moves, so the race is called a while after the bot finishes.
		for (let k = 0; k < TICK_RATE * 200 && a.room.race!.phase !== Phase.OVER; k++) rooms.step();
		expect(a.ws.last('over').results).toHaveLength(2);
		for (let k = 0; k < TICK_RATE * 29; k++) rooms.step();
		expect(a.room.race).not.toBeNull();
		for (let k = 0; k < TICK_RATE * 2; k++) rooms.step();
		expect(a.room.race).toBeNull();
		expect(a.ws.last('roster').racing).toBe(false);
	});
});
