// Serves the built game from build/, preferring the .br and .gz copies made when it was built.

import { createReadStream, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const BUILD = resolve(import.meta.dirname, '../build');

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

/** The decoded path of a request, or null when it is malformed (anyone can send anything). */
export function pathOf(req: IncomingMessage): string | null {
	try {
		return normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
	} catch {
		return null;
	}
}

export function serveStatic(req: IncomingMessage, res: ServerResponse): void {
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
