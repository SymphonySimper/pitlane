// The game server: serves the built game (build/, with its precompressed .br and .gz files) and runs the
// lobby and races over a WebSocket at /ws, on one port. Run with `just serve` after `just build`, or
// `pnpm server` (node runs the TypeScript directly).
//
// Options: --port=7777 --autostart=N (start a race once N players are in) --laps=3 --bots=5 --track=meadow
//
// The first player in the lobby leads: they pick the track, laps and bots and start races. The server
// simulates the bots and relays every player's snapshots to everyone else; each browser simulates its own
// car. The server also follows the players' cars, to time the race and decide when it is over.

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { WebSocketServer, type WebSocket } from 'ws';
import {
	MAX_CARS,
	PORT,
	SERVER_PEER,
	TEAMS,
	TICK,
	TRACK_IDS,
	isTrackId,
	type TrackId
} from '#lib/sim/config.ts';
import {
	cleanName,
	decodeStates,
	encodeStates,
	stampSender,
	type ClientMessage,
	type Player,
	type ServerMessage
} from '#lib/sim/protocol.ts';
import { Phase, Race, SEND_INTERVAL, onlineConfig } from '#lib/sim/race.ts';
import { Track, type CircuitData } from '#lib/sim/track.ts';

const { values: args } = parseArgs({
	options: {
		port: { type: 'string', default: process.env.PORT ?? String(PORT) },
		autostart: { type: 'string', default: '0' },
		laps: { type: 'string', default: '3' },
		bots: { type: 'string', default: '5' },
		track: { type: 'string', default: TRACK_IDS[0] }
	}
});

const ROOT = resolve(import.meta.dirname, '..');
const BUILD = join(ROOT, 'build');
const LOBBY_RETURN = 30; // seconds of results before everyone goes back to the lobby
const LOAD_TIMEOUT = 15;
const MAX_CLIENTS = 4 * MAX_CARS; // open connections, in the lobby or not
const MAX_BUFFERED = 256 * 1024; // skip snapshots to a client this far behind

const MIME: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json',
	'.glb': 'model/gltf-binary',
	'.png': 'image/png',
	'.wav': 'audio/wav',
	'.woff2': 'font/woff2',
	'.svg': 'image/svg+xml',
	'.ico': 'image/x-icon',
	'.txt': 'text/plain; charset=utf-8',
	'.webmanifest': 'application/manifest+json'
};

// --- Static files -------------------------------------------------------------

/** The decoded path of a request, or null when it is malformed (anyone can send anything). */
function pathOf(req: IncomingMessage): string | null {
	try {
		return normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
	} catch {
		return null;
	}
}

function serveStatic(req: IncomingMessage, res: ServerResponse): void {
	let path = pathOf(req);
	if (path === null) return void res.writeHead(400).end();
	if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();
	if (path.endsWith('/')) path += 'index.html';
	const file = join(BUILD, path);
	if (!file.startsWith(BUILD + sep)) return void res.writeHead(403).end();
	let size: number;
	try {
		const st = statSync(file);
		if (!st.isFile()) throw new Error('not a file');
		size = st.size;
	} catch {
		return void res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
	}
	const headers: Record<string, string | number> = {
		'content-type': MIME[extname(file)] ?? 'application/octet-stream',
		'cache-control': path.startsWith('/_app/immutable/')
			? 'public, max-age=31536000, immutable'
			: 'no-cache',
		vary: 'accept-encoding'
	};
	// Prefer the precompressed copy adapter-static wrote next to the file.
	const accept = String(req.headers['accept-encoding'] ?? '');
	let body = file;
	for (const [enc, ext] of [
		['br', '.br'],
		['gzip', '.gz']
	] as const) {
		if (!accept.includes(enc)) continue;
		try {
			size = statSync(file + ext).size;
			body = file + ext;
			headers['content-encoding'] = enc;
			break;
		} catch {
			// no compressed copy
		}
	}
	headers['content-length'] = size;
	res.writeHead(200, headers);
	if (req.method === 'HEAD') return void res.end();
	createReadStream(body).pipe(res);
}

// --- Lobby --------------------------------------------------------------------

type Client = {
	id: number;
	ws: WebSocket;
	player: Player | null;
	loaded: boolean;
	/** Answered the last ping. */
	alive: boolean;
};

const clients = new Map<number, Client>();
const tracks = new Map<TrackId, Track>();
let nextId = SERVER_PEER + 1;
let joinOrder: number[] = [];
let leader = 0;
let race: Race | null = null;
let raceCount = 0;
let loadWait = 0;
let autostart = Number(args.autostart) || 0;

const now = () => performance.now() / 1000;
const players = (): Player[] =>
	joinOrder.map((id) => clients.get(id)?.player).filter((p): p is Player => !!p);

function send(c: Client, msg: ServerMessage): void {
	if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(msg));
}
function broadcast(msg: ServerMessage): void {
	const text = JSON.stringify(msg);
	for (const c of clients.values()) if (c.player && c.ws.readyState === c.ws.OPEN) c.ws.send(text);
}
function sendBinary(buf: ArrayBuffer, except: number): void {
	for (const c of clients.values()) {
		if (c.id === except || !c.player || c.ws.readyState !== c.ws.OPEN) continue;
		if (c.ws.bufferedAmount < MAX_BUFFERED) c.ws.send(buf);
	}
}
function roster(): void {
	broadcast({ t: 'roster', players: players(), leader, racing: race !== null });
}

function loadTrack(id: TrackId): Track {
	let t = tracks.get(id);
	if (!t) {
		const file = join(ROOT, 'static', 'tracks', id, 'circuit.json');
		t = new Track(JSON.parse(readFileSync(file, 'utf8')) as CircuitData);
		tracks.set(id, t);
	}
	return t;
}

function startRace(laps: number, bots: number, trackId: string): void {
	const track = loadTrack(isTrackId(trackId) ? trackId : TRACK_IDS[0]);
	const config = onlineConfig({
		players: players(),
		laps,
		bots,
		track: track.id,
		server: SERVER_PEER
	});
	const count = ++raceCount;
	race = new Race(track, config, {
		me: SERVER_PEER,
		host: true,
		now,
		events: {
			decided(results) {
				broadcast({ t: 'over', results });
				setTimeout(() => {
					if (race && raceCount === count) backToLobby();
				}, LOBBY_RETURN * 1000);
			}
		}
	});
	loadWait = 0;
	for (const c of clients.values()) c.loaded = false;
	console.log(`Race ${count}: ${track.name}, ${config.laps} laps, ${config.entries.length} cars`);
	roster();
	broadcast({ t: 'start', config });
}

function backToLobby(): void {
	race = null;
	console.log('Back to the lobby');
	roster();
	broadcast({ t: 'toLobby' });
}

function onMessage(c: Client, msg: ClientMessage): void {
	switch (msg.t) {
		case 'hello': {
			if (c.player) return;
			if (players().length >= MAX_CARS) {
				send(c, { t: 'rejected', reason: 'The server is full.' });
				c.ws.close();
				return;
			}
			const team = TEAMS[msg.team] ? msg.team : 0;
			c.player = { id: c.id, name: cleanName(msg.name), team };
			joinOrder.push(c.id);
			if (!clients.has(leader) || !clients.get(leader)?.player) leader = c.id;
			console.log(`${c.player.name} joined (${players().length} in the lobby)`);
			send(c, { t: 'welcome', id: c.id });
			roster();
			if (autostart > 0 && players().length >= autostart && !race) {
				autostart = 0;
				startRace(Number(args.laps), Number(args.bots), args.track);
			}
			return;
		}
		case 'start':
			// The leader can also restart a race that is on, but not twice while it loads.
			if (c.id === leader && race?.phase !== Phase.LOADING)
				startRace(Number(msg.laps), Number(msg.bots), msg.track);
			return;
		case 'lobby':
			if (c.id === leader && race) backToLobby();
			return;
		case 'loaded':
			c.loaded = true;
			// A straggler joins the light sequence where it is.
			if (race && race.phase !== Phase.LOADING)
				send(c, { t: 'lights', elapsed: race.lightsElapsed });
			return;
	}
}

function onClose(c: Client): void {
	clients.delete(c.id);
	if (!c.player) return;
	console.log(`${c.player.name} left`);
	joinOrder = joinOrder.filter((id) => id !== c.id);
	if (c.id === leader) leader = joinOrder[0] ?? 0;
	race?.retirePeer(c.id);
	broadcast({ t: 'left', id: c.id });
	if (players().length === 0 && race) backToLobby();
	else roster();
}

// --- Race loop ----------------------------------------------------------------

let last = now();
let acc = 0;
let sendTimer = 0;

function tick(): void {
	const t = now();
	acc = Math.min(acc + t - last, 0.25);
	last = t;
	while (acc >= TICK) {
		acc -= TICK;
		step();
	}
}

function step(): void {
	if (!race) return;
	if (race.phase === Phase.LOADING) {
		loadWait += TICK;
		const humans = race.cars.filter((c) => c.authority !== SERVER_PEER && !c.retired);
		if (humans.every((c) => clients.get(c.authority)?.loaded) || loadWait > LOAD_TIMEOUT) {
			race.beginLights(0);
			broadcast({ t: 'lights', elapsed: 0 });
		}
	}
	race.tick(TICK);
	sendTimer += TICK;
	if (sendTimer >= SEND_INTERVAL) {
		sendTimer %= SEND_INTERVAL;
		const data = race.writeStates();
		if (data) sendBinary(encodeStates(SERVER_PEER, now(), data), SERVER_PEER);
	}
}

// --- Wiring -------------------------------------------------------------------

const http = createServer(serveStatic);
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

http.on('upgrade', (req, socket, head) => {
	if (pathOf(req) !== '/ws' || clients.size >= MAX_CLIENTS) return void socket.destroy();
	wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
	const c: Client = { id: nextId++, ws, player: null, loaded: false, alive: true };
	clients.set(c.id, c);
	ws.binaryType = 'arraybuffer';
	ws.on('message', (raw, isBinary) => {
		if (isBinary) {
			if (!c.player || !(raw instanceof ArrayBuffer)) return;
			const states = decodeStates(raw);
			if (!states) return;
			race?.receiveStates(c.id, states.time, states.data);
			stampSender(raw, c.id);
			sendBinary(raw, c.id);
			return;
		}
		let msg: ClientMessage;
		try {
			msg = JSON.parse(String(raw)) as ClientMessage;
		} catch {
			return;
		}
		if (msg && typeof msg === 'object' && typeof msg.t === 'string') onMessage(c, msg);
	});
	ws.on('pong', () => (c.alive = true));
	ws.on('close', () => onClose(c));
	ws.on('error', () => ws.close());
});

// Drop players whose connection died without a goodbye (laptop asleep, Wi-Fi gone).
setInterval(() => {
	for (const c of clients.values()) {
		if (!c.alive) {
			c.ws.terminate();
			continue;
		}
		c.alive = false;
		c.ws.ping();
	}
}, 10_000);
setInterval(tick, 4);
http.listen(Number(args.port), () => {
	console.log(`Pitlane server on http://localhost:${args.port} (game at /, WebSocket at /ws)`);
	if (autostart) console.log(`Starting a race when ${autostart} player(s) are in`);
});
