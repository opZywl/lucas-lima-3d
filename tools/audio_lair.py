import sys

import numpy as np
from scipy import signal

import audio_pack
from audio_breu import RECIPE, formant, throat
from audio_dsp import SR, TAU, band, clock, curve, db, drift, fade, frames, low, noise, room, tone
from audio_effects import burst, grains, join
from audio_score import ROOT

BOOK = ROOT / 'src' / 'lair' / 'voice.json'
SHUT = [(118, 46, 0), (300, 80, -7), (860, 180, -20)]
OPEN = [(240, 70, 0), (520, 110, -4), (1250, 220, -13), (2300, 400, -22)]


def cave(x, seed, ring, much, tail, dark=2600):
    out = np.concatenate([x, np.zeros(frames(tail))])
    space = signal.fftconvolve(out, room(np.random.default_rng(seed), ring=ring, early=0.6, dark=dark)[0])[:len(out)]
    return out + space * much


def howl(rng, path, wide, level):
    count = len(path)
    veil = low(rng.standard_normal(count), wide, 2) + 1j * low(rng.standard_normal(count), wide, 2)
    veil /= np.sqrt(np.mean(np.abs(veil) ** 2))
    return np.real(veil * np.exp(1j * TAU * np.cumsum(path) / SR)) * level


def gale(rng, index):
    seconds = 6.6
    count = frames(seconds)
    t = clock(count)
    sway = 1 + 0.10 * drift(count, rng, 0.15, 0.8) + 0.02 * drift(count, rng, 2, 5)
    base = np.interp(t, [0, 1.6, 3.4, 5.0, seconds], ([205, 262, 318, 246, 214], [232, 208, 276, 330, 238])[index]) * sway
    swell = np.clip(0.55 + 0.45 * np.interp(t, [0, 2.0, 3.6, 5.2, seconds], ([0.1, 0.7, 1.0, 0.5, 0.2], [0.3, 0.2, 0.8, 1.0, 0.3])[index]) + 0.16 * drift(count, rng, 0.3, 2.5), 0.1, 1.4)
    voice = howl(rng, base, 9, 0.9) + howl(rng, base * 1.52, 14, 0.42) + howl(rng, base * 2.98, 30, 0.13)
    deep = noise(count, rng, -6, 45, 260) * 0.42
    hiss = noise(count, rng, -3, 700, 5200) * 0.075 * swell
    out = voice * swell + deep * (0.6 + 0.4 * swell) + hiss
    return cave(fade(out, 1.7, 1.9), 5, 2.2, 0.34, 0.0, 3000)


def slumber(rng, index):
    seconds = 4.9
    count = frames(seconds)
    t = clock(count)
    rise = np.interp(t, [0, 0.25, 1.35, 1.75], [0, 0.55, 1, 0]) ** 1.4
    fall = np.interp(t, [2.0, 2.35, 3.1, 4.8], [0, 1, 0.62, 0]) ** 1.5
    air = noise(count, rng, -4, 60, 3600)
    flutter = 0.62 + 0.38 * np.sin(TAU * np.cumsum(np.interp(t, [0, 1.6], ([17, 23], [15, 20])[index])) / SR)
    growl = throat(np.interp(t, [0, 1.7, 2.0, 4.8], ([41, 47, 44, 34], [38, 45, 42, 32])[index]) * (1 + 0.02 * drift(count, rng, 1, 6)), 1.1, 1300, 0.5, rng)
    growl /= np.abs(growl).max()
    draw = formant(air * 0.9 + growl * 0.55, SHUT) * rise * flutter
    give = formant(air * 1.2 + growl * 0.42 * np.interp(t, [2.0, 3.4], [1, 0.3]), OPEN) * fall
    whistle = howl(rng, np.interp(t, [2.1, 4.6], ([610, 430], [540, 402])[index]), 20, 0.05) * fall
    out = tone(draw * 1.1 + give * 1.35 + whistle, ('low', 90, 5))
    return cave(fade(out, 0.02, 0.2), 9, 1.9, 0.5, 0.9, 1800)


def crack(rng, index):
    seconds = (0.5, 0.42, 0.62)[index]
    count = frames(seconds)
    t = clock(count)
    top, end = ((3400, 170), (2700, 230), (4200, 120))[index]
    path = end + (top - end) * np.exp(-t / (0.030, 0.022, 0.042)[index])
    ping = np.sin(TAU * np.cumsum(path) / SR) * np.exp(-t / (0.12, 0.09, 0.17)[index]) * np.clip(t / 0.0006, 0, 1)
    snap = burst(rng, 0.09, 900, 9000, 0.012)
    split = grains(rng, 0.34, 46, 1500, 8000, 0.16, 1.0, (0.0005, 0.003))
    boom = np.sin(TAU * np.cumsum(np.interp(t, [0, seconds], [92, 47])) / SR) * np.exp(-t / 0.2)
    out = join(seconds, (ping, 0, 0.62), (snap, 0, 0.8), (split, 0.02, 0.42), (boom, 0.004, 0.5))
    return cave(out, 13 + index, 1.7, 0.55, 1.0, 3800)


def plink(rng, index):
    count = frames(0.16)
    t = clock(count)
    start, end = ((760, 1330), (980, 1760), (640, 1040))[index]
    drop = np.sin(TAU * np.cumsum(curve([(0, start), (0.05, end), (0.16, end * 1.06)], count)) / SR) * np.exp(-t / 0.034) * np.clip(t / 0.001, 0, 1)
    out = join(0.62, (drop, 0, 1.0), (drop, 0.17, 0.30), (drop, 0.335, 0.13), (burst(rng, 0.02, 2500, 8000, 0.004), 0, 0.14))
    return cave(out, 21, 1.8, 0.42, 0.45, 4200)


def rush(rng, index):
    seconds = 1.8
    count = frames(seconds)
    t = clock(count)
    slip = noise(count, rng, -3, 380, 7000) * (0.75 + 0.25 * drift(count, rng, 3, 14))
    deep = noise(count, rng, -5, 38, 210) * (0.8 + 0.2 * drift(count, rng, 4, 11))
    chatter = band(rng.standard_normal(count), 900, 2400, 2) * np.clip(drift(count, rng, 9, 24), 0, 2) * 0.2
    whistle = howl(rng, np.interp(t, [0, seconds], ([520, 560], [570, 505])[index]), 60, 0.12)
    return fade(slip * 0.42 + deep * 0.85 + chatter + whistle, 0.45, 0.55)


def flump(rng, index):
    count = frames(0.9)
    t = clock(count)
    thud = np.sin(TAU * np.cumsum(np.interp(t, [0, 0.12, 0.9], [96, 52, 40])) / SR) * np.exp(-t / 0.13) * np.clip(t / 0.004, 0, 1)
    powder = band(rng.standard_normal(count), 260, 3400, 1) * np.exp(-t / 0.2) * np.clip(t / 0.02, 0, 1)
    crunch = grains(rng, 0.5, 90, 1200, 6500, 0.22, 0.9, (0.0008, 0.004))
    return fade(join(0.95, (thud, 0, 0.9), (powder, 0.01, 0.5), (crunch, 0.03, 0.34)), 0.001, 0.2)


VOICE = {'gale': (gale, 2, -20), 'slumber': (slumber, 2, -18), 'crack': (crack, 3, -17), 'plink': (plink, 3, -22), 'rush': (rush, 2, -18), 'flump': (flump, 1, -15)}

if __name__ == '__main__':
    audio_pack.bundle('lair', VOICE, BOOK, [part if part != '46k' else '40k' for part in RECIPE])
