"""Synthesizes the game's sound effects as 16-bit mono WAVs (stdlib only).

Usage: python3 tools/gen_sfx.py <out_dir>
Deterministic: the same script always writes the same files.

engine.wav and rumble.wav are seamless loops: every partial completes whole cycles in the file, and
noise is filtered round the loop twice so the filter state at the end matches the start. audio.ts plays
engine.wav at pitch rpm / 6000 (the rpm it is synthesized at).
"""

import math
import random
import struct
import sys
import wave
from pathlib import Path

SR = 44100
TAU = math.tau


def lowpass_loop(signal, cutoff):
    """One-pole low-pass run round the loop twice, keeping the second pass, so the ends join."""
    a = 1.0 - math.exp(-TAU * cutoff / SR)
    y = 0.0
    out = []
    for p in range(2):
        for x in signal:
            y += a * (x - y)
            if p:
                out.append(y)
    return out


def envelope(n, attack, decay):
    a = max(int(attack * SR), 1)
    return [i / a if i < a else math.exp(-6.9 * ((i - a) / SR) / decay) for i in range(n)]


def normalize(signal, peak=0.9):
    top = max(abs(s) for s in signal) or 1.0
    return [s * peak / top for s in signal]


def soft_clip(signal, drive):
    return [math.tanh(s * drive) for s in signal]


def engine(rng):
    """A V6 at 6000 rpm: firing at 300 Hz with half-order growl, a whine and exhaust hiss. 0.5 s loop."""
    dur = 0.5
    n = int(dur * SR)
    partials = [(150, 0.5), (300, 1.0), (450, 0.3), (600, 0.45), (900, 0.18), (1200, 0.1), (1500, 0.04)]
    phases = [rng.uniform(0, TAU) for _ in partials]
    hiss = lowpass_loop([rng.uniform(-1, 1) for _ in range(n)], 1400.0)
    out = []
    for i in range(n):
        t = i / SR
        s = sum(a * math.sin(TAU * f * t + p) for (f, a), p in zip(partials, phases))
        s *= 1.0 + 0.25 * math.sin(TAU * 100 * t)  # crank rotation, 100 rev/s
        out.append(s * 0.35 + hiss[i] * 0.3)
    return normalize(soft_clip(normalize(out), 1.1), 0.5)


def rumble(rng):
    """Kerb and gravel rumble: a 40 Hz buzz in filtered noise. 0.5 s loop."""
    n = int(0.5 * SR)
    grit = lowpass_loop([rng.uniform(-1, 1) for _ in range(n)], 600.0)
    out = []
    for i in range(n):
        t = i / SR
        buzz = math.copysign(abs(math.sin(TAU * 40 * t)) ** 0.4, math.sin(TAU * 40 * t))
        out.append(buzz * 0.6 + grit[i] * 3.0)
    return normalize(out, 0.5)


def impact(rng):
    """A carbon-fibre crunch: low thump, a cracking burst and some rattle."""
    n = int(0.6 * SR)
    env_thump = envelope(n, 0.002, 0.18)
    env_crack = envelope(n, 0.001, 0.08)
    env_rattle = envelope(n, 0.02, 0.4)
    y = 0.0
    out = []
    for i in range(n):
        t = i / SR
        thump = math.sin(TAU * (90 - 50 * min(t / 0.15, 1.0)) * t) * env_thump[i]
        x = rng.uniform(-1, 1)
        y += 0.35 * (x - y)
        crack = (x - y) * env_crack[i]
        rattle = rng.uniform(-1, 1) * env_rattle[i] * 0.15 * (1 if (i // 400) % 3 == 0 else 0.3)
        out.append(thump + crack * 0.8 + rattle)
    return normalize(soft_clip(out, 1.5), 0.6)


def beep(freq, dur, decay, amp=1.0):
    n = int(dur * SR)
    env = envelope(n, 0.004, decay)
    return [amp * env[i] * (math.sin(TAU * freq * i / SR) + 0.2 * math.sin(TAU * 2 * freq * i / SR)) for i in range(n)]


def light(_rng):
    """Start light: a short electronic tone."""
    return normalize(beep(660, 0.3, 0.25), 0.4)


def lap(_rng):
    """Lap chime: two rising notes."""
    a = beep(880, 0.5, 0.35)
    b = [0.0] * int(0.09 * SR) + beep(1320, 0.41, 0.3)
    return normalize([x + y for x, y in zip(a, b)], 0.4)


SOUNDS = {"engine": engine, "rumble": rumble, "impact": impact, "light": light, "lap": lap}


def write(path, samples):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1.0, min(1.0, s)) * 32767)) for s in samples))


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "static/sfx")
    out.mkdir(parents=True, exist_ok=True)
    for name, make in SOUNDS.items():
        samples = make(random.Random(name))
        write(out / f"{name}.wav", samples)
        print(f"{name}.wav  {len(samples) / SR:.2f} s")


if __name__ == "__main__":
    main()
