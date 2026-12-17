// The player's choices, kept in localStorage, and one-off options from the page URL.

import { MAX_CARS, TEAMS, TRACK_IDS, isTrackId, type TrackId } from '#lib/sim/config.ts';
import { cleanName } from '#lib/sim/protocol.ts';
import type { Quality } from '#lib/game/engine.ts';
import { clamp } from '#lib/sim/math.ts';

const KEY = 'pitlane';

export type Settings = {
	name: string;
	team: number;
	track: TrackId;
	laps: number;
	bots: number;
	/** Powerups: gift boxes, puddles and the rest. */
	items: boolean;
	/** Master volume, 0..1. Quiet by default. */
	volume: number;
	muted: boolean;
	quality: Quality;
	/** Another game server to join. Empty: the one that served this page. */
	server: string;
};

const int = (v: unknown, lo: number, hi: number, fallback: number): number => {
	const n = Math.round(Number(v));
	return v === null || v === '' || !Number.isFinite(n) ? fallback : clamp(n, lo, hi);
};

const bool = (v: unknown, fallback: boolean): boolean =>
	typeof v === 'boolean'
		? v
		: v === '1' || v === 'true'
			? true
			: v === '0' || v === 'false'
				? false
				: fallback;

const DEFAULTS: Settings = {
	name: '',
	team: 0,
	track: TRACK_IDS[0],
	laps: 3,
	bots: 5,
	items: true,
	volume: 0.35,
	muted: false,
	quality: 'auto',
	server: ''
};

/** Known-good settings from anything: stored JSON or URL options. Missing or bad values come from `base`. */
export function sanitize(raw: Record<string, unknown>, base: Settings = DEFAULTS): Settings {
	const volume = Number(raw.volume ?? NaN);
	return {
		name: typeof raw.name === 'string' && raw.name.trim() ? cleanName(raw.name) : base.name,
		team: int(raw.team ?? null, 0, TEAMS.length - 1, base.team),
		track: isTrackId(raw.track) ? raw.track : base.track,
		laps: int(raw.laps ?? null, 1, 50, base.laps),
		bots: int(raw.bots ?? null, 0, MAX_CARS - 1, base.bots),
		items: bool(raw.items ?? null, base.items),
		volume: Number.isFinite(volume) ? clamp(volume, 0, 1) : base.volume,
		muted: typeof raw.muted === 'boolean' ? raw.muted : base.muted,
		quality: raw.quality === 'low' || raw.quality === 'auto' ? raw.quality : base.quality,
		server: typeof raw.server === 'string' ? raw.server.slice(0, 200) : base.server
	};
}

function stored(): Settings {
	try {
		return sanitize(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>);
	} catch {
		return { ...DEFAULTS };
	}
}

/** `?solo`, `?join`, `?spectate`, `?autostart=N`, plus settings such as `?track=snow&laps=1&items=0&mute`. */
export const options: Record<string, string> = Object.fromEntries(
	new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
);

export const settings: Settings = $state(
	typeof localStorage === 'undefined'
		? { ...DEFAULTS }
		: sanitize({ ...options, ...('mute' in options ? { muted: true } : {}) }, stored())
);

export function saveSettings(): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(settings));
	} catch {
		// Private windows may refuse: the settings just won't be remembered.
	}
}
