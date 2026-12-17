// The browser's end of the game server's WebSocket. See server/main.ts and sim/protocol.ts.

import {
	decodeStates,
	encodeStates,
	type ClientMessage,
	type ServerMessage
} from '#lib/sim/protocol.ts';

export interface NetHandlers {
	message(msg: ServerMessage): void;
	states(sender: number, time: number, data: Float32Array): void;
	closed(reason: string): void;
}

const CONNECT_TIMEOUT = 8000;
/** Skip a snapshot when this many bytes are still waiting to go out. */
const MAX_BUFFERED = 32 * 1024;

/** `host`, `host:port` or a full ws:// or wss:// address. Empty means the server this page came from. */
export function socketUrl(address: string): string {
	const a = address.trim();
	if (/^wss?:\/\//.test(a)) return a;
	const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
	return `${scheme}://${a || location.host}/ws`;
}

export class Net {
	private readonly ws: WebSocket;
	private done = false;

	constructor(url: string, hello: Omit<ClientMessage & { t: 'hello' }, 't'>, on: NetHandlers) {
		const ws = (this.ws = new WebSocket(url));
		ws.binaryType = 'arraybuffer';
		let opened = false;
		const end = (reason: string) => {
			if (this.done) return;
			this.done = true;
			clearTimeout(timer);
			ws.close();
			on.closed(reason);
		};
		const timer = setTimeout(() => end('The server did not answer.'), CONNECT_TIMEOUT);
		ws.onopen = () => {
			opened = true;
			clearTimeout(timer);
			this.send({ t: 'hello', ...hello });
		};
		ws.onmessage = (e) => {
			if (this.done) return;
			if (typeof e.data === 'string') {
				const msg = JSON.parse(e.data) as ServerMessage;
				if (msg.t === 'rejected') end(msg.reason);
				else on.message(msg);
			} else {
				const s = decodeStates(e.data as ArrayBuffer);
				if (s) on.states(s.sender, s.time, s.data);
			}
		};
		ws.onclose = () =>
			end(opened ? 'Lost the connection to the server.' : 'Could not reach the server.');
	}

	send(msg: ClientMessage): void {
		if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
	}

	sendStates(data: Float32Array): void {
		if (this.ws.readyState === WebSocket.OPEN && this.ws.bufferedAmount < MAX_BUFFERED)
			this.ws.send(encodeStates(0, performance.now() / 1000, data));
	}

	/** Leave without reporting it as a lost connection. */
	close(): void {
		this.done = true;
		this.ws.close();
	}
}
