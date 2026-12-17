#!/usr/bin/env python3
"""Draw the home-screen PNG icons from the same simple face as static/favicon.svg."""
import math
import struct
import sys
import zlib
from pathlib import Path

BG = (0xD7, 0x19, 0x20)
WHITE = (0xFF, 0xFF, 0xFF)
INK = (0x14, 0x18, 0x26)

# Smile curve sampled from the favicon: M9 24 q7 4 14 0, in 32x32 units.
SMILE = []
for k in range(17):
	t = k / 16
	x = 9 + 14 * t
	y = 24 + 8 * t * (1 - t)
	SMILE.append((x / 32, y / 32))


def inside_circle(x, y, cx, cy, r):
	return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def smile_distance(x, y):
	best = 1e9
	for (ax, ay), (bx, by) in zip(SMILE, SMILE[1:]):
		dx, dy = bx - ax, by - ay
		t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
		best = min(best, math.hypot(x - (ax + dx * t), y - (ay + dy * t)))
	return best


def color_at(x, y):
	if inside_circle(x, y, 0.34375, 0.46875, 0.1875) or inside_circle(x, y, 0.65625, 0.46875, 0.1875):
		if inside_circle(x, y, 0.390625, 0.484375, 0.08125) or inside_circle(x, y, 0.703125, 0.484375, 0.08125):
			return INK
		return WHITE
	if smile_distance(x, y) <= 0.06875 / 2:
		return WHITE
	# A little vertical shading, like the SVG icon.
	return tuple(int(c * (1.06 - 0.12 * y)) for c in BG)


def chunk(tag, data):
	return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path, size):
	rows = []
	for py in range(size):
		row = bytearray([0])
		for px in range(size):
			r = g = b = 0
			for sy in (0.25, 0.75):
				for sx in (0.25, 0.75):
					c = color_at((px + sx) / size, (py + sy) / size)
					r += c[0]
					g += c[1]
					b += c[2]
			row += bytes((r // 4, g // 4, b // 4, 255))
		rows.append(bytes(row))
	raw = b''.join(rows)
	png = (
		b'\x89PNG\r\n\x1a\n'
		+ chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
		+ chunk(b'IDAT', zlib.compress(raw, 9))
		+ chunk(b'IEND', b'')
	)
	path.write_bytes(png)


def main():
	out = Path(sys.argv[1] if len(sys.argv) > 1 else 'static')
	for name, size in [
		('icon-192.png', 192),
		('icon-512.png', 512),
		('apple-touch-icon.png', 180),
	]:
		write_png(out / name, size)


if __name__ == '__main__':
	main()
