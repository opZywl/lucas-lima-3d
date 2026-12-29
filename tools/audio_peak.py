import sys

import numpy as np

from audio_breu import formant, throat
from audio_dsp import SR, TAU, band, clock, curve, drift, fade, frames, modes, soften
from audio_effects import burst, grains, join, plate
from audio_hunt import RECIPE, VOWELS, drum, outdoors
from audio_pack import bundle
from audio_score import ROOT

BOOK = ROOT / 'src' / 'hunt' / 'peak' / 'voice.json'
SHUT = [(270, 70, 0), (1050, 160, -16), (2300, 260, -24)]
OPEN = [(720, 90, 0), (1620, 130, -3), (2650, 190, -8), (3700, 280, -13)]


def bleat(rng, index):
    base, seconds, pulse, depth = ((208, 0.95, 8.2, 0.72), (246, 1.05, 9.0, 0.78), (228, 0.55, 8.6, 0.6), (395, 0.62, 10.5, 0.7))[index]
    count = frames(seconds)
    t = clock(count)
    quick = curve([(0, pulse * 0.8), (seconds * 0.4, pulse), (seconds, pulse * 1.18)], count)
    wave = 0.5 + 0.5 * np.sin(TAU * np.cumsum(quick) / SR - 1.2)
    f = curve([(0, base * 0.86), (0.09, base * 1.04), (seconds * 0.5, base), (seconds, base * 0.84)], count, 0.015)
    f = f * (1 + 0.035 * (wave - 0.5) * 2) * (1 + 0.01 * drift(count, rng, 9, 50))
    shake = 1 - depth * np.clip(t / 0.16, 0, 1) * (1 - wave) ** 0.8
    level = np.clip(t / 0.03, 0, 1) * np.clip((seconds - t) / 0.13, 0, 1) ** 0.9 * shake
    voice = throat(f, 0.82, 7600, 0.3, rng)
    lips = np.clip((t - 0.035) / 0.07, 0, 1) * (1 - 0.35 * np.clip((t - seconds + 0.2) / 0.2, 0, 1))
    air = band(rng.standard_normal(count), 900, 6400, 1) * 0.10 * shake
    out = (formant(voice, SHUT) * (1 - lips) * 1.5 + formant(voice + air, OPEN) * lips) * level
    return fade(outdoors(np.pad(soften(out * 1.7, 1.4), (0, frames(0.3))), 0.8, 0.18, 3600, 13), 0.002, 0.15)


def clack(rng, index):
    base = (760, 640)[index]
    hits = ((0, 1.0), (0.034, 0.35)) if index == 0 else ((0, 1.0), (0.022, 0.5), (0.085, 0.18))
    parts = []
    for at, size in hits:
        parts += [(modes(base * np.array([1, 1.74, 2.61, 3.9]) * rng.normal(1, 0.01, 4), [1, 0.7, 0.42, 0.2], [0.05, 0.035, 0.022, 0.012], frames(0.3)), at, size), (burst(rng, 0.03, 700, 8000, 0.0024), at, 1.5 * size)]
    return outdoors(join(0.9, *parts, (drum(150, 74, 0.05, 0.3), 0, 0.75), (plate(rng, 300, 1900, 8, 0.05, 0.2), 0.004, 0.35)), 1.2, 0.4, 3000, 21)


def hiss(rng, seconds, low, high, rise, fall):
    t = clock(frames(seconds))
    return band(rng.standard_normal(len(t)), low, high, 2) * np.clip(t / rise, 0, 1) * np.clip((seconds - t) / fall, 0, 1)


def psst(rng, index):
    long = (0.34, 0.2)[index]
    parts = [(burst(rng, 0.05, 300, 5000, 0.006), 0, 1.0), (hiss(rng, long, 4200, 9800, 0.02, 0.05), 0.022, 1.0), (burst(rng, 0.05, 2600, 9000, 0.007), long + 0.05, 1.3)]
    if index:
        parts += [(burst(rng, 0.05, 300, 5000, 0.006), 0.36, 0.9), (hiss(rng, 0.3, 4200, 9800, 0.02, 0.05), 0.382, 1.1), (burst(rng, 0.05, 2600, 9000, 0.007), 0.73, 1.3)]
    return fade(join(0.62 + index * 0.35, *parts), 0.001, 0.05)


def whisper(rng, index):
    parts, at = [], 0.0
    for k in range((7, 6, 9)[index]):
        long = float(rng.uniform(0.09, 0.19)) * (1.5 if k in (2, 6) else 1)
        count = frames(long)
        t = clock(count)
        air = rng.standard_normal(count)
        shape = VOWELS['aeio'[int(rng.integers(0, 4))]]
        own = formant(air, [(f * 1.12, w * 1.7, g * 0.6) for f, w, g in shape]) * np.sin(np.pi * np.clip(t / long, 0, 1)) ** 0.7
        kind = rng.integers(0, 3)
        first = burst(rng, 0.03, 2500, 9000, 0.005) if kind == 0 else hiss(rng, 0.07, 3800, 9000, 0.015, 0.03) * 0.7 if kind == 1 else burst(rng, 0.03, 700, 3000, 0.007)
        size = float(rng.uniform(0.65, 1.0))
        parts += [(first, at, 0.55 * size), (own, at + 0.03, 1.9 * size)]
        at += long + float(rng.uniform(0.02, 0.07)) + (0.14 if k == 3 else 0)
    return fade(join(at + 0.12, *parts), 0.002, 0.08)


def gasp(rng, index):
    parts = []
    for k, (at, base) in enumerate(((0.0, 240), (0.06, 178), (0.11, 320)) if index == 0 else ((0.0, 196), (0.05, 300), (0.13, 150))):
        t = clock(frames(0.26))
        air = formant(rng.standard_normal(len(t)), VOWELS['a']) * (t / 0.26) ** 1.4 * np.clip((0.26 - t) / 0.03, 0, 1)
        count = frames(0.42)
        s = clock(count)
        f = curve([(0, base * 0.95), (0.08, base * 1.25), (0.42, base * 0.8)], count, 0.02) * (1 + 0.012 * drift(count, rng, 6, 30))
        voice = formant(throat(f, 1.0, 5200, 0.15, rng), VOWELS['o' if k != 1 else 'a']) * np.clip(s / 0.04, 0, 1) * np.clip((0.42 - s) / 0.2, 0, 1)
        parts += [(air, at, 1.3), (voice, at + 0.27, 0.9)]
    return fade(outdoors(np.pad(join(0.9, *parts), (0, frames(0.2))), 0.7, 0.2, 3400, 9), 0.003, 0.15)


def chime(rng, index):
    parts = []
    for at in np.sort(rng.uniform(0, (0.5, 0.8)[index], (6, 9)[index])):
        base = float(rng.choice([1865, 2093, 2489, 2794, 3322]))
        parts.append((modes(base * np.array([1, 2.32, 3.9, 5.7]) * rng.normal(1, 0.004, 4), [1, 0.5, 0.25, 0.12], [0.42, 0.25, 0.14, 0.08], frames(0.8), rng.uniform(0, 1.2, 4)), float(at), float(rng.uniform(0.35, 1.0))))
        parts.append((grains(rng, 0.06, 60, 4000, 11000, 0.03), float(at), 0.25))
    return fade(outdoors(join((1.4, 1.7)[index], *parts), 0.9, 0.12, 6500, 17), 0.0006, 0.3)


VOICE = {'bleat': (bleat, 4, -15), 'clack': (clack, 2, -14), 'psst': (psst, 2, -18), 'whisper': (whisper, 3, -21), 'gasp': (gasp, 2, -17), 'chime': (chime, 2, -19)}

if __name__ == '__main__':
    bundle('peak', {name: VOICE[name] for name in VOICE if not sys.argv[1:] or name in sys.argv[1:]}, BOOK, RECIPE)
