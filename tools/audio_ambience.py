import time

import numpy as np
from scipy import fft

from audio_dsp import SR, TAU, band, circular, clock, convolve, db, drift, fade, frames, high, hz, lay, limit, loudness, modes, pan, room, save, true_peak
from audio_score import STEMS

LEVEL, STILL = -22.0, -25.0


def layer(count, rng, lo, hi, slope=-3.0, shared=0.25, steep=1.6):
    freqs = np.maximum(fft.rfftfreq(count, 1 / SR), 1e-3)
    weight = freqs ** (slope / 6.0206) / np.sqrt(1 + (lo / freqs) ** (2 * steep)) / np.sqrt(1 + (freqs / hi) ** (2 * steep))
    grain = lambda: rng.standard_normal(len(freqs)) + 1j * rng.standard_normal(len(freqs))
    common = grain()
    out = np.empty((2, count), dtype=np.float32)
    for channel in range(2):
        spectrum = (np.sqrt(shared) * common + np.sqrt(1 - shared) * grain()) * weight
        spectrum[0] = 0
        out[channel] = fft.irfft(spectrum, count)
    return out / np.sqrt(np.mean(out ** 2))


def breath(count, rng, slowest, fastest, depth):
    return db(np.clip(drift(count, rng, slowest, fastest), -2.2, 2.2) * depth)


def bump(count, center, rise, fall):
    t = clock(count)
    span = count / SR
    away = (t - center + span / 2) % span - span / 2
    return np.where(away < 0, np.exp(-(away / rise) ** 2), np.exp(-(away / fall) ** 2))


def gust(count, rng, centers, control, width, q):
    out = np.zeros((2, count))
    for index, f in enumerate(centers):
        weight = np.exp(-((control - index / (len(centers) - 1)) / width) ** 2)
        out += layer(count, rng, f * (1 - 0.5 / q), f * (1 + 0.5 / q), 0, 0.4, 8) * weight
    return out


def city(count, rng):
    seconds = count / SR
    out = layer(count, rng, 34, 130, -5, 0.6) * breath(count, rng, 1 / seconds, 0.2, 1.6) * 0.62
    out += layer(count, rng, 120, 800, -7, 0.3) * breath(count, rng, 1 / seconds, 0.25, 1.8) * 0.50
    hush = layer(count, rng, 320, 2100, -5, 0.1)
    for center, rise, fall, size, start, end in ((3.6, 1.9, 2.4, .55, -.7, .5), (9.2, 1.2, 1.7, .34, .8, -.2), (14.0, 2.4, 2.1, .62, .5, -.8), (20.6, 1.6, 2.6, .42, -.3, .7)):
        shape = bump(count, center, rise, fall) * size
        t = clock(count)
        lean = np.clip(start + (end - start) * ((t - center + seconds / 2) % seconds - seconds / 2 + 3) / 6, -1, 1)
        out[0] += hush[0] * shape * (1 - 0.6 * lean) * 0.55
        out[1] += hush[1] * shape * (1 + 0.6 * lean) * 0.55
    out += layer(count, rng, 1500, 7500, -7, 0.05) * breath(count, rng, 1 / seconds, 0.4, 1.4) * 0.075
    t = clock(count)
    for f, size in ((120, .050), (240, .030), (360, .014), (180.4, .016), (480, .006)):
        exact = round(f * seconds) / seconds
        out += np.stack([np.sin(TAU * exact * t), np.sin(TAU * exact * t + 0.5)]) * size
    return out


def crackle(count, rng, rate, bright=1.0):
    out = np.zeros((2, count))
    for _ in range(int(rng.poisson(rate * count / SR))):
        size = float(np.clip(rng.lognormal(-1.6, 0.85), 0.03, 1.6))
        length = frames(0.05)
        t = clock(length)
        clip = band(rng.standard_normal(length), 1100, 6500 * bright, 1) * np.exp(-t / rng.uniform(0.0006, 0.003))
        if rng.random() < 0.3:
            clip += modes([rng.uniform(420, 1300), rng.uniform(1400, 2600)], [0.6, 0.3], [0.02, 0.012], length)
        lay(out, fade(clip, 0.0002, 0.01) * size, rng.uniform(0, count / SR), 1, rng.uniform(-0.45, 0.2))
    return out


def snow(count, rng):
    seconds = count / SR
    control = np.clip(0.45 + 0.23 * drift(count, rng, 1 / seconds, 0.16), 0, 1)
    out = layer(count, rng, 70, 420, -5, 0.35) * db((control - 0.5) * 15) * 0.8
    out += layer(count, rng, 300, 2400, -6, 0.2) * db((control - 0.5) * 19) * 0.42
    out += gust(count, rng, [330, 392, 466, 554, 659, 784], control, 0.20, 9) * db((control - 0.6) * 14) * 0.20
    out += layer(count, rng, 2600, 8500, -5, 0.05) * db((control - 0.5) * 12) * 0.055
    fire = layer(count, rng, 45, 260, -5, 0.8) * breath(count, rng, 1.2, 7, 2.6) * 0.10
    return out + fire + crackle(count, rng, 5.5) * 0.85


def sea(count, rng):
    seconds = count / SR
    t = clock(count)
    out = layer(count, rng, 45, 900, -5, 0.3) * breath(count, rng, 1 / seconds, 0.3, 1.3) * 0.30
    out += layer(count, rng, 700, 5200, -5, 0.1) * breath(count, rng, 1 / seconds, 0.5, 1.3) * 0.10
    deep, body, crash, wash, fizz = (layer(count, rng, *shape) for shape in ((30, 150, -4, .6), (110, 620, -4, .35), (260, 2600, -4.5, .25), (900, 6200, -4, .12), (3200, 11000, -2, .05)))
    away = lambda center: (t - center + seconds / 2) % seconds - seconds / 2
    for center, size, side in ((5.4, 1.0, -.35), (15.2, .72, .4), (24.6, .88, -.05)):
        x = away(center)
        rise = lambda length, power: np.clip(1 + x / length, 0, 1) ** power * (x < 0)
        fall = lambda length, power, hold=0: np.exp(-(np.maximum(0, x - hold) / length) ** power) * (x >= 0)
        parts = (
            (deep, 0.62, rise(4.2, 2.2) + fall(1.7, 1.2)),
            (body, 0.62, rise(2.4, 2.6) + fall(1.5, 1.1)),
            (crash, 0.80, rise(0.75, 2.2) + fall(1.25, 1.0, 0.15)),
            (wash, 0.46, np.clip((x + 0.25) / 0.9, 0, 1) ** 1.5 * np.exp(-(np.maximum(0, x - 0.9) / 2.7) ** 1.25)),
            (fizz, 0.13, np.clip((x - 0.5) / 1.7, 0, 1) ** 1.3 * np.exp(-(np.maximum(0, x - 2.3) / 2.6) ** 1.4))
        )
        for source, level, shape in parts:
            lean = side * np.clip(1 - x / 6, 0.2, 1)
            out[0] += source[0] * shape * level * size * (1 - 0.45 * lean)
            out[1] += source[1] * shape * level * size * (1 + 0.45 * lean)
    out += layer(count, rng, 1800, 6800, -3, 0.0) * breath(count, rng, 0.2, 2.2, 3.2) * 0.022
    return out


def bubbles(count, rng, rate, lo, hi, size):
    out = np.zeros((2, count))
    for _ in range(int(rate * count / SR)):
        f = float(np.exp(rng.uniform(np.log(lo), np.log(hi))))
        ring = float(np.clip(9.0 / f * rng.uniform(0.7, 1.8), 0.006, 0.05))
        length = frames(ring * 1.5)
        t = clock(length)
        clip = np.sin(TAU * f * (t + rng.uniform(0.6, 3.2) * t * t)) * np.exp(-6.9 * t / ring)
        lay(out, clip * min(1.5, float(rng.lognormal(-0.6, 0.55))) * size * (600 / f) ** 0.4, rng.uniform(0, count / SR), 1, rng.uniform(-0.9, 0.9))
    return out


def cricket(count, rng, carrier, period, pulses, rate, where, size, glass=0.0):
    seconds = count / SR
    out = np.zeros(count)
    chirps = int(round(seconds / period))
    for index in range(chirps):
        start = (index + rng.normal(0, 0.04)) * seconds / chirps
        if rng.random() < 0.12:
            continue
        for pulse in range(pulses):
            length = frames(glass * 5 or 0.62 / rate)
            t = clock(length)
            if glass:
                clip = fade((np.sin(TAU * carrier * t) + 0.35 * np.sin(TAU * 1.0024 * carrier * t) + 0.14 * np.sin(TAU * 2.756 * carrier * t)) * np.exp(-t / glass), 0.002, 0.01)
            else:
                f = carrier * (1 + 0.012 * np.sin(np.pi * t / t[-1]))
                clip = (np.sin(TAU * f * t) + 0.12 * np.sin(TAU * 2 * f * t)) * np.sin(np.pi * t / t[-1]) ** 0.8
            lay(out, clip * (0.65 + 0.35 * pulse / pulses), start + pulse / rate, size)
    return pan(out, where)


def forest(count, rng):
    seconds = count / SR
    out = layer(count, rng, 90, 420, -4, 0.45) * breath(count, rng, 1 / seconds, 0.4, 1.0) * 0.30
    out += layer(count, rng, 380, 2200, -5, 0.2) * breath(count, rng, 0.4, 6, 1.4) * 0.30
    out += layer(count, rng, 2200, 7000, -6, 0.08) * breath(count, rng, 0.3, 5, 1.2) * 0.065
    out += bubbles(count, rng, 120, 300, 2300, 0.62)
    out += layer(count, rng, 1500, 6500, -4, 0.0) * db(np.clip(drift(count, rng, 1 / seconds, 0.4), -1, 2) * 5) * 0.030
    insects = cricket(count, rng, 4350, 0.93, 4, 31, -.7, .085) + cricket(count, rng, 4810, 1.31, 3, 27, .75, .070)
    haze = layer(count, rng, 5600, 7600, 0, 0.0, 10) * (0.55 + 0.45 * np.sin(TAU * round(47 * seconds) / seconds * clock(count))) * breath(count, rng, 1 / seconds, 0.2, 3.0) * 0.022
    return out + insects + haze


def shimmer(count, rng, pitches, centers):
    seconds, t = count / SR, clock(count)
    out = np.zeros((2, count))
    tide = sum(bump(count, center, 3.4, 4.6) for center in centers)
    for index, pitch in enumerate(pitches):
        f = round(float(hz(pitch)) * seconds) / seconds
        for channel in range(2):
            glint = np.clip(drift(count, rng, 0.15, 1.1), 0, 2.2) ** 1.6
            out[channel] += np.sin(TAU * (f + channel / seconds) * t + rng.uniform(0, TAU)) * glint * 0.84 ** index
    return out * tide


def lake(count, rng):
    seconds = count / SR
    sway = np.clip(0.5 + 0.28 * drift(count, rng, 1 / seconds, 0.12), 0, 1)
    out = layer(count, rng, 110, 300, -4, 0.4) * breath(count, rng, 1 / seconds, 0.2, 1.8) * 0.22
    out += gust(count, rng, (250, 330, 430, 560, 730), sway, 0.30, 3.0) * breath(count, rng, 1 / seconds, 0.3, 3.0) * 0.10
    out += bubbles(count, rng, 4.0, 380, 1300, 0.22)
    far = np.zeros((2, count))
    for at, pitch, where, size in ((1.7, 'E6', -.5, .30), (4.4, 'A5', .6, .42), (5.1, 'D6', .5, .22), (9.8, 'F#6', -.7, .26), (13.2, 'B5', .1, .40), (17.6, 'E6', .7, .24), (18.15, 'A6', .6, .16), (22.9, 'D6', -.3, .36), (27.3, 'A5', -.8, .34)):
        t = clock(frames(0.30))
        path = float(hz(pitch)) * (1 - 0.20 * np.exp(-t / 0.012))
        lay(far, fade(np.sin(TAU * np.cumsum(path) / SR) * np.exp(-t / 0.045), 0.0015, 0.05) * size, at, 1, where)
    far += cricket(count, rng, float(hz('F#7')), 1.88, 3, 9.0, -.65, .050, 0.030)
    far += cricket(count, rng, float(hz('B7')), 2.73, 4, 11.5, .70, .034, 0.024)
    far += cricket(count, rng, float(hz('A7')), 4.29, 2, 6.5, .10, .030, 0.034)
    far += shimmer(count, rng, ('A5', 'D6', 'E6', 'A6', 'B6', 'E7'), (8.5, 23.0)) * 0.024
    return out + far * 0.95 + convolve(far, room(rng, ring=3.0, bass=0.9, air=0.4, predelay=0.03, early=0.25, dark=4600)) * 0.85


def tunnel(count, rng):
    seconds = count / SR
    out = layer(count, rng, 30, 240, -6, 0.5) * breath(count, rng, 1 / seconds, 0.3, 1.2) * 0.55
    for f, size in ((52, .5), (78, .42), (104, .45), (131, .34), (157, .28), (210, .30), (262, .26), (330, .20), (415, .13), (523, .08)):
        out += layer(count, rng, f * 0.985, f * 1.015, 0, 0.2, 10) * breath(count, rng, 1 / seconds, 0.5, 2.0) * size
    out += layer(count, rng, 260, 1500, -6, 0.15) * breath(count, rng, 1 / seconds, 0.35, 2.0) * 0.16
    drips = np.zeros((2, count))
    for at, f, where, size in ((3.1, 1240, -.4, .5), (8.7, 930, .5, .36), (14.6, 1510, .1, .42)):
        length = frames(0.12)
        t = clock(length)
        lay(drips, np.sin(TAU * f * (t + 2.4 * t * t)) * np.exp(-t / 0.018) * size, at, 1, where)
    return out + convolve(drips, room(rng, ring=3.4, bass=1.3, air=0.3, early=0.5, dark=3800)) * 0.30 + drips * 0.05


PLACES = {'lucas': (city, 26, 41), 'natal': (snow, 28, 42), 'praia': (sea, 30, 43), 'serra': (forest, 28, 44), 'mistico': (lake, 30, 46), 'tunnel': (tunnel, 20, 45)}


def main(names):
    STEMS.mkdir(parents=True, exist_ok=True)
    for name in names or PLACES:
        make, seconds, seed = PLACES[name]
        start = time.time()
        out = make(seconds * SR, np.random.default_rng(seed))
        out = circular(lambda x: high(x, 42, 2), out - out.mean(axis=1, keepdims=True))
        out *= db((STILL if name == 'mistico' else LEVEL) - loudness(out))
        wide = np.concatenate([out[:, -SR:], out, out[:, :SR]], axis=1)
        out = limit(wide, -3.0)[:, SR:-SR]
        save(STEMS / f'air-{name}.wav', out)
        print(f'air-{name}: {seconds}s  {loudness(out):.1f} LUFS  pico {true_peak(out):.1f}  em {time.time() - start:.1f}s')
