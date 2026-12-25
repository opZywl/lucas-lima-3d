import json
import time

import numpy as np
from scipy import signal

from audio_dsp import SR, TAU, band, clock, convolve, curve, db, fade, frames, high, hz, lay, limit, loudness, low, modes, noise, note, pan, room, save, soften, to_db, tone, true_peak
from audio_score import STEMS
from audio_voices import FORMANTS, deep, jingles, struck, triangle

FOLDER = STEMS / 'effects'


def blank(seconds, channels=1):
    return np.zeros((channels, frames(seconds)) if channels > 1 else frames(seconds))


def burst(rng, seconds, lo, hi, decay, attack=0.0004, order=2, power=1.0):
    count = frames(seconds)
    t = clock(count)
    return band(rng.standard_normal(count + 2400), lo, hi, order)[2400:] * np.exp(-(t / decay) ** power) * np.clip(t / attack, 0, 1)


def grains(rng, seconds, rate, lo, hi, decay, spread=0.8, ring=(0.0008, 0.004)):
    out = blank(seconds + 0.05)
    at = 0.0
    while True:
        at += float(rng.exponential(1 / rate))
        if at >= seconds:
            return out
        length = frames(0.03)
        clip = burst(rng, 0.03, lo * rng.uniform(0.7, 1.3), min(hi * rng.uniform(0.7, 1.3), 18000), rng.uniform(*ring), 0.0002, 1)[:length]
        lay(out, clip * float(rng.lognormal(-0.3, spread)) * np.exp(-at / decay), at)


def plate(rng, low_hz, high_hz, count, ring, seconds, tilt=0.6, bend=0.35):
    freqs = np.sort(np.exp(rng.uniform(np.log(low_hz), np.log(high_hz), count)))
    freqs[0] = low_hz
    amps = (low_hz / freqs) ** tilt * rng.uniform(0.35, 1.0, count)
    rings = ring * (low_hz / freqs) ** bend * rng.uniform(0.6, 1.4, count)
    return modes(freqs, amps, rings, frames(seconds), rng.uniform(0, 1.3, count))


def join(seconds, *parts):
    out = blank(seconds)
    for clip, at, gain in parts:
        size = min(len(clip), len(out) - frames(at))
        if size > 0:
            out[frames(at):frames(at) + size] += clip[:size] * gain
    return out


def metal(rng, index):
    if index == 0:
        body = plate(rng, 148, 5200, 38, 0.60, 0.9, 0.16, 0.16)
        parts = [(body, 0, 1), (burst(rng, 0.08, 300, 7000, 0.010), 0, 2.2)]
        parts += [(plate(rng, 620, 6800, 14, 0.09, 0.2), at, g) for at, g in ((0.052, .42), (0.097, .30), (0.158, .20), (0.231, .12))]
        return join(0.9, *parts)
    if index == 1:
        body = plate(rng, 92, 3400, 32, 0.78, 1.0, 0.24, 0.20)
        return join(1.0, (body, 0, 1.2), (burst(rng, 0.06, 180, 4200, 0.012), 0, 1.8), (plate(rng, 410, 4200, 12, 0.12, 0.25), 0.071, .35), (grains(rng, 0.3, 45, 1800, 6500, 0.12), 0.03, .10))
    base = 318
    ratios = np.array([1, 2.756, 5.404, 8.933, 13.34])
    bar = modes(base * ratios * rng.normal(1, 0.004, 5), [1, .8, .55, .32, .16], [0.95, 0.62, 0.38, 0.22, 0.12], frames(1.1), rng.uniform(0, 1.2, 5))
    bar += modes(base * ratios[:3] * 1.006, [.4, .3, .2], [0.9, 0.6, 0.35], frames(1.1))
    return join(1.1, (bar, 0, 0.8), (burst(rng, 0.05, 900, 9000, 0.005), 0, 1.6), (plate(rng, 130, 900, 8, 0.10, 0.2), 0, .8))


def wood(rng, index):
    base = (182, 128, 246)[index]
    body = plate(rng, base, 2900, 20, (0.17, 0.24, 0.13)[index], 0.42, 0.45, 0.45)
    parts = [(body, 0, 1.2), (burst(rng, 0.06, 500, 5200, 0.0055), 0, 1.5), (burst(rng, 0.26, 70, 260, 0.045), 0, 1.3), (modes([base * 0.52], [1], [0.20], frames(0.25), 0.5), 0, .8)]
    if index == 1:
        parts += [(plate(rng, 210, 2600, 14, 0.09, 0.3), 0.046, .55), (grains(rng, 0.22, 60, 900, 4800, 0.10), 0.02, .22)]
    if index == 2:
        parts += [(plate(rng, 330, 3000, 12, 0.06, 0.2), 0.083, .42), (plate(rng, 290, 2800, 12, 0.05, 0.2), 0.141, .22)]
    return join(0.45, *parts)


def stone(rng, index):
    base = (92, 74, 118)[index]
    parts = [(modes([base, base * 1.62, base * 2.4], [1, .6, .35], [0.10, 0.07, 0.05], frames(0.3), 0.4), 0, 1.4), (plate(rng, 420, 4200, 16, 0.030, 0.12, 0.2), 0, .9), (burst(rng, 0.05, 700, 9000, 0.0035), 0, 1.7)]
    parts += [(grains(rng, 0.34, (70, 110, 45)[index], 900, 6500, 0.13), 0.015, .20)]
    return join(0.42, *parts)


def snowy(rng, index):
    puff = burst(rng, 0.36, 90, 950, 0.075, 0.004, 1, 1.1)
    crunch = grains(rng, 0.30, (260, 200, 340)[index], 1300, 6200, (0.085, 0.12, 0.065)[index], 0.5, (0.0006, 0.0022))
    return join(0.42, (puff, 0, 1.4), (crunch, 0.004, .30), (burst(rng, 0.3, 2200, 9500, 0.055, 0.003, 1), 0, .30), (modes([64], [1], [0.12], frames(0.2), 0.5), 0, .7))


def sandy(rng, index):
    hiss = burst(rng, 0.42, 420, 6200, (0.085, 0.12, 0.06)[index], 0.005, 1, 0.9)
    return join(0.48, (hiss, 0, .9), (burst(rng, 0.2, 80, 420, 0.05, 0.003, 1), 0, 1.2), (grains(rng, 0.36, 150, 2600, 9000, 0.13, 0.4), 0.02, .13), (modes([70], [1], [0.10], frames(0.2), 0.5), 0, .6))


def plastic(rng, index):
    base = (262, 340, 208)[index]
    ratios = np.array([1, 1.58, 2.31, 3.42, 4.9, 6.7])
    knock = lambda f, size: modes(f * ratios * rng.normal(1, 0.01, 6), np.array([1, .55, .5, .32, .2, .1]) * size, [0.085, 0.06, 0.05, 0.035, 0.025, 0.018], frames(0.22), rng.uniform(0, 1, 6))
    parts = [(knock(base, 1), 0, 1.1), (burst(rng, 0.04, 900, 7000, 0.0028), 0, 1.0), (knock(base * 1.04, .5), (0.088, 0.071, 0.112)[index], 1), (knock(base * 1.07, .26), (0.150, 0.121, 0.186)[index], 1)]
    return join(0.42, *parts)


def ball(rng, index):
    base = (148, 122, 176)[index]
    t = clock(frames(0.42))
    f = base * (1 + 0.42 * np.exp(-t / 0.018))
    drum = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.058) + 0.42 * np.sin(TAU * np.cumsum(f * 1.59) / SR) * np.exp(-t / 0.036) + 0.2 * np.sin(TAU * np.cumsum(f * 2.14) / SR) * np.exp(-t / 0.028)
    air = modes([base * 3.6, base * 5.3], [.22, .12], [0.12, 0.08], len(t), 0.4)
    return join(0.42, (drum, 0, 1.2), (air, 0, 1), (burst(rng, 0.04, 1000, 6000, 0.0032), 0, .8))


def glass(rng, index):
    clink = lambda f, size, ring: modes(f * np.array([1, 1.47, 2.09, 2.76, 3.61]) * rng.normal(1, 0.012, 5), np.array([1, .8, .6, .42, .25]) * size, ring * np.array([1, .8, .6, .45, .3]), frames(ring * 1.2), rng.uniform(0, TAU, 5))
    if index < 2:
        base = (2350, 3080)[index]
        return join(0.7, (clink(base, .7, 0.42), 0, 1), (clink(base * 1.31, .4, 0.3), 0.028 + 0.03 * index, 1), (burst(rng, 0.03, 3000, 14000, 0.0015), 0, .8), (clink(base * 0.87, .22, 0.25), 0.105, 1))
    parts = [(burst(rng, 0.12, 1800, 13000, 0.016), 0, 1.5), (burst(rng, 0.08, 200, 900, 0.018), 0, .7)]
    for _ in range(46):
        at = float(rng.exponential(0.15))
        if at < 0.75:
            parts.append((clink(rng.uniform(2200, 7800), float(rng.lognormal(-1.5, 0.6)), rng.uniform(0.05, 0.22)), at, 1))
    return join(1.0, *parts)


def cushion(rng, index):
    base = (78, 62, 96)[index]
    return join(0.36, (modes([base, base * 1.7], [1, .4], [0.12, 0.08], frames(0.3), 0.5), 0, 1.2), (burst(rng, 0.2, 120, 700, 0.035, 0.002, 1), 0, 1.0), (burst(rng, 0.3, 900, 4200, 0.055, 0.006, 1), 0.006, .22), (grains(rng, 0.22, 90, 1200, 5200, 0.09), 0.02, .10))


def droplets(rng, seconds, rate, lo, hi, decay, late=0.0):
    out = blank(seconds)
    for _ in range(int(rate * seconds)):
        at = float(rng.exponential(decay)) + late
        if at > seconds - 0.06:
            continue
        f = float(np.exp(rng.uniform(np.log(lo), np.log(hi))))
        ring = float(np.clip(11 / f, 0.006, 0.05))
        t = clock(frames(ring * 1.4))
        lay(out, np.sin(TAU * f * (t + rng.uniform(1, 5) * t * t)) * np.exp(-6.9 * t / ring) * min(1.6, float(rng.lognormal(-0.7, 0.6))), at)
    return out


def splash(rng, index):
    big = index >= 2
    seconds = 1.55 if big else 0.75
    t = clock(frames(seconds))
    sheet = band(rng.standard_normal(len(t)), 260 if big else 700, 7200, 1)
    shape = np.clip(t / (0.05 if big else 0.012), 0, 1) * np.exp(-(t / (0.30 if big else 0.085)) ** 0.9)
    spray = band(rng.standard_normal(len(t)), 2600, 11000, 1) * np.clip(t / 0.09, 0, 1) * np.exp(-t / (0.42 if big else 0.14))
    parts = [(sheet * shape, 0, 1.0), (spray, 0.02, .34), (droplets(rng, seconds, 85 if big else 60, 420, 3400, 0.38 if big else 0.16, 0.06), 0, .30)]
    if big:
        parts += [(burst(rng, 0.5, 60, 340, 0.13, 0.012, 1), 0, 2.2), (modes([58], [1], [0.25], frames(0.4), 0.4), 0, .9)]
    return join(seconds, *parts)


def thump(rng, index):
    base = (56, 48)[index]
    parts = [(modes([base, base * 1.9, base * 3.1], [1, .5, .25], [0.20, 0.12, 0.08], frames(0.5), 0.4), 0, 1.6), (burst(rng, 0.2, 90, 620, 0.030, 0.002, 1), 0, 1.2), (plate(rng, 340, 2900, 14, 0.07, 0.2, 0.3), 0.010, .30), (plate(rng, 520, 3600, 10, 0.05, 0.15, 0.3), (0.082, 0.066)[index], .20)]
    t = clock(frames(0.16))
    creak = signal.sawtooth(TAU * np.cumsum(260 + 160 * np.sin(np.pi * t / t[-1])) / SR) * np.sin(np.pi * t / t[-1]) ** 2
    parts.append((band(creak, 700, 2600, 1), 0.11, .05))
    return join(0.55, *parts)


def pins(rng, index):
    parts = []
    for step in range((11, 7)[index]):
        at = 0 if step == 0 else float(rng.gamma(2.0, 0.15))
        base = rng.uniform(560, 1080)
        knock = modes(base * np.array([1, 1.83, 2.67, 3.9, 5.2]), [1, .7, .5, .28, .15], [0.13, 0.09, 0.06, 0.04, 0.03], frames(0.2), rng.uniform(0, 1.2, 5))
        parts += [(knock, at, float(rng.uniform(.4, 1)) * np.exp(-at / 0.7)), (burst(rng, 0.03, 1400, 7000, 0.0022), at, .6 * np.exp(-at / 0.5))]
    parts.append((burst(rng, 0.25, 90, 420, 0.06, 0.002, 1), 0, 1.0))
    return join(1.15, *parts)


def horn(rng, index):
    seconds = 0.78 if index == 0 else 0.62
    t = clock(frames(seconds))
    gates = ((0.0, 0.13), (0.20, 0.36)) if index == 0 else ((0.0, 0.40),)
    out = np.zeros(len(t))
    for f, size in ((415.3, 1.0), (523.25, .92)):
        wobble = 1 + 0.0016 * np.sin(TAU * 31 * t) + 0.018 * -np.exp(-t / 0.02)
        phase = np.cumsum(f * wobble) / SR
        reed = sum(np.sin(TAU * k * phase + 0.3 * k * k) * g for k, g in enumerate((1.0, .82, .95, .62, .70, .42, .36, .22, .18, .12, .08, .05), 1) if k * f < 9000)
        out += soften(reed * 0.6, 1.1) * size
    level = np.zeros(len(t))
    for start, length in gates:
        inside = np.clip((t - start) / 0.012, 0, 1) * np.where(t < start + length, 1, np.exp(-np.maximum(0, t - start - length) / 0.022))
        level = np.maximum(level, inside * (t >= start))
    flare = tone(out * level, ('peak', 1150, 5, 0.9), ('peak', 2700, 2, 1.0), ('low', 380, -5))
    space = signal.fftconvolve(flare, room(np.random.default_rng(8), ring=0.55, early=0.8, predelay=0.012)[0])[:len(t)]
    return low(flare + space * 0.20, 7800, 1)


def ignition(rng, _):
    seconds = 1.5
    t = clock(frames(seconds))
    crank = np.where(t < 0.62, 1, np.exp(-np.maximum(0, t - 0.62) / 0.05))
    beat = 0.6 + 0.4 * np.abs(np.sin(np.pi * 9.6 * t)) ** 0.7
    whirr = sum(np.sin(TAU * np.cumsum((455 + 40 * np.sin(TAU * 9.6 * t)) * k) / SR) / k ** 0.8 for k in range(1, 7))
    starter = (band(whirr, 300, 3400, 1) * 0.32 + band(rng.standard_normal(len(t)), 600, 3200, 1) * 0.35) * beat * crank * np.clip(t / 0.02, 0, 1)
    rate = curve([(0, 0), (0.58, 0), (0.66, 22), (0.86, 62), (1.1, 40), (1.5, 30)], len(t))
    phase = np.cumsum(rate) / SR
    pulse = np.exp(-(phase % 1) * 4.5) * (rate > 5)
    rumble = low(pulse - 0.2, 240, 2) * np.clip((t - 0.58) / 0.1, 0, 1) * np.exp(-np.maximum(0, t - 1.0) / 0.16)
    click = join(seconds, (plate(rng, 700, 4200, 10, 0.03, 0.1), 0, .5))
    return starter * 0.6 + rumble * 2.2 + click


def step_snow(rng, index):
    creak = grains(rng, 0.15, 420, 1100, 4800, 0.10, 0.4, (0.0005, 0.0016))
    t = clock(len(creak))
    return join(0.24, (creak * np.sin(np.pi * np.clip(t / 0.17, 0, 1)) ** 0.7, 0, .9), (burst(rng, 0.2, 180, 900, 0.04, 0.01, 1), 0, .8))


def step_sand(rng, index):
    t = clock(frames(0.24))
    drag = band(rng.standard_normal(len(t)), 700, 5600, 1) * np.sin(np.pi * np.clip(t / (0.16 + 0.02 * index), 0, 1)) ** 1.6
    return join(0.24, (drag, 0, .8), (burst(rng, 0.12, 90, 420, 0.03, 0.004, 1), 0, .8))


def gull(rng, index):
    calls = ([(0, .34, 1.0), (.46, .30, .9), (.84, .26, .75), (1.16, .24, .55)], [(0, .62, 1.0)], [(0, .22, .8), (.30, .24, 1.0), (.62, .46, .9)])[index]
    out = blank(1.7)
    for at, length, size in calls:
        t = clock(frames(length + 0.05))
        x = np.clip(t / length, 0, 1)
        f = np.interp(x, [0, .12, .35, .75, 1], np.array([820, 1290, 1180, 960, 690]) * rng.normal(1, 0.03))
        phase = np.cumsum(f * (1 + 0.012 * np.sin(TAU * 31 * t))) / SR
        rough = 1 + 0.35 * np.sin(np.pi * x) * np.sin(TAU * phase / 2)
        voice = sum(np.sin(TAU * k * phase + k) * g for k, g in enumerate((.55, .8, 1.0, .62, .40, .24, .14, .08), 1)) * rough
        voice += band(rng.standard_normal(len(t)), 1800, 6000, 1) * 0.25
        lay(out, fade(voice * np.sin(np.pi * np.clip(x, 0, 1)) ** 0.55, 0.012, 0.04) * size, at)
    space = room(np.random.default_rng(9), ring=1.1, early=0.4, dark=4200)[0]
    return low(out * 0.7 + signal.fftconvolve(out, space)[:len(out)] * 0.28, 5200, 1)


def bird(rng, index):
    out = blank(1.6)

    def whistle(at, length, points, size=1.0, second=0.06):
        t = clock(frames(length))
        f = np.interp(t / length, np.linspace(0, 1, len(points)), points)
        phase = np.cumsum(f) / SR
        clip = (np.sin(TAU * phase) + second * np.sin(TAU * 2 * phase)) * np.sin(np.pi * t / length) ** 0.7
        lay(out, clip * size, at)

    if index == 0:
        whistle(0, .30, [3900, 3780, 3760], .9)
        whistle(.40, .38, [3260, 3180, 3150], 1.0)
    elif index == 1:
        for step in range(13):
            whistle(step * 0.058, .046, [5200 - 95 * step, 3900 - 80 * step], .45 + .55 * np.sin(np.pi * (step + 1) / 14))
    elif index == 2:
        for at, length, points in ((0, .16, [2350, 2700, 2520]), (.21, .11, [3050, 2900]), (.36, .24, [2300, 2050, 2420]), (.66, .13, [2820, 3150]), (.84, .30, [2620, 2300, 2180])):
            whistle(at, length, points, .9, .10)
    elif index == 3:
        for step in range(5):
            whistle(step * 0.19, .10, [2900, 4700, 3300], .7 + .06 * step)
            whistle(step * 0.19 + .10, .05, [5400, 4300], .35)
    else:
        for step, f in enumerate((4300, 4650, 4300, 5050)):
            whistle(step * 0.15, .11, [f, f * 1.06, f * 0.93], .8)
        for step in range(8):
            whistle(.68 + step * 0.045, .035, [4100, 3500], .5)
    space = room(np.random.default_rng(10), ring=1.3, early=0.35, dark=5200)[0]
    return out * 0.6 + signal.fftconvolve(out, space)[:len(out)] * 0.35


def ember(rng, index):
    parts = [(burst(rng, 0.05, 900, 7500, 0.0018), float(at), float(size)) for at, size in zip(np.sort(rng.uniform(0, 0.24, 7 + index)), rng.uniform(.2, 1, 7 + index))]
    parts.append((modes([rng.uniform(420, 700), rng.uniform(1100, 1900)], [.7, .4], [0.03, 0.02], frames(0.08)), 0.02 + 0.05 * index, 1))
    return join(0.32, *parts)


def drip(rng, index):
    out = blank(1.1)
    t = clock(frames(0.10))
    lay(out, np.sin(TAU * (1180, 860)[index] * (t + 2.6 * t * t)) * np.exp(-t / 0.016), 0)
    space = room(np.random.default_rng(12), ring=2.0, bass=1.3, air=0.3, dark=3600)[0]
    return out * 0.5 + signal.fftconvolve(out, space)[:len(out)] * 0.6


def hall(clip, ring, amount, seed=20, dark=7000):
    space = room(np.random.default_rng(seed), ring=ring, early=0.3, dark=dark)
    wet = np.stack([signal.fftconvolve(clip[c], space[c])[:clip.shape[1]] for c in (0, 1)])
    return clip + wet * amount


def chime(rng, steps, seconds, kind='glass', spread=0.35, size=0.6):
    out = blank(seconds, 2)
    for index, (at, pitch, velocity) in enumerate(steps):
        clip = struck(kind, pitch, velocity, rng)
        lay(out, clip[:frames(seconds)], at, size, spread * (-1) ** index * min(1, index / 2))
    return out


def collect(rng, _):
    out = chime(rng, [(0, 'E6', .62), (.075, 'B6', .8), (.082, 'E7', .34)], 1.2)
    spark = blank(1.2, 2)
    for step in range(9):
        lay(spark, struck('steelbar', float(note(('B7', 'E8', 'F#8', 'G#8')[step % 4])), .25, rng)[:9000], .10 + 0.032 * step, .10 * np.exp(-step / 5), rng.uniform(-.8, .8))
    return hall(out + spark, 1.4, 0.35)


def tick_ui(rng, _):
    clip = modes([1850, 3120, 4700], [1, .45, .2], [0.022, 0.014, 0.009], frames(0.07), 0.6) + burst(rng, 0.07, 2600, 9000, 0.0007) * 0.35
    return pan(clip, 0)


def opening(rng, _):
    t = clock(frames(0.42))
    rush = band(rng.standard_normal(len(t)), 700, 5200, 1) * np.sin(np.pi * np.clip(t / 0.30, 0, 1)) ** 1.7 * 0.22
    out = pan(rush, 0)
    for at, pitch, velocity in ((0.02, 'B4', .42), (0.085, 'F#5', .5)):
        lay(out, low(struck('celesta', pitch, velocity, rng)[:frames(0.32)] * np.exp(-clock(frames(0.32)) / 0.10), 5200, 1), at, .5, 0)
    return out


def closing(rng, _):
    t = clock(frames(0.36))
    rush = band(rng.standard_normal(len(t)), 420, 3000, 1) * np.sin(np.pi * np.clip(t / 0.22, 0, 1)) ** 1.4 * 0.20
    out = pan(rush, 0)
    for at, pitch, velocity in ((0.0, 'F#5', .40), (0.065, 'B4', .42)):
        lay(out, low(struck('celesta', pitch, velocity, rng)[:frames(0.28)] * np.exp(-clock(frames(0.28)) / 0.075), 4200, 1), at, .5, 0)
    return out


def gate(rng, _):
    seconds = 2.3
    count = frames(seconds)
    t = clock(count)
    out = np.zeros((2, count))
    peak = 0.85
    centers = np.geomspace(180, 6800, 16)
    for index, f in enumerate(centers):
        delay = 0.32 * index / 15
        rise = np.clip(1 + (t - peak - delay * 0.5) / (0.85 + delay * 0.5), 0, 1) ** 2.6 * (t < peak + delay * 0.5)
        fall = np.exp(-np.maximum(0, t - peak - delay * 0.5) / (0.42 - 0.012 * index)) * (t >= peak + delay * 0.5)
        lean = 0.75 * np.tanh((t - peak) * 3.2)
        grain = band(rng.standard_normal((2, count)), f * 0.82, f * 1.22, 1) * (rise + fall) * (180 / f) ** 0.32
        out[0] += grain[0] * (1 - 0.6 * lean)
        out[1] += grain[1] * (1 + 0.6 * lean)
    drop = np.sin(TAU * np.cumsum(92 * np.exp(-np.maximum(0, t - peak) / 0.5) + 14) / SR) * np.exp(-np.maximum(0, t - peak) / 0.42) * np.clip((t - peak + 0.16) / 0.20, 0, 1) ** 1.5
    out = out * 0.85 + drop * 0.42
    lay(out, chime(rng, [(0, 'B5', .5), (.05, 'F#6', .42), (.10, 'C#7', .3)], 1.3, 'glass', .6, .30), peak + 0.05)
    return hall(out, 1.9, 0.30, 21, 5600)


def lap_start(rng, _):
    return hall(chime(rng, [(0, 'A5', .7), (.12, 'A5', .7), (.24, 'E6', .95)], 1.05, 'steelbar', .15, .55), 0.9, 0.22)


def lap_finish(rng, _):
    return hall(chime(rng, [(0, 'A5', .7), (.09, 'C#6', .7), (.18, 'E6', .75), (.30, 'A6', .95), (.30, 'E6', .6), (.30, 'C#6', .5)], 1.5, 'steelbar', .3, .5), 1.3, 0.3)


def lap_best(rng, _):
    steps = [(0, 'A5', .7), (.08, 'C#6', .7), (.16, 'E6', .7), (.24, 'A6', .8), (.36, 'F#6', .7), (.44, 'B6', .75), (.56, 'C#7', .95), (.56, 'A6', .7), (.56, 'E6', .6)]
    out = chime(rng, steps, 2.1, 'steelbar', .35, .48)
    lay(out, triangle(rng, .8, 1.2), .56, .7, .2)
    return hall(out, 1.6, 0.35)


def checkpoint(rng, _):
    t = clock(frames(0.30))
    rush = band(rng.standard_normal((2, len(t))), 900, 6800, 1) * np.sin(np.pi * np.clip(t / 0.26, 0, 1)) ** 2 * 0.13
    out = chime(rng, [(.05, 'A5', .62), (.115, 'E6', .8), (.118, 'A6', .3)], 1.0, 'steelbar', .25, .5)
    lay(out, rush, 0)
    return hall(out, 0.9, 0.25)


def leap(rng, _):
    out = chime(rng, [(0, 'D6', .55), (.07, 'G6', .62), (.14, 'A6', .68), (.21, 'D7', .85)], 1.05, 'box', .4, .5)
    return hall(out, 1.2, 0.3)


def crowd(rng, seconds, voices):
    out = blank(seconds, 2)
    count = frames(seconds)
    t = clock(count)
    for _ in range(voices):
        start = abs(rng.normal(0.04, 0.10))
        length = rng.uniform(1.1, 2.0)
        x = np.clip((t - start) / length, 0, 1)
        base = rng.uniform(150, 420)
        f = base * (1 + 0.30 * np.sin(np.pi * x ** 0.6) + 0.03 * np.sin(TAU * rng.uniform(4, 7) * t + rng.uniform(0, TAU)))
        phase = np.cumsum(f) / SR
        source = (phase % 1.0) * 2 - 1 + rng.standard_normal(count) * 0.35
        shape = np.clip((t - start) / 0.07, 0, 1) * np.clip((start + length - t) / 0.55, 0, 1) ** 1.4
        voice = np.zeros(count)
        scale = rng.uniform(0.92, 1.16)
        for (f0, width, level), (f1, _, _) in zip(FORMANTS['ah'][:3], ((480, 0, 0), (1750, 0, 0), (2600, 0, 0))):
            center = (f0 * 0.7 + f1 * 0.3) * scale
            r = np.exp(-np.pi * width * 1.6 / SR)
            voice += signal.lfilter([(1 - r) * db(level * 0.6)], [1, -2 * r * np.cos(TAU * center / SR), r * r], source)
        out += pan(voice * shape, rng.uniform(-.95, .95)) * rng.uniform(.5, 1)
    return high(out, 180, 1)


def goal(rng, _):
    seconds = 2.9
    count = frames(seconds)
    t = clock(count)
    out = crowd(rng, seconds, 34) * 0.9
    roar = band(rng.standard_normal((2, count)), 450, 2600, 1) * np.clip(t / 0.12, 0, 1) * np.exp(-np.maximum(0, t - 0.7) / 0.75) * 0.30
    claps = blank(seconds, 2)
    for _ in range(120):
        at = float(rng.gamma(2.2, 0.42))
        if at < seconds - 0.1:
            lay(claps, burst(rng, 0.05, 900 * rng.uniform(.8, 1.3), 4200, 0.006, 0.0004, 1), at, float(rng.uniform(.2, .8)) * np.exp(-at / 1.5), rng.uniform(-.9, .9))
    brass = blank(seconds, 2)
    for at, length, chord in ((0.02, .17, ('D4', 'A4', 'D5')), (.21, .15, ('D4', 'A4', 'D5')), (.39, .95, ('G4', 'B4', 'D5', 'G5'))):
        size = frames(length + 0.25)
        x = clock(size)
        for index, pitch in enumerate(chord):
            for detune in (0.997, 1.003):
                phase = np.cumsum(hz(pitch) * detune * (1 - 0.02 * np.exp(-x / 0.02)) * np.ones(size)) / SR
                blare = sum(np.sin(TAU * k * phase) / k ** 0.75 * np.clip(1.4 * np.clip(x / 0.05, 0, 1) - 0.07 * k, 0, 1) for k in range(1, 12))
                clip = blare * np.clip(x / 0.02, 0, 1) * np.where(x < length, 0.75 + 0.25 * np.exp(-x / 0.08), 0.75 * np.exp(-np.maximum(0, x - length) / 0.05))
                lay(brass, low(clip, 4200, 1), at, .06, (-.4, 0, .35, .1)[index])
    out = out / np.abs(out).max() * 0.62 + roar + claps * 0.55 + brass * 0.75
    lay(out, triangle(rng, .8, 1.0), .39, .5, .3)
    return hall(fade(out, 0.004, 0.3), 1.5, 0.22, 22, 5200)


def gift(rng, _):
    out = blank(2.1, 2)
    rip = grains(rng, 0.34, 420, 1500, 7500, 0.30, 0.5, (0.0005, 0.0025))
    t = clock(len(rip))
    lay(out, rip * (0.35 + 0.65 * np.sin(np.pi * np.clip(t / 0.34, 0, 1)) ** 0.6) * 0.55, 0, 1, -0.1)
    lay(out, burst(rng, 0.3, 1800, 6800, 0.09, 0.03, 1), 0.16, .32, 0.15)
    lay(out, join(0.2, (modes([210, 420, 760], [1, .5, .3], [0.05, 0.04, 0.03], frames(0.15), 0.5), 0, 1)), 0.36, .5, 0)
    steps = [(.42 + 0.062 * i, pitch, .45 + .04 * i) for i, pitch in enumerate(('F5', 'A5', 'C6', 'E6', 'G6', 'C7'))]
    lay(out, chime(rng, steps, 1.6, 'box', .5, .42), 0)
    lay(out, jingles(rng, .7, 16, 0.1, 0.8), .62, .6)
    return hall(out, 1.5, 0.35, 23)


WORLD = {
    'metal': (metal, 3, -13), 'wood': (wood, 3, -14), 'stone': (stone, 3, -14), 'snow': (snowy, 3, -17), 'sand': (sandy, 3, -17), 'plastic': (plastic, 3, -15), 'ball': (ball, 3, -15), 'glass': (glass, 3, -15), 'soft': (cushion, 3, -17),
    'splash': (splash, 4, -14), 'thump': (thump, 2, -15), 'strike': (pins, 2, -13), 'horn': (horn, 2, -13), 'ignition': (ignition, 1, -16), 'stepSnow': (step_snow, 3, -21), 'stepSand': (step_sand, 3, -21),
    'gull': (gull, 3, -18), 'bird': (bird, 5, -19), 'ember': (ember, 3, -19), 'drip': (drip, 2, -20)
}
SIGNAL = {
    'collect': (collect, 1, -16), 'tick': (tick_ui, 1, -22), 'open': (opening, 1, -21), 'close': (closing, 1, -22), 'gate': (gate, 1, -15),
    'lapStart': (lap_start, 1, -17), 'lapFinish': (lap_finish, 1, -16), 'lapBest': (lap_best, 1, -15), 'goal': (goal, 1, -14), 'gift': (gift, 1, -16),
    'checkpoint': (checkpoint, 1, -17), 'leap': (leap, 1, -18)
}


def trim(clip, floor=-55):
    level = np.max(np.abs(np.atleast_2d(clip)), axis=0)
    loud = np.nonzero(level > level.max() * db(floor))[0]
    return clip[..., max(0, loud[0] - 24):loud[-1] + 1]


def main(names):
    FOLDER.mkdir(parents=True, exist_ok=True)
    start = time.time()
    book = json.loads((FOLDER / 'book.json').read_text()) if (FOLDER / 'book.json').exists() else {}
    for group, table in (('world', WORLD), ('signal', SIGNAL)):
        for name, (make, count, level) in table.items():
            if names and name not in names:
                continue
            entries = []
            for index in range(count):
                clip = make(np.random.default_rng(sum(map(ord, name)) * 97 + index), index)
                clip = high(np.asarray(clip, dtype=float), 32, 2)
                clip = trim(clip)
                clip = fade(clip, 0.0003, 0.35 * clip.shape[-1] / SR if group == 'signal' and name != 'tick' else 0.02)
                clip *= db(level - loudness(clip, gated=False))
                clip = limit(np.atleast_2d(np.pad(clip, [(0, 0)] * (clip.ndim - 1) + [(0, 480)])), -2.0, 0.0015, 0.04)
                save(FOLDER / f'{name}-{index}.wav', clip)
                entries.append(round(clip.shape[1] / SR, 3))
                print(f'{name}-{index}: {clip.shape[1] / SR:.2f}s  max {loudness(clip, gated=False):.1f} LUFS  pico {true_peak(clip):.1f}')
            book[name] = dict(group=group, lengths=entries)
    (FOLDER / 'book.json').write_text(json.dumps(book))
    print(f'[audio] efeitos em {time.time() - start:.1f}s')
