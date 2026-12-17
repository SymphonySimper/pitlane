"""Paints the tileable ground textures as 512x512 PNGs (numpy, from the flake's dev shell).

Usage: python3 tools/gen_textures.py <out_dir>
Deterministic: the same script always writes the same files.

Cartoon rather than photographic: a few flat tones from posterized noise, plus chunky marks (grass
tufts, pebbles, ripples, cracks) that read from a racing car's height. Every texture wraps seamlessly
because all noise lives on a periodic lattice and every mark is stamped with wraparound. The game tints
them per biome (see src/lib/game/materials.ts), so they stay fairly neutral.
"""

import struct
import sys
import zlib
from pathlib import Path

import numpy as np

SIZE = 512


def value_noise(rng, cells):
    """Smooth periodic noise in 0..1 on a `cells` x `cells` lattice."""
    grid = rng.random((cells, cells))
    t = np.arange(SIZE) * cells / SIZE
    i0 = np.floor(t).astype(int)
    f = t - i0
    f = f * f * (3 - 2 * f)
    i1 = (i0 + 1) % cells
    a = grid[np.ix_(i0, i0)]
    b = grid[np.ix_(i0, i1)]
    c = grid[np.ix_(i1, i0)]
    d = grid[np.ix_(i1, i1)]
    fy, fx = f[:, None], f[None, :]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(rng, cells, octaves=4):
    total = np.zeros((SIZE, SIZE))
    amp, norm = 1.0, 0.0
    for o in range(octaves):
        total += value_noise(rng, cells * 2**o) * amp
        norm += amp
        amp *= 0.5
    return total / norm


def posterize(n, levels):
    """Flat bands, like paint: 0..1 in, `levels` steps out (0..1)."""
    lo, hi = np.percentile(n, 3), np.percentile(n, 97)
    n = np.clip((n - lo) / (hi - lo), 0, 0.999)
    return np.floor(n * levels) / (levels - 1)


def ramp(t, colours):
    """Map 0..1 onto a list of RGB colours (0..1), evenly spaced."""
    colours = np.array(colours, dtype=float)
    x = np.clip(t, 0, 1) * (len(colours) - 1)
    i = np.minimum(np.floor(x).astype(int), len(colours) - 2)
    k = (x - i)[..., None]
    return colours[i] * (1 - k) + colours[i + 1] * k


def stamp(img, cx, cy, mask, colour, alpha=1.0):
    """Blend `colour` through `mask` (h x w, 0..1) centred at (cx, cy), wrapping round the edges."""
    h, w = mask.shape
    ys = (np.arange(h) + int(cy) - h // 2) % SIZE
    xs = (np.arange(w) + int(cx) - w // 2) % SIZE
    region = img[np.ix_(ys, xs)]
    m = (mask * alpha)[..., None]
    img[np.ix_(ys, xs)] = region * (1 - m) + np.array(colour) * m


def disc(radius, squash=1.0):
    r = int(np.ceil(radius)) + 1
    y, x = np.mgrid[-r : r + 1, -r : r + 1]
    d = np.hypot(x, y / squash)
    return np.clip(radius - d + 0.5, 0, 1)


def stroke(length, width, angle):
    """A tapered brush stroke from the centre outwards along `angle`."""
    r = int(length) + 2
    y, x = np.mgrid[-r : r + 1, -r : r + 1].astype(float)
    ux, uy = np.sin(angle), -np.cos(angle)
    along = x * ux + y * uy
    across = np.abs(-x * uy + y * ux)
    taper = width * (1 - np.clip(along / length, 0, 1)) + 0.3
    inside = (along >= 0) & (along <= length)
    return np.where(inside, np.clip(taper - across + 0.5, 0, 1), 0.0)


def grass(rng):
    tone = posterize(fbm(rng, 4) * 0.7 + fbm(rng, 16, 2) * 0.3, 4)
    img = ramp(tone, [(0.25, 0.45, 0.17), (0.31, 0.53, 0.2), (0.36, 0.59, 0.23), (0.42, 0.64, 0.26)])
    # Tufts: a dark blade with a sunlit one beside it, leaning every which way.
    for _ in range(2600):
        x, y = rng.random(2) * SIZE
        lean = rng.normal(0, 0.45)
        length = rng.uniform(6, 12)
        shade = (0.2, 0.38, 0.13) if rng.random() < 0.55 else (0.5, 0.72, 0.3)
        stamp(img, x, y, stroke(length, 1.6, lean), shade, 0.85)
        stamp(img, x + 2, y, stroke(length * 0.8, 1.3, lean + 0.4), (0.47, 0.69, 0.29), 0.7)
    # Clover leaves here and there.
    for _ in range(90):
        x, y = rng.random(2) * SIZE
        for a in (0, 2.1, 4.2):
            stamp(img, x + 3 * np.cos(a), y + 3 * np.sin(a), disc(2.6), (0.3, 0.55, 0.22), 0.9)
    return img


def sand(rng):
    warp = fbm(rng, 4) * 40
    y, x = np.mgrid[0:SIZE, 0:SIZE].astype(float)
    # Wind ripples: wavy crests, a whole number of waves across the tile so it still wraps.
    wave = (y + warp + 9 * np.sin(x * 2 * np.pi * 3 / SIZE)) * 14 / SIZE
    crest = np.abs(np.mod(wave, 1.0) - 0.5) * 2  # 0 at a crest
    tone = posterize(fbm(rng, 4) * 0.8 + fbm(rng, 16, 2) * 0.2, 3)
    img = ramp(tone, [(0.78, 0.55, 0.34), (0.84, 0.62, 0.39), (0.89, 0.69, 0.45)])
    shadow = (crest < 0.13)[..., None]
    lit = ((crest >= 0.13) & (crest < 0.3))[..., None]
    img = np.where(shadow, img * 0.86, np.where(lit, img * 1.06, img))
    for _ in range(500):
        x0, y0 = rng.random(2) * SIZE
        r = rng.uniform(1.0, 2.6)
        stamp(img, x0, y0 + 1, disc(r), (0.6, 0.4, 0.25), 0.6)
        stamp(img, x0, y0, disc(r * 0.8), (0.93, 0.78, 0.56), 0.8)
    return img


def snow(rng):
    tone = posterize(fbm(rng, 4) * 0.75 + fbm(rng, 12, 2) * 0.25, 4)
    img = ramp(tone, [(0.74, 0.8, 0.93), (0.83, 0.88, 0.97), (0.91, 0.94, 0.99), (0.97, 0.98, 1.0)])
    # Soft drifts: curved shadow lines along the noise contours.
    drift = fbm(rng, 6, 3)
    edge = np.abs(np.mod(drift * 7, 1.0) - 0.5) < 0.035
    img = np.where(edge[..., None], img * 0.93, img)
    for _ in range(700):
        x, y = rng.random(2) * SIZE
        if rng.random() < 0.5:
            stamp(img, x, y, disc(rng.uniform(0.7, 1.4)), (1.0, 1.0, 1.0), 1.0)
        else:
            stamp(img, x, y, disc(rng.uniform(0.6, 1.1)), (0.66, 0.74, 0.92), 0.7)
    return img


def dirt(rng):
    tone = posterize(fbm(rng, 4) * 0.7 + fbm(rng, 16, 2) * 0.3, 4)
    img = ramp(tone, [(0.4, 0.28, 0.18), (0.47, 0.33, 0.21), (0.53, 0.38, 0.24), (0.58, 0.43, 0.28)])
    for _ in range(420):
        x, y = rng.random(2) * SIZE
        r = rng.uniform(2.0, 5.5)
        grey = rng.uniform(0.55, 0.75)
        stamp(img, x + 1, y + 1.5, disc(r, 0.8), (0.28, 0.19, 0.12), 0.7)
        stamp(img, x, y, disc(r, 0.8), (grey, grey * 0.9, grey * 0.8), 1.0)
        stamp(img, x - r * 0.3, y - r * 0.3, disc(r * 0.35), (0.88, 0.84, 0.78), 0.7)
    return img


def asphalt(rng):
    tone = posterize(fbm(rng, 3) * 0.8 + fbm(rng, 12, 2) * 0.2, 3)
    img = ramp(tone, [(0.27, 0.28, 0.32), (0.3, 0.31, 0.35), (0.33, 0.34, 0.38)])
    # Chunky aggregate: light and dark specks, big enough to read as cartoon grit.
    for _ in range(2000):
        x, y = rng.random(2) * SIZE
        r = rng.uniform(0.7, 1.5)
        c = (0.4, 0.41, 0.44) if rng.random() < 0.5 else (0.21, 0.22, 0.25)
        stamp(img, x, y, disc(r), c, 0.6)
    # A few hairline cracks: random walks.
    for _ in range(5):
        x, y = rng.random(2) * SIZE
        a = rng.random() * np.pi * 2
        for _ in range(int(rng.uniform(40, 90))):
            a += rng.normal(0, 0.35)
            x, y = x + np.cos(a) * 1.5, y + np.sin(a) * 1.5
            stamp(img, x, y, disc(0.9), (0.15, 0.15, 0.18), 0.9)
    return img


def write_png(path, img):
    rgb = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    raw = b"".join(b"\x00" + rgb[y].tobytes() for y in range(SIZE))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 2, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "static/textures")
    out.mkdir(parents=True, exist_ok=True)
    for seed, fn in enumerate([grass, sand, snow, dirt, asphalt]):
        img = fn(np.random.default_rng(seed + 11))
        write_png(out / f"{fn.__name__}.png", img)
        print(f"{fn.__name__}.png")


if __name__ == "__main__":
    main()
