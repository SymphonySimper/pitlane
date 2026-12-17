// Track data for Node: the server and the tests.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TrackId } from '#lib/sim/config.ts';
import { Track, type CircuitData } from '#lib/sim/track.ts';

const DIR = join(import.meta.dirname, '../static/tracks');
const tracks = new Map<TrackId, Track>();

/** Tracks never change, so every race on one shares it. */
export function loadTrack(id: TrackId): Track {
	let track = tracks.get(id);
	if (!track) {
		const data = readFileSync(join(DIR, id, 'circuit.json'), 'utf8');
		tracks.set(id, (track = new Track(JSON.parse(data) as CircuitData)));
	}
	return track;
}
