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


def pickup(_rng):
    """Item box: three quick rising blips."""
    out = []
    for freq, dur in [(660, 0.07), (880, 0.07), (1320, 0.2)]:
        out += beep(freq, dur, dur * 0.9, 0.8)
    return normalize(out, 0.45)


def boost(rng):
    """A rocket whoosh: noise opening up through a filter, over a rising roar. 0.5 s."""
    n = int(0.5 * SR)
    y = 0.0
    out = []
    for i in range(n):
        t = i / SR
        env = min(t / 0.02, 1.0) * math.exp(-t * 3.4)
        cut = 400.0 + 5200.0 * min(t / 0.45, 1.0)
        y += (1.0 - math.exp(-TAU * cut / SR)) * (rng.uniform(-1, 1) - y)
        sweep = TAU * (80 * t + 0.5 * 330 * t * t)
        roar = math.sin(sweep) * 0.6 + math.sin(2 * sweep) * 0.25
        out.append((y * 1.5 + roar * 0.7) * env)
    return normalize(soft_clip(out, 1.2), 0.55)


def splat(rng):
    """A wet splat: a falling blip in a short splash of low noise. 0.32 s."""
    n = int(0.32 * SR)
    env = envelope(n, 0.002, 0.11)
    y = 0.0
    out = []
    for i in range(n):
        t = i / SR
        phase = TAU * (110 * t + 90 * (1 - math.exp(-t * 9)) / 9)
        y += (0.22 if t < 0.14 else 0.05) * (rng.uniform(-1, 1) - y)
        out.append((math.sin(phase) * 0.7 + y * 2.2) * env[i])
    return normalize(out, 0.5)


def bubble(_rng):
    """A bubble popping into place: a round rising bloop. 0.28 s."""
    n = int(0.28 * SR)
    env = envelope(n, 0.004, 0.13)
    phase = 0.0
    out = []
    for i in range(n):
        t = i / SR
        phase += TAU * (300 + 950 * min(t / 0.14, 1.0) ** 0.7) / SR
        out.append((math.sin(phase) + 0.25 * math.sin(2 * phase)) * env[i])
    return normalize(out, 0.45)


def boing(_rng):
    """A spring: a twang that wobbles up and down in pitch. 0.45 s."""
    n = int(0.45 * SR)
    phase = 0.0
    out = []
    for i in range(n):
        t = i / SR
        f = 270 + 190 * math.sin(TAU * 11 * t) * math.exp(-t * 3.0) + 130 * math.exp(-t * 9)
        phase += TAU * f / SR
        env = min(t / 0.005, 1.0) * math.exp(-t * 6)
        out.append((math.sin(phase) + 0.3 * math.sin(2 * phase)) * env)
    return normalize(out, 0.5)


def grow(_rng):
    """Giant: a deep rising growl. 0.55 s."""
    n = int(0.55 * SR)
    phase = 0.0
    out = []
    for i in range(n):
        t = i / SR
        phase += TAU * (68 + 100 * min(t / 0.38, 1.0)) / SR
        env = min(t / 0.03, 1.0) * (1.0 if t < 0.36 else math.exp(-(t - 0.36) * 11))
        growl = 0.72 + 0.28 * math.sin(TAU * 29 * t)
        s = math.sin(phase) + 0.4 * math.sin(2 * phase) + 0.2 * math.sin(3 * phase)
        out.append(s * growl * env)
    return normalize(soft_clip(out, 1.4), 0.5)


def horn(_rng):
    """A cartoon double honk. 0.4 s."""

    def honk(freq, dur):
        n = int(dur * SR)
        env = envelope(n, 0.008, dur * 0.9)
        return [
            (math.sin(TAU * freq * i / SR) + 0.5 * math.sin(TAU * 2 * freq * i / SR) + 0.22 * math.sin(TAU * 3 * freq * i / SR)) * env[i]
            for i in range(n)
        ]

    first = honk(392, 0.15)
    second = honk(523, 0.2)
    return normalize(soft_clip(first + [0.0] * int(0.05 * SR) + second, 1.3), 0.5)


def reel(_rng):
    """A plunger on a rubber band: a zip up, then a twang. 0.42 s."""
    n = int(0.42 * SR)
    phase = 0.0
    out = []
    for i in range(n):
        t = i / SR
        if t < 0.15:
            f = 300 + 2200 * (t / 0.15) ** 1.5
            env = min(t / 0.005, 1.0) * (1.0 - 0.2 * t / 0.15)
        else:
            u = t - 0.15
            f = 240 + 90 * math.sin(TAU * 14 * u) * math.exp(-u * 6)
            env = math.exp(-u * 7.5)
        phase += TAU * f / SR
        out.append(math.sin(phase) * env)
    return normalize(out, 0.45)


SOUNDS = {
    "engine": engine,
    "rumble": rumble,
    "impact": impact,
    "light": light,
    "lap": lap,
    "pickup": pickup,
    "boost": boost,
    "splat": splat,
    "bubble": bubble,
    "boing": boing,
    "grow": grow,
    "horn": horn,
    "reel": reel,
}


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
