// The game server: serves the built game and runs the rooms over a WebSocket at /ws, on one port. Run with
// `just serve`, or `pnpm server` after a build (node runs the TypeScript directly).
//
// Options: --port=7777 --autostart=N (start a race once N players are in the open lobby) --laps=3 --bots=5
// --track=meadow --items (powerups in automatic races)

import { createServer } from 'node:http';
import { parseArgs } from 'node:util';
import { WebSocketServer } from 'ws';
import { PORT, SERVER_PEER, TICK, TRACK_IDS } from '#lib/sim/config.ts';
import { OPEN_ROOM, type ClientMessage } from '#lib/sim/protocol.ts';
import { Rooms, send, type Room } from './room.ts';
import { pathOf, serveStatic } from './static.ts';

const { values: args } = parseArgs({
	options: {
		port: { type: 'string', default: process.env.PORT ?? String(PORT) },
		autostart: { type: 'string', default: '0' },
		laps: { type: 'string', default: '3' },
		bots: { type: 'string', default: '5' },
		track: { type: 'string', default: TRACK_IDS[0] },
		items: { type: 'boolean', default: false }
	}
});

// A race of twelve takes about 0.6% of a desktop core, and Render's free plan has a tenth of a slower one.
const MAX_ROOMS = 8;
const MAX_CONNECTIONS = 64;

const rooms = new Rooms(MAX_ROOMS);
let nextId = SERVER_PEER + 1;
let autostart = Number(args.autostart) || 0;

const http = createServer(serveStatic);
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

http.on('upgrade', (req, socket, head) => {
	if (pathOf(req) !== '/ws' || wss.clients.size >= MAX_CONNECTIONS) return void socket.destroy();
	wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
	const id = nextId++;
	let room: Room | null = null;
	let alive = true;

	ws.binaryType = 'arraybuffer';
	ws.on('message', (raw, isBinary) => {
		if (isBinary) {
			if (raw instanceof ArrayBuffer) room?.onStates(id, raw);
			return;
		}
		let msg: ClientMessage | null;
		try {
			msg = JSON.parse(String(raw)) as ClientMessage | null;
		} catch {
			return;
		}
		if (room) {
			if (msg) room.onMessage(id, msg);
		} else if (msg?.t === 'hello') {
			const joined = rooms.join(id, ws, msg);
			if (typeof joined === 'string') {
				send(ws, { t: 'rejected', reason: joined });
				return ws.close();
			}
			room = joined;
			if (autostart > 0 && room.code === OPEN_ROOM && room.size >= autostart && !room.race) {
				autostart = 0;
				room.start(Number(args.laps), Number(args.bots), args.track, args.items);
			}
		}
	});

	// Drop players whose connection died without a goodbye (laptop asleep, Wi-Fi gone).
	const heartbeat = setInterval(() => {
		if (!alive) return ws.terminate();
		alive = false;
		ws.ping();
	}, 10_000);
	ws.on('pong', () => (alive = true));
	ws.on('error', () => ws.close());
	ws.on('close', () => {
		clearInterval(heartbeat);
		if (room) rooms.leave(id, room);
	});
});

// The race loop: whole ticks, catching up after a late timer.
let last = performance.now();
let behind = 0;
setInterval(() => {
	const t = performance.now();
	behind = Math.min(behind + (t - last) / 1000, 0.25);
	last = t;
	for (; behind >= TICK; behind -= TICK) rooms.step();
}, 4);

http.listen(Number(args.port), () => {
	console.log(`Pitlane server on http://localhost:${args.port} (game at /, WebSocket at /ws)`);
	if (autostart) console.log(`Starting a race when ${autostart} player(s) are in`);
});
