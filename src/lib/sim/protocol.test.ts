import { describe, expect, it } from 'vitest';
import {
	NEW_ROOM,
	OPEN_ROOM,
	cleanName,
	cleanRoom,
	decodeStates,
	encodeStates,
	stampSender
} from './protocol.ts';

describe('protocol', () => {
	it('round-trips snapshots and stamps the sender', () => {
		const buf = encodeStates(0, 12.5, Float32Array.of(3, 1.5, -2));
		stampSender(buf, 7);
		const got = decodeStates(buf);
		expect(got).toMatchObject({ sender: 7, time: 12.5 });
		expect([...got!.data]).toEqual([3, 1.5, -2]);
	});

	it('rejects broken snapshots', () => {
		expect(decodeStates(new ArrayBuffer(8))).toBeNull();
		expect(decodeStates(new ArrayBuffer(18))).toBeNull();
		expect(decodeStates(encodeStates(0, NaN, Float32Array.of(1)))).toBeNull();
		expect(decodeStates(encodeStates(0, 1, Float32Array.of(1, NaN)))).toBeNull();
		expect(decodeStates(encodeStates(0, 1, Float32Array.of(Infinity)))).toBeNull();
	});

	it('cleans names', () => {
		expect(cleanName('  Ada \n Lovelace the First ')).toBe('Ada Lovelace the');
		expect(cleanName('   ')).toBe('Driver');
		expect(cleanName(42)).toBe('Driver');
	});

	it('cleans room codes', () => {
		expect(cleanRoom('kart')).toBe('KART');
		expect(cleanRoom(undefined)).toBe(OPEN_ROOM);
		expect(cleanRoom('')).toBe(OPEN_ROOM);
		expect(cleanRoom('new')).toBe(NEW_ROOM);
		for (const bad of ['abc', 'ABCDE', 'AB1D', 'ab d', '__proto__', 1234, null, ['KART']])
			expect(cleanRoom(bad)).toBeNull();
	});
});
