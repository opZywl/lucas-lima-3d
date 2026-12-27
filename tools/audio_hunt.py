import sys

import numpy as np
from scipy import signal

from audio_breu import formant, throat
from audio_dsp import SR, TAU, band, clock, curve, drift, fade, frames, low, modes, noise, room, soften
from audio_effects import blank, burst, grains, join, plate
from audio_pack import bundle
from audio_score import ROOT

BOOK = ROOT / 'src' / 'hunt' / 'voice.json'
RECIPE = ['-c:a', 'aac', '-b:a', '46k', '-ar', '32000', '-cutoff', '14000']
VOWELS = {
    'a': [(700, 90, 0), (1120, 110, -4), (2450, 180, -14), (3300, 260, -20)],
    'e': [(480, 80, 0), (1750, 130, -8), (2480, 190, -13), (3350, 260, -20)],
    'i': [(300, 70, 0), (2100, 150, -14), (2850, 210, -16), (3500, 280, -22)],
    'o': [(500, 80, 0), (860, 100, -4), (2350, 180, -20), (3200, 260, -26)]
}


def outdoors(x, ring=0.9, level=0.2, dark=3800, seed=5):
    space = signal.fftconvolve(x, room(np.random.default_rng(seed), ring=ring, early=0.5, dark=dark)[0])[:len(x)]
    return x + space * level


def string(base, seconds, ring, drop=0.2):
    t = clock(frames(seconds))
    out = np.zeros(len(t))
    for k in range(1, 17):
        f = base * k * np.sqrt(1 + 0.0007 * k * k) * (1 + drop * np.exp(-t / 0.022))
        out += np.sin(TAU * np.cumsum(f) / SR + 0.7 * k) * k ** -0.75 * abs(np.sin(k * np.pi * 0.23)) * np.exp(-t / (ring / k ** 0.6))
    return out


def drum(start, end, ring, seconds):
    t = clock(frames(seconds))
    f = end + (start - end) * np.exp(-t / 0.03)
    return np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / ring) * np.clip(t / 0.001, 0, 1)


def rush(rng, seconds, lo, hi, rise, fall):
    t = clock(frames(seconds))
    return noise(len(t), rng, -2, lo, hi) * np.clip(t / rise, 0, 1) ** 1.6 * np.exp(-np.maximum(0, t - rise) / fall)


def slips(rng, seconds, pace, spots, shaky=0.25):
    count = frames(seconds)
    rate = curve(pace, count, 0.04) * (1 + shaky * drift(count, rng, 3, 14))
    phase = np.cumsum(np.maximum(rate, 4)) / SR
    hits = np.flatnonzero(np.diff(np.floor(phase), prepend=0) > 0)
    out = np.zeros(count)
    out[hits] = rng.uniform(0.5, 1.2, len(hits))
    grip = signal.lfilter([1], [1, -0.93], out)
    return formant(grip, spots)


def shot(rng, index):
    base = (82, 94, 74)[index]
    twang = soften(string(base, 0.9, (0.34, 0.28, 0.40)[index]) * 0.9, 1.5)
    arm = plate(rng, (150, 176, 132)[index], 2600, 18, 0.13, 0.4, 0.5, 0.45)
    out = join(1.05, (twang, 0.012, 0.8), (drum(170, 52, 0.10, 0.5), 0, 1.6), (arm, 0.004, 0.9), (burst(rng, 0.06, 500, 6500, 0.006), 0, 1.6), (rush(rng, 0.6, 500, 5200, 0.07, 0.13), 0.03, 0.55), (plate(rng, 260, 2400, 10, 0.07, 0.2), 0.085, 0.35))
    return outdoors(out, 0.8, 0.22)


def net(rng, index):
    seconds = (0.95, 1.1)[index]
    t = clock(frames(seconds))
    beat = np.interp(t, [0, seconds], ((21, 12), (17, 10))[index])
    flap = 0.45 + 0.55 * np.clip(np.sin(TAU * np.cumsum(beat) / SR), -0.6, 1)
    cloth = rush(rng, seconds, 260, 4200, 0.09, (0.30, 0.38)[index]) * flap
    knots = grains(rng, seconds * 0.8, 26, 700, 2600, 0.5, 0.5, (0.004, 0.010))
    return join(seconds + 0.05, (cloth, 0, 1.0), (string((150, 134)[index], 0.4, 0.12), 0, 0.22), (knots, 0.05, 0.14), (rush(rng, 0.5, 90, 420, 0.05, 0.12), 0.01, 0.6))


def snare(rng, index):
    rope = slips(rng, 0.42, [(0, 120), (0.42, (58, 44)[index])], [(620, 160, 0), (1480, 260, -6), (2700, 420, -12)])
    fall = drum(140, 58, 0.09, 0.4)
    return join(0.75, (fall, 0, 1.4), (burst(rng, 0.3, 160, 1500, 0.05, 0.003, 1), 0, 0.9), (grains(rng, 0.45, 110, 900, 5200, 0.16), 0.01, 0.16), (rope, 0.06, 1.5), (plate(rng, 190, 1800, 10, 0.06, 0.2), 0.02, 0.4))


def bell(rng, index):
    ratios = np.array([0.5, 1, 1.196, 1.506, 2.0, 2.514, 2.662, 3.011, 4.166, 5.433])
    amps = np.array([.32, .55, .5, .22, 1, .3, .28, .42, .24, .12])
    rings = np.array([1.9, 1.5, 1.3, 1.0, 1.1, .65, .6, .55, .35, .22])
    beats = ([0, 0.25, 0.51, 1.12, 1.38, 1.62], [0, 0.22, 0.45, 0.67, 0.92, 1.18, 1.46])[index]
    parts = []
    for beat in beats:
        size = rng.uniform(0.78, 1)
        parts.append((modes(806 * ratios * rng.normal(1, 0.0015, 10), amps * size, rings, frames(1.5), rng.uniform(0, 1.2, 10)), beat, 1.0))
        parts.append((modes(809.6 * ratios[:5], amps[:5] * size * 0.5, rings[:5], frames(1.5)), beat, 1.0))
        parts.append((burst(rng, 0.04, 1500, 11000, 0.0035), beat, 0.9 * size))
    return fade(outdoors(join(beats[-1] + 1.4, *parts), 1.0, 0.10, 6000), 0.0005, 0.6)


def bugle(rng, index):
    seconds = (1.9, 1.7)[index]
    count = frames(seconds)
    t = clock(count)
    line = ([(0, 88), (0.12, 116), (1.5, 117), (1.9, 104)], [(0, 88), (0.1, 117), (0.52, 117), (0.60, 156), (1.4, 155), (1.7, 140)])[index]
    f = curve(line, count, 0.025) * (1 + 0.006 * np.sin(TAU * 5.1 * t) * np.clip(t - 0.5, 0, 1)) * (1 + 0.004 * drift(count, rng, 4, 18))
    level = np.clip(t / 0.09, 0, 1) ** 1.2 * np.clip((seconds - t) / 0.22, 0, 1)
    dull, keen = throat(f, 1.7, 2600), throat(f, 0.85, 5200)
    lift = np.clip(level * 1.1 - 0.35 + 0.12 * drift(count, rng, 2, 8), 0, 1)
    voice = soften((dull * (1 - lift * 0.55) + keen * lift * 0.45) * 0.8, 1.4)
    breath = band(rng.standard_normal(count), 500, 3400, 1) * 0.05
    out = formant(voice + breath, [(330, 160, 0), (760, 240, -4), (1500, 420, -10), (2600, 700, -16)]) * level
    return fade(outdoors(np.pad(out, (0, frames(0.5))), 1.7, 0.42, 2800, 11), 0.004, 0.3)


def shout(rng, index):
    first, last, seconds, line = (
        ('e', 'i', 0.46, [(0, 150), (0.10, 214), (0.24, 222), (0.46, 150)]),
        ('o', 'a', 0.62, [(0, 118), (0.16, 142), (0.34, 206), (0.62, 128)]),
        ('o', 'o', 0.40, [(0, 176), (0.08, 192), (0.40, 104)]),
        ('a', 'e', 0.56, [(0, 132), (0.12, 236), (0.30, 224), (0.56, 160)])
    )[index]
    count = frames(seconds)
    t = clock(count)
    f = curve(line, count, 0.02) * (1 + 0.012 * drift(count, rng, 8, 40))
    level = np.clip((t - 0.02) / 0.035, 0, 1) * np.clip((seconds - t) / 0.12, 0, 1) ** 0.8
    voice = throat(f, 0.95, 5600, 0.22, rng)
    air = band(rng.standard_normal(count), 700, 5200, 1) * (np.exp(-t / 0.045) * 0.7 + 0.05)
    turn = np.clip((t / seconds - 0.38) / 0.24, 0, 1)
    out = (formant(voice, VOWELS[first]) * (1 - turn) + formant(voice, VOWELS[last]) * turn) * level + formant(air, VOWELS[first]) * 0.9 * np.clip(t / 0.01, 0, 1)
    return fade(outdoors(np.pad(soften(out * 1.6, 1.3), (0, frames(0.25))), 0.7, 0.20, 3400, 7), 0.002, 0.12)


def hull(rng, index):
    base = (78, 64, 92)[index]
    parts = [(drum(130, 40, 0.17, 0.8), 0, 1.7), (plate(rng, base, 2200, 26, 0.20, 0.8, 0.5, 0.42), 0, 1.3), (burst(rng, 0.4, 60, 420, 0.07), 0, 1.1)]
    parts += [(burst(rng, 0.09, 380, 7200, 0.008), at, size) for at, size in zip(np.sort(rng.uniform(0, 0.16, 4)), (2.2, 1.7, 1.2, 0.9))]
    parts += [(plate(rng, float(rng.uniform(210, 460)), 3000, 11, 0.055, 0.2), at, 0.62 * np.exp(-at / 0.5)) for at in np.sort(rng.uniform(0.14, 1.05, 9))]
    parts += [(grains(rng, 0.9, 52, 1000, 6200, 0.28), 0.03, 0.22), (slips(rng, 0.4, [(0, 70), (0.4, 26)], [(380, 120, 0), (940, 220, -5)]), 0.05, 1.2)]
    return outdoors(join(1.35, *parts), 0.9, 0.2, 3200)


def sinking(rng, index):
    seconds = (2.6, 2.9)[index]
    out = blank(seconds + 0.1)
    t = clock(len(out))
    at = 0.0
    while True:
        at += float(rng.exponential(0.021 + 0.05 * (at / seconds) ** 2))
        if at >= seconds - 0.15:
            break
        ring = float(rng.uniform(0.018, 0.065))
        s = clock(frames(ring * 5))
        f = float(np.exp(rng.uniform(np.log(170), np.log(1150)))) * (1 + s / ring * 0.16)
        clip = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-s / ring) * np.clip(s / 0.002, 0, 1) * float(rng.lognormal(-0.6, 0.6)) * np.sin(np.pi * min(1, at / seconds + 0.12))
        out[frames(at):frames(at) + len(clip)] += clip[:len(out) - frames(at)]
    swirl = noise(len(out), rng, -4, 50, 900) * (0.6 + 0.4 * drift(len(out), rng, 2, 9)) * np.sin(np.pi * np.clip(t / seconds, 0, 1)) ** 0.8
    groan = slips(rng, seconds * 0.7, [(0, 46), (seconds * 0.35, 64), (seconds * 0.7, 24)], [(260, 90, 0), (640, 160, -4), (1300, 260, -12)])
    return join(seconds + 0.1, (out, 0, 0.55), (swirl, 0, 0.9), (groan, 0.12, 1.0))


def cage(rng, index):
    count = frames(0.26)
    t = clock(count)
    f = np.interp(t, [0, 0.12, 0.26], ((1320, 1710, 1540), (1180, 1460, 1890))[index]) * (1 + 0.02 * drift(count, rng, 20, 90))
    squeak = sum(np.sin(TAU * k * np.cumsum(f) / SR) / k ** 1.3 for k in (1, 2, 3)) * np.sin(np.pi * t / 0.26) ** 0.7 * (0.7 + 0.3 * np.sin(TAU * 74 * t))
    slam = plate(rng, (236, 198)[index], 5200, 26, 0.26, 0.7, 0.2, 0.24)
    return join(1.0, (squeak, 0.05, 0.20), (plate(rng, 900, 6400, 10, 0.04, 0.12), 0, 0.5), (slam, 0.29, 1.0), (burst(rng, 0.05, 400, 7000, 0.007), 0.29, 1.6), (drum(120, 70, 0.05, 0.2), 0.29, 0.7), (plate(rng, 620, 5600, 12, 0.07, 0.2), 0.37, 0.4))


def chain(rng, index):
    parts, at = [], 0.0
    while at < 0.72:
        base = float(rng.uniform(1500, 3900))
        parts.append((modes(base * np.array([1, 1.63, 2.41]), [1, .6, .35], [0.055, 0.035, 0.02], frames(0.16), rng.uniform(0, 1.2, 3)), at, float(rng.uniform(0.35, 1)) * np.exp(-at / 0.55)))
        parts.append((burst(rng, 0.02, 1800, 9000, 0.0018), at, 0.7))
        at += float(rng.uniform(0.022, 0.066)) * (1, 1.25)[index]
    return join(0.95, *parts)


def sail(rng, index):
    beats = (((0, 1.0), (0.12, 0.55), (0.21, 0.30)), ((0, 0.8), (0.09, 1.0), (0.24, 0.4), (0.34, 0.2)), ((0, 1.0), (0.17, 0.35)))[index]
    parts = []
    for at, size in beats:
        parts += [(burst(rng, 0.35, 55, 420, 0.055, 0.006, 1), at, 1.6 * size), (burst(rng, 0.25, 700, 5200, 0.028, 0.004, 1), at, 0.38 * size), (drum(96, 52, 0.05, 0.25), at, 0.8 * size)]
    return join(0.75, *parts, (rush(rng, 0.6, 400, 3000, 0.1, 0.16), 0, 0.12))


def creak(rng, index):
    seconds = (1.1, 1.4, 0.8)[index]
    pace = ([(0, 20), (0.4, 52), (0.8, 38), (1.1, 16)], [(0, 34), (0.5, 22), (1.0, 60), (1.4, 26)], [(0, 58), (0.8, 18)])[index]
    level = np.sin(np.pi * np.clip(clock(frames(seconds)) / seconds, 0, 1)) ** 0.6
    out = slips(rng, seconds, pace, [((430, 380, 520)[index], 70, 0), ((1020, 880, 1240)[index], 130, -4), (1900, 260, -11), (3100, 500, -18)], 0.4) * level
    return low(out, 5200, 1)


VOICE = {
    'shot': (shot, 3, -12), 'net': (net, 2, -17), 'snare': (snare, 2, -15), 'bell': (bell, 2, -16), 'bugle': (bugle, 2, -14), 'shout': (shout, 4, -15),
    'hull': (hull, 3, -11), 'sinking': (sinking, 2, -15), 'cage': (cage, 2, -16), 'chain': (chain, 2, -20), 'sail': (sail, 3, -17), 'creak': (creak, 3, -22)
}

if __name__ == '__main__':
    bundle('hunt', {name: VOICE[name] for name in VOICE if not sys.argv[1:] or name in sys.argv[1:]}, BOOK, RECIPE)
