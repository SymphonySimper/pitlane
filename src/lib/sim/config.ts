// Shared constants: teams, bot names, tracks and the network port.

import { mod } from './math.ts';

export const TICK_RATE = 120;
export const TICK = 1 / TICK_RATE;
export const MAX_CARS = 12;
export const PORT = 7777;
/** The server's peer id. It runs the bots. Clients get 2 and up. */
export const SERVER_PEER = 1;

/** Every track, in menu order. Their data lives in static/tracks/<id>/. */
export const TRACK_IDS = ['meadow', 'desert', 'snow', 'tropic'] as const;
export type TrackId = (typeof TRACK_IDS)[number];
export const TRACK_NAMES: Record<TrackId, string> = {
	meadow: 'Clover Hills',
	desert: 'Cactus Canyon',
	snow: 'Frosty Pass',
	tropic: 'Coconut Cove'
};
export const isTrackId = (id: unknown): id is TrackId =>
	typeof id === 'string' && (TRACK_IDS as readonly string[]).includes(id);

/** Primary and secondary livery colours. Index with a team number. */
export const TEAMS: readonly (readonly [number, number])[] = [
	[0xd71920, 0xf2f2f2],
	[0xff8a00, 0x1b2a49],
	[0x00a19c, 0x101820],
	[0x1e41ff, 0xffd100],
	[0xf2f2f2, 0x101820],
	[0x0a7d3b, 0xe8c547],
	[0x6a1fd0, 0xff5fa2],
	[0x101820, 0xff3b30],
	[0x2ec4f1, 0xf2f2f2],
	[0xffd100, 0x101820]
];
export const teamColors = (team: number): readonly [number, number] =>
	TEAMS[mod(team, TEAMS.length)]!;
export const hex = (c: number): string => '#' + c.toString(16).padStart(6, '0');
/** A team's main colour, for CSS. */
export const teamColor = (team: number): string => hex(teamColors(team)[0]);

export const BOT_NAMES = [
	'R. Kovacs',
	'M. Ibarra',
	'T. Lindqvist',
	'J. Okafor',
	'L. Moreau',
	'S. Tanaka',
	'D. Varga',
	'E. Petrov',
	'N. Haddad',
	'C. Novak',
	'B. Brennan',
	'K. Aalto'
] as const;
