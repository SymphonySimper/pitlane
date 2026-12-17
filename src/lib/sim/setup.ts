// Who races, where they start and for how long. The server sends this to every player.

import { BOT_NAMES, MAX_CARS, SERVER_PEER, TEAMS, type TrackId } from './config.ts';
import { clamp, rand } from './math.ts';

/** One car on the grid. `peer` is the machine that drives it. */
export type Entry = { peer: number; name: string; team: number; bot: boolean };
/** `hold` is how long all five lights stay on, in seconds. `items`: with powerups. The first entry has pole. */
export type RaceConfig = {
	laps: number;
	hold: number;
	track: TrackId;
	items: boolean;
	entries: Entry[];
};

/** Add up to `count` bots, in the colours nobody has yet while there are any. The host drives them. */
function addBots(entries: Entry[], count: number, names: readonly string[]): void {
	const taken = new Set(entries.map((e) => e.team));
	const free = TEAMS.map((_, team) => team).filter((team) => !taken.has(team));
	const bots = Math.min(count, MAX_CARS - entries.length);
	for (let k = 0; k < bots; k++)
		entries.push({
			peer: SERVER_PEER,
			name: names[k]!,
			team: free[k] ?? k % TEAMS.length,
			bot: true
		});
}

/** A race on this machine only: the player on pole, or nobody to just watch the bots. */
export function soloConfig(opts: {
	laps: number;
	bots: number;
	track: TrackId;
	items?: boolean;
	player?: { name: string; team: number };
}): RaceConfig {
	const entries: Entry[] = opts.player ? [{ peer: SERVER_PEER, ...opts.player, bot: false }] : [];
	addBots(entries, opts.bots, BOT_NAMES);
	const { laps, track, items = false } = opts;
	return { laps, hold: 1, track, items, entries };
}

/**
 * Server: a race for everyone in the room, with bots filling the grid. Players start mid-grid behind the
 * quicker bots, so there is racing from the first corner. `laps` and `bots` may be anything.
 */
export function onlineConfig(opts: {
	players: readonly { id: number; name: string; team: number }[];
	laps: number;
	bots: number;
	track: TrackId;
	items?: boolean;
	random?: () => number;
}): RaceConfig {
	const random = opts.random ?? Math.random;
	const entries: Entry[] = opts.players
		.slice(0, MAX_CARS)
		.map(({ id, name, team }) => ({ peer: id, name, team, bot: false }));
	addBots(
		entries,
		opts.bots,
		[...BOT_NAMES].sort(() => random() - 0.5)
	);
	const ranked = entries.map((e) => ({ e, rank: random() * 2 + (e.bot ? 1 : 1.5) }));
	ranked.sort((a, b) => a.rank - b.rank);
	return {
		laps: clamp(Math.round(opts.laps) || 3, 1, 50),
		hold: rand(0.4, 2.6, random),
		track: opts.track,
		items: opts.items ?? false,
		entries: ranked.map((r) => r.e)
	};
}
