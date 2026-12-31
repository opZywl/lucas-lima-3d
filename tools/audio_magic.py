import sys

import numpy as np
from scipy import signal

from audio_breu import beast, drum, even, flow, formant, quick, slips, swell, turns, valley
from audio_dsp import SR, TAU, band, clock, curve, db, drift, fade, frames, high, hz, low, modes, noise, room, soften, tone
from audio_effects import blank, burst, droplets, grains, join, plate
from audio_pack import bundle
from audio_score import ROOT
from audio_voices import hiss, struck

BOOK = ROOT / 'src' / 'audio' / 'magic.json'
RECIPE = ['-c:a', 'aac', '-b:a', '25300', '-ar', '22050', '-cutoff', '10000']

MOUTH = {
    'w': [(290, 80, 0), (640, 110, -8), (2100, 300, -26)],
    'a': [(640, 110, 0), (1120, 140, -3), (2400, 260, -11), (3400, 420, -17)],
    'ae': [(620, 110, 0), (1560, 170, -2), (2450, 260, -8), (3500, 420, -14)],
    'e': [(430, 90, 0), (1500, 160, -6), (2350, 240, -10), (3400, 400, -17)],
    'i': [(310, 80, 0), (1880, 190, -7), (2650, 260, -10), (3600, 420, -17)],
    'r': [(380, 90, 0), (980, 140, -4), (1420, 190, -7)],
    'n': [(240, 60, 0), (930, 240, -18), (2100, 320, -25)]
}
SONG = {
    'u': [(350, 150, 0), (720, 220, -9), (2300, 300, -34)],
    'o': [(470, 210, 0), (860, 240, -5), (2450, 300, -27)],
    'a': [(660, 330, 0), (1100, 300, -4), (2550, 320, -20)]
}


def yard(x, tail=0.3, ring=0.9, wet=0.18, dark=3800, seed=5):
    out = np.concatenate([x, np.zeros(frames(tail))])
    return out + signal.fftconvolve(out, room(np.random.default_rng(seed), ring=ring, early=0.5, dark=dark)[0])[:len(out)] * wet


def afar(x, *place):
    whole = valley(x, *place)
    dry = np.pad(x, (0, max(0, len(whole) - len(x))))[:len(whole)]
    window = np.hanning(frames(0.09))
    power = lambda part: signal.fftconvolve(part ** 2, window / window.sum(), 'same').clip(0) + 1e-9
    return whole * np.clip(np.sqrt((power(dry) + power(whole - dry)) / power(whole)), 0.5, 2.4)


def settle(x, share=0.30, longest=0.9):
    return fade(x, 0.0005, min(longest, share * len(x) / SR))


def veil(rng, path, wide):
    count = len(path)
    fog = low(rng.standard_normal(count), wide, 2) + 1j * low(rng.standard_normal(count), wide, 2)
    fog /= np.sqrt(np.mean(np.abs(fog) ** 2))
    return np.real(fog * np.exp(1j * TAU * np.cumsum(path) / SR))


def arch(count, rise, fall, lean=1.0):
    t = clock(count)
    return np.clip(t / rise, 0, 1) ** lean * np.clip((count / SR - t) / fall, 0, 1) ** lean


def speak(source, shapes, moments, scale=1.0):
    t = clock(len(source))
    out = np.zeros(len(source))
    for index, shape in enumerate(shapes):
        weight = np.interp(t, moments, np.eye(len(shapes))[index])
        out += formant(source, [(f * scale, width, level) for f, width, level in shape]) * weight
    return out


def sweep(x, delay, depth=0.85):
    spots = np.arange(len(x))
    for much in (1.0, 0.61):
        x = x + np.interp(spots - delay * much * SR, spots, x, left=0) * depth
    return x


def ring(kind, pitch, velocity, rng, seconds, fall=0.04):
    clip = struck(kind, pitch, velocity, rng)[:frames(seconds)]
    return fade(clip, 0, min(fall, seconds))


def bowl(rng, f, level, late=0.0, beat=1.6, grain=0.02):
    count = len(f)
    t = clock(count)
    phase = np.cumsum(f) / SR + late
    wave = 1 + 0.16 * np.sin(TAU * beat * t + late * 9)
    out = np.sin(TAU * phase) * wave + 0.42 * np.sin(TAU * (phase + beat * 0.5 * t) + 1)
    out += 0.17 * np.sin(TAU * 2.71 * phase + 0.4) * level + 0.06 * np.sin(TAU * 5.06 * phase + 2) * level ** 2
    return level * (out + hiss(count, rng, 60) * np.sin(TAU * phase) * grain * 8)


def hoo(rng, line, seconds, shake=0.005, air=0.10, rise=0.05, fall=0.16):
    count = frames(seconds)
    t = clock(count)
    f = curve(line, count, 0.018) * (1 + 0.003 * drift(count, rng, 3, 14) + shake * np.sin(TAU * 5.6 * t) * np.clip((t / seconds - 0.4) / 0.3, 0, 1))
    level = np.clip(t / rise, 0, 1) ** 1.3 * np.clip((seconds - t) / fall, 0, 1) ** 1.2
    phase = np.cumsum(f) / SR
    body = np.sin(TAU * phase) + 0.13 * level * np.sin(TAU * 2 * phase + 0.6) + 0.055 * np.sin(TAU * 3 * phase + 1)
    puff = band(rng.standard_normal(count), 350, 1700, 1) * np.exp(-t / 0.045) * np.clip(t / 0.008, 0, 1) * 0.30
    return (body + hiss(count, rng, 80) * np.sin(TAU * phase + 0.7) * air) * level + puff


def hoot(rng, index):
    calls = (
        ((0, 0.20, [(0, 352), (0.06, 396), (0.20, 372)], 0.75), (0.31, 0.72, [(0, 340), (0.09, 392), (0.45, 388), (0.72, 330)], 1.0)),
        ((0, 0.13, [(0, 380), (0.05, 415), (0.13, 398)], 0.6), (0.19, 0.13, [(0, 380), (0.05, 415), (0.13, 398)], 0.75), (0.40, 0.62, [(0, 350), (0.08, 398), (0.40, 392), (0.62, 340)], 1.0)),
        ((0, 0.66, [(0, 318), (0.12, 356), (0.40, 398), (0.60, 452), (0.66, 446)], 1.0),)
    )[index]
    out = join(1.15, *((hoo(rng, line, long, 0.007), at, size) for at, long, line, size in calls))
    return yard(out, 0.25, 1.0, 0.16, 3000)


def hoot_far(rng, _):
    calls = ((0, 0.34, [(0, 330), (0.1, 372), (0.34, 350)], 0.8), (0.86, 0.14, [(0, 360), (0.05, 385), (0.14, 372)], 0.6), (1.04, 0.14, [(0, 360), (0.05, 385), (0.14, 372)], 0.75), (1.24, 0.85, [(0, 330), (0.1, 376), (0.5, 372), (0.85, 300)], 1.0))
    out = join(2.1, *((hoo(rng, line, long, 0.012), at, size) for at, long, line, size in calls))
    return low(afar(out, 2.9, [(0.43, -11, 900), (0.88, -16, 700)], 2.3, 1500, 0.40, 61), 1700, 1)


def owl_wings(rng, index):
    parts = []
    for step in range((4, 3)[index]):
        at = step * (0.125, 0.16)[index]
        size = (0.7, 1, 0.8, 0.5)[step]
        parts += [(burst(rng, 0.16, 90, 620, 0.030, 0.014, 1), at, 1.5 * size), (burst(rng, 0.12, 1400, 5200, 0.020, 0.010, 1), at + 0.012, 0.22 * size)]
    return join(0.62, *parts)


def paper(rng, seconds, flaps, lo=900, hi=6500):
    count = frames(seconds)
    t = clock(count)
    beat = np.cumsum(np.interp(t, [0, seconds], flaps)) / SR
    snap = np.exp(-(beat % 1) * 5) * (1 - np.exp(-(beat % 1) * 45)) * 1.5
    return even(noise(count, rng, -1.5, lo, hi)) * snap + grains(rng, seconds, 130, 2200, 8000, 9.0, 0.6, (0.0004, 0.0018))[:count] * 0.5 * snap


def letter(rng, index):
    drop = (0.30, 0.24)[index]
    flap = paper(rng, drop, ((17, 11), (21, 15))[index]) * np.linspace(0.4, 1, frames(drop))
    pat = [(burst(rng, 0.12, 260, 3200, 0.016, 0.0006, 1), drop, 1.7), (burst(rng, 0.10, 90, 420, 0.03, 0.001, 1), drop, 1.4), (burst(rng, 0.16, 1400, 6000, 0.045, 0.004, 1), drop + 0.02, 0.35)]
    seal = [(modes([310, 640, 1190], [1, 0.5, 0.25], [0.05, 0.03, 0.02], frames(0.12), 0.4), drop + 0.19, 0.9), (ring('box', ('B6', 'E7')[index], 0.5, rng, 0.42, 0.25), drop + 0.20, 0.42)]
    return join(drop + 0.66, (flap, 0, 0.55), *pat, *seal)


def whistle(rng, index):
    calls = (((0.0, 0.30, -3.0, 0.85), (0.56, 1.32, 0.0, 1.0)), ((0.0, 0.15, 0.0, 0.85), (0.33, 0.38, -3.0, 1.0)))[index]
    seconds = (2.15, 0.95)[index]
    parts = []
    for at, long, step, size in calls:
        last = 0.24 if long > 0.35 else 0.10
        count = frames(long + last)
        t = clock(count)
        bend = curve([(0, -3.4), (0.07, -0.4), (0.14, 0), (long * 0.8, 0.08), (long, -0.4), (long + last, -4.6 if last > 0.2 else -2.2)], count, 0.012) + step
        level = np.clip(t / 0.050, 0, 1) ** 0.8 * np.clip((long + last - t) / last, 0, 1) ** 1.4
        sway = 1 + 0.0042 * np.sin(TAU * 5.3 * t) * np.clip((t - 0.35) / 0.4, 0, 1)
        voice = np.zeros(count)
        for base, share in ((293.66, 1.0), (440.0, 0.74), (659.25, 0.42)):
            phase = np.cumsum(base * 2 ** (bend / 12) * sway * (1 + 0.0014 * drift(count, rng, 2, 9))) / SR
            voice += share * (np.sin(TAU * phase) + 0.26 * level * np.sin(TAU * 2 * phase + 0.5) + 0.30 * np.sin(TAU * 3 * phase + 0.4) + 0.08 * level * np.sin(TAU * 5 * phase + 0.9))
        steam = band(rng.standard_normal(count), 700, 4600, 1)
        chiff = band(rng.standard_normal(count), 1200, 6000, 1) * np.exp(-t / 0.035) * np.clip(t / 0.006, 0, 1)
        parts.append((soften(voice * level * 0.75, 1.5) + steam * level * 0.055 + chiff * 0.20, at, size))
    out = join(seconds, *parts)
    return afar(tone(high(out, 105, 2), ('high', 3500, -3)), seconds + (0.75, 0.5)[index], [(0.71, -16, 1500), (1.23, -21, 1000)], 1.5, 2600, 0.13, 62)


def chuff(rng, index):
    strong = (1.0, 0.62, 0.80, 0.55)[index]
    count = frames(0.40)
    t = clock(count)
    raw = rng.standard_normal(count)
    shape = np.clip(t / 0.007, 0, 1) * np.exp(-(t / (0.060 + 0.045 * strong)) ** 1.1) * np.clip(1 + 0.35 * drift(count, rng, 18, 90), 0.2, 2)
    stack = even(formant(raw, [(185, 70, 0), (420, 120, -3), (960, 260, -8), (2200, 700, -15)]))
    sigh = even(band(raw, 2200, 7000, 1)) * np.exp(-t / 0.028) * np.clip(t / 0.004, 0, 1)
    call = np.sin(TAU * np.cumsum((196, 185, 191, 183)[index] * (1 + 0.35 * np.exp(-t / 0.035))) / SR) * np.clip(t / 0.02, 0, 1) * np.exp(-t / 0.075)
    return join(0.42, (stack * shape, 0, 1.0), (sigh, 0, 0.42), (call, 0, 0.75 * strong), (drum(112, 60, 0.03, 0.05, 0.38), 0, 0.6 * strong))


def brakes(rng, _):
    seconds = 2.2
    count = frames(seconds)
    t = clock(count)
    f = curve([(0, 1190), (0.5, 1130), (1.4, 900), (1.95, 720), (seconds, 610)], count, 0.05) * (1 + 0.006 * drift(count, rng, 5, 40))
    phase = np.cumsum(f) / SR
    turn = np.cumsum(np.interp(t, [0, seconds], [13, 2.5])) / SR
    pulse = 0.62 + 0.38 * np.sin(TAU * turn) ** 2
    cry = sum(size * np.sin(TAU * k * phase + k) for k, size in ((1, 1.0), (2.01, 0.34), (3.03, 0.20), (4.06, 0.07))) * np.clip(1 + 0.4 * drift(count, rng, 15, 70), 0.2, 2)
    grind = even(noise(count, rng, -3.5, 180, 2400)) * np.clip(1 + 0.5 * drift(count, rng, 8, 40), 0, 2)
    level = np.clip(t / 0.22, 0, 1) * np.interp(t, [0, 1.3, 2.05, seconds], [0.7, 1, 0.75, 0])
    stop = join(seconds + 0.3, (drum(80, 42, 0.05, 0.10, 0.5), 2.08, 1.3), (plate(rng, 210, 2300, 14, 0.10, 0.3), 2.08, 0.55))
    return stop + join(seconds + 0.3, ((cry * 0.34 + grind * 0.5) * pulse * level, 0, 1.0))


def steam(rng, index):
    seconds = (1.5, 0.8)[index]
    count = frames(seconds)
    t = clock(count)
    raw = rng.standard_normal(count)
    lean = np.clip(t / seconds, 0, 1) ** 0.6
    jet = even(band(raw, 2100, 8200, 1)) * (1 - 0.7 * lean) + even(band(raw, 700, 3600, 1)) * lean * 0.8
    level = np.clip(t / 0.03, 0, 1) * np.exp(-t / (0.42, 0.20)[index]) * np.clip((seconds - t) / 0.2, 0, 1)
    return join(seconds, (jet * level * np.clip(1 + 0.18 * drift(count, rng, 10, 50), 0, 2), 0, 1.0), (burst(rng, 0.3, 90, 620, 0.06, 0.010, 1), 0, 1.4))


def bells(rng, beats, ringing, seconds, shine=1.0):
    ratios = np.array([0.5, 1, 1.19, 1.503, 2.0, 2.52, 3.01, 4.12])
    amps = np.array([.42, .75, .32, .22, 1.0, .20 * shine, .30 * shine, .12 * shine])
    lengths = np.array([1.5, 1.2, 0.9, 0.7, 0.85, 0.45, 0.4, 0.22]) * ringing
    parts = []
    for at, pitch, size in beats:
        base = float(hz(pitch)) / 2
        parts.append((modes(base * ratios * rng.normal(1, 0.001, 8), amps * size, lengths, frames(ringing * 1.7), rng.uniform(0, 1.2, 8)), at, 1.0))
        parts.append((modes(base * ratios[:5] * 1.0035, amps[:5] * size * 0.45, lengths[:5], frames(ringing * 1.7)), at, 1.0))
        parts.append((burst(rng, 0.03, 1200, 8000, 0.003), at, 0.55 * size))
    return fade(join(seconds, *parts), 0.0004, seconds * 0.3)


def station_bell(rng, _):
    return yard(bells(rng, ((0, 'A5', 1.0), (0.46, 'A5', 0.85)), 1.2, 1.9, 0.8), 0.1, 1.0, 0.12, 5000)


def crossing_bell(rng, _):
    return bells(rng, ((0, 'E6', 0.95), (0.45, 'B5', 1.0)), 0.5, 1.15, 0.7)


def rail_clack(rng, index):
    gap = (0.105, 0.128, 0.09)[index]
    parts = []
    for at, size in ((0, 1.0), (gap, 0.8)):
        base = 455 * float(rng.uniform(0.94, 1.06))
        parts += [(modes(base * np.array([1, 2.32, 4.1, 6.3]), [1, 0.55, 0.32, 0.14], [0.055, 0.034, 0.02, 0.012], frames(0.16), rng.uniform(0, 1, 4)), at, 0.9 * size), (burst(rng, 0.05, 700, 6500, 0.0032), at, 1.0 * size), (drum(150, 84, 0.02, 0.030, 0.2), at, 0.5 * size)]
    return join(0.34, *parts)


def bark(rng, line, shapes, moments, level, rough=1.0, air=0.35, scale=1.0, split=0.35, chest=0.55):
    seconds = line[-1][0]
    count = frames(seconds)
    phase = turns(curve(line, count, 0.010), rng, 0.045 * rough)
    source = even(flow(phase, rng, 0.30 * rough, split))
    raw = source + even(np.diff(source, prepend=0)) * 0.8 + even(noise(count, rng, -1.5, 300, 6000)) * air * np.clip(low(np.abs(source), 200, 1), 0, 1.6)
    voice = even(high(speak(raw, [MOUTH[name] for name in shapes], moments, scale), 90, 1))
    return soften((voice + chest * np.sin(TAU * phase)) * curve(level, count, 0.004), 1.8)


def air_ring(rng, size):
    return join(0.6, (drum(150, 74, 0.05, 0.10, 0.5), 0, 0.9 * size), (burst(rng, 0.4, 110, 520, 0.07, 0.006, 1), 0, 1.0 * size))


def bark_try(rng, index):
    lift = (1.0, 1.08)[index]
    line = [(0, 205 * lift), (0.05, 300 * lift), (0.13, 356 * lift), (0.24, 392 * lift), (0.33, 300 * lift)]
    voice = bark(rng, line, ('r', 'a', 'ae', 'i'), (0.0, 0.055, 0.16, 0.27), [(0, 0), (0.018, 0.9), (0.10, 1), (0.22, 0.85), (0.33, 0)], 0.9, 0.3, 0.98)
    out = join(0.62, (burst(rng, 0.03, 2400, 7500, 0.006), 0, 1.2), (voice, 0.022, 1.0), (air_ring(rng, 0.55), 0.03, 1.0))
    return yard(out, 0.25, 0.9, 0.22, 3400, 63)


def bark_catch(rng, index):
    drop = (1.0, 0.94)[index]
    line = [(0, 150 * drop), (0.04, 224 * drop), (0.10, 238 * drop), (0.20, 172 * drop)]
    voice = bark(rng, line, ('e', 'ae', 'a'), (0.0, 0.05, 0.17), [(0, 0), (0.010, 1), (0.12, 1), (0.175, 0.35), (0.20, 0)], 1.1, 0.45, 0.86, 0.45)
    out = join(0.62, (burst(rng, 0.03, 1100, 3600, 0.007), 0, 1.7), (voice, 0.020, 1.0), (burst(rng, 0.03, 700, 5000, 0.003), 0.218, 2.2), (burst(rng, 0.12, 2100, 6200, 0.030, 0.004), 0.226, 0.85), (air_ring(rng, 0.75), 0.02, 1.0))
    return yard(out, 0.25, 0.9, 0.22, 3000, 64)


def bark_finally(rng, index):
    slow = (1.0, 1.12)[index]
    line = [(0, 74), (0.07 * slow, 112), (0.22 * slow, 118), (0.34 * slow, 92), (0.44 * slow, 98), (0.58 * slow, 80), (0.72 * slow, 74), (0.95 * slow, 52)]
    moments = [at * slow for at in (0.0, 0.08, 0.24, 0.34, 0.45, 0.60, 0.80)]
    level = [(0, 0), (0.03, 0.8), (0.14 * slow, 1), (0.30 * slow, 0.75), (0.35 * slow, 0.5), (0.45 * slow, 0.85), (0.56 * slow, 0.55), (0.68 * slow, 0.62), (0.95 * slow, 0)]
    voice = tone(bark(rng, line, ('w', 'a', 'i', 'n', 'a', 'n', 'i'), moments, level, 0.9, 0.4, 0.80, 0.30, 0.55), ('high', 800, 5))
    puff = burst(rng, 0.10, 900, 4800, 0.040, 0.02, 1)
    sigh = even(noise(frames(0.55), rng, -3.5, 180, 2200)) * arch(frames(0.55), 0.12, 0.42, 1.4)
    out = join(1.6 * slow, (puff, 0, 0.7), (voice, 0.055, 1.0), (air_ring(rng, 0.8), 0.07, 1.0), (sigh, 0.98 * slow, 0.16))
    return yard(out, 0.1, 1.0, 0.22, 2400, 65)


def dog_snore(rng, _):
    draw, give = 1.15, 1.35
    count = frames(draw)
    t = clock(count)
    flap = np.cumsum(np.interp(t, [0, draw], [19, 27])) / SR
    rattle = np.exp(-(flap % 1) * 4.2) * (1 - np.exp(-(flap % 1) * 30)) * 1.5
    raw = even(noise(count, rng, -3.0, 90, 2600))
    hum = even(flow(turns(np.interp(t, [0, draw], [62, 78]), rng, 0.05), rng, 0.4, 0.4))
    inhale = even(formant(raw * 0.8 + hum * 0.7, [(210, 70, 0), (560, 110, -4), (1250, 220, -11)])) * rattle * np.sin(np.pi * np.clip(t / draw, 0, 1)) ** 0.8
    size = frames(give)
    s = clock(size)
    lips = 1 - 0.75 * np.clip(0.5 + 0.5 * np.sin(TAU * np.cumsum(np.interp(s, [0, 0.4, give], [17, 13, 9])) / SR), 0, 1) * np.clip(1 - s / 0.9, 0, 1)
    puff = even(noise(size, rng, -3.6, 120, 1900)) * np.clip(s / 0.10, 0, 1) * np.exp(-np.maximum(0, s - 0.12) / 0.38) * lips
    pipe = np.sin(TAU * np.cumsum(np.interp(s, [0, 0.4, give], [690, 640, 470])) / SR) * np.clip((s - 0.18) / 0.2, 0, 1) * np.exp(-np.maximum(0, s - 0.3) / 0.33) * 0.10
    return join(draw + 0.18 + give, (inhale, 0, 1.0), (puff + pipe, draw + 0.18, 0.8))


def planks(rng, slow, fast, seconds, base):
    beat = np.cumsum(np.linspace(slow, fast, frames(seconds))) / SR
    parts = []
    for k in range(1, int(beat[-1]) + 1):
        at = float(np.searchsorted(beat, k)) / SR
        size = float(rng.uniform(0.55, 1.0)) * np.sin(np.pi * at / seconds) ** 0.8
        pitch = base * float(rng.uniform(0.94, 1.07)) * (1.0, 1.19)[k % 2]
        parts.append((modes(pitch * np.array([1, 2.13, 3.42, 5.6]), np.array([1, 0.6, 0.34, 0.14]) * size, [0.034, 0.021, 0.013, 0.007], frames(0.14), rng.uniform(0, 1, 4)), at, 1.0))
    return join(seconds + 0.14, *parts), beat


def house_snore(rng, _):
    draw, give, rest = 1.55, 1.95, 0.22
    boards, beat = planks(rng, 9, 17, draw, 212)
    count = len(beat)
    t = clock(count)
    flap = np.exp(-(beat % 1) * 3.4) * (1 - np.exp(-(beat % 1) * 24)) * 1.5
    breath = even(formant(even(noise(count, rng, -3.0, 80, 2600)), [(180, 60, 0), (440, 110, -3), (1020, 220, -9)])) * flap * np.sin(np.pi * t / draw) ** 0.8
    creak = slips(rng, 0.6, [(0, 24), (0.34, 62), (0.6, 38)], [(620, 60, 0), (1130, 100, -3), (1760, 150, -8)], 0.25) * swell(frames(0.6), 0.2, 0.25)
    size = frames(give)
    s = clock(size)
    pitch = curve([(0, 690), (0.15, 930), (0.5, 905), (1.1, 640), (1.4, 610), (1.72, 745), (give, 770)], size, 0.05) * (1 + 0.012 * np.sin(TAU * 5.4 * s) * np.clip((s - 0.3) / 0.3, 0, 1))
    keyhole = (np.sin(TAU * np.cumsum(pitch) / SR) + 0.5 * veil(rng, pitch, 45)) * np.clip(s / 0.10, 0, 1) * np.interp(s, [0, 0.45, 1.15, 1.6, give], [0.7, 1.0, 0.45, 0.6, 0])
    lips = 1 - 0.8 * np.clip(0.5 + 0.5 * np.sin(TAU * np.cumsum(np.interp(s, [0, give], [16, 7])) / SR), 0, 1) * np.clip(1 - s / 1.1, 0, 1)
    puff = even(noise(size, rng, -3.4, 120, 2300)) * np.clip(s / 0.07, 0, 1) * np.exp(-np.maximum(0, s - 0.1) / 0.42) * lips
    return join(draw + rest + give, (boards, 0, 0.75), (breath, 0, 0.8), (even(creak), draw - 0.52, 0.22), (puff, draw + rest, 0.62), (keyhole, draw + rest, 0.34))


def house_huff(rng, _):
    draw = 0.30
    boards, beat = planks(rng, 24, 34, draw, 240)
    count = len(beat)
    t = clock(count)
    flap = np.exp(-(beat % 1) * 2.6) * (1 - np.exp(-(beat % 1) * 20)) * 1.5
    gasp = even(formant(even(noise(count, rng, -1.8, 160, 4200)), [(320, 90, 0), (900, 200, -2), (2100, 420, -6)])) * flap * np.clip(t / 0.03, 0, 1) * np.linspace(0.6, 1, count)
    ask = bark(rng, [(0, 104), (0.07, 142), (0.17, 150), (0.34, 214)], ('n', 'ae', 'n'), (0, 0.10, 0.27), [(0, 0), (0.025, 1), (0.22, 0.85), (0.34, 0)], 0.6, 0.3, 0.74, 0.25)
    chew = [bark(rng, [(0, 92 * drop), (0.09, 122 * drop), (0.25, 84 * drop)], ('n', 'a', 'n'), (0, 0.11, 0.22), [(0, 0), (0.03, 0.8), (0.13, 1), (0.25, 0)], 0.6, 0.22, 0.72, 0.25) for drop in (1.0, 0.9)]
    clack = [modes(pitch * np.array([1, 2.13, 3.42, 5.6]), [1, 0.6, 0.34, 0.14], [0.05, 0.03, 0.018, 0.01], frames(0.24), rng.uniform(0, 1, 4)) + join(0.24, (burst(rng, 0.03, 600, 6000, 0.003), 0, 0.6)) for pitch in (265, 212)]
    out = join(1.62, (boards, 0, 0.8), (gasp, 0, 0.9), (ask, 0.36, 1.15), (clack[0], 0.78, 0.9), (clack[1], 0.90, 0.75), (chew[0], 1.02, 0.6), (chew[1], 1.31, 0.45))
    return yard(out, 0.15, 0.8, 0.14, 3200, 67)


def dog_whimper(rng, _):
    parts = []
    for at, base, size, steps in ((0, 640, 0.75, 4), (0.07, 470, 0.9, 3), (0.16, 300, 1.0, 3)):
        for step in range(steps):
            long = 0.17 + 0.05 * step
            pitch = base * (1 - 0.10 * step)
            line = [(0, pitch * 0.86), (0.035, pitch * 1.22), (long * 0.6, pitch), (long, pitch * 0.74)]
            cry = bark(rng, line, ('w', 'i', 'w'), (0, 0.05, long), [(0, 0), (0.02, 1), (long * 0.6, 0.8), (long, 0)], 0.5, 0.12, (1.05, 0.9, 0.78)[(0, 0.07, 0.16).index(at)], 0.1, 0.5)
            parts.append((cry, at + step * (0.25 + at * 0.2), size * 0.8 ** step))
    return yard(join(1.5, *parts), 0.2, 0.9, 0.2, 3400, 66)


def throaty(rng, phase, lo, hi):
    return even(band(rng.standard_normal(len(phase)), lo, hi, 1)) * np.clip(np.sin(TAU * phase / 2), 0, 1) ** 1.5


def dog_growl(rng, _):
    seconds = 1.6
    count = frames(seconds)
    voice, phase = beast(rng, [(0, 72), (0.6, 88), (1.1, 82), (seconds, 66)], [(0, 0.05), (0.8, 0.35), (seconds, 0.1)], count, (0.6, [(0, 20), (seconds, 25)]), 0.36, 0.45, 0.0, 1.8, 0.5, 0.35, 0.8)
    return (voice + throaty(rng, phase, 620, 2600) * 0.42) * swell(count, 0.22, 0.45)


def link(rng, base, size):
    clip = modes(base * np.array([1, 1.58, 2.37, 3.6, 5.1]) * rng.normal(1, 0.012, 5), np.array([1, .75, .5, .28, .14]) * size, [0.085, 0.06, 0.042, 0.028, 0.016], frames(0.26), rng.uniform(0, 1.3, 5))
    return join(0.26, (clip, 0, 1.0), (burst(rng, 0.03, 900, 8000, 0.0022), 0, 0.9 * size))


def chain_clink(rng, index):
    parts, at = [], 0.0
    for _ in range((5, 3, 6)[index]):
        parts.append((link(rng, float(rng.uniform(620, 1350)), float(rng.uniform(0.4, 1.0)) * np.exp(-at / 0.4)), at, 1.0))
        at += float(rng.uniform(0.035, 0.11))
    return join(0.62, *parts, (burst(rng, 0.2, 90, 380, 0.03, 0.002, 1), 0, 0.5))


def chain_taut(rng, _):
    parts, at, gap = [], 0.0, 0.085
    while at < 0.42:
        parts.append((link(rng, float(rng.uniform(650, 1500)), 0.35 + 0.9 * at), at, 1.0))
        at += gap
        gap = max(0.013, gap * 0.80)
    hit = 0.44
    parts += [(plate(rng, 172, 3600, 26, 0.32, 0.8, 0.25, 0.25), hit, 1.4), (drum(120, 46, 0.05, 0.12, 0.5), hit, 1.9), (burst(rng, 0.05, 500, 7000, 0.006), hit, 1.8), (burst(rng, 0.3, 140, 900, 0.05, 0.002, 1), hit, 1.0), (link(rng, 940, 0.6), hit + 0.09, 1.0), (link(rng, 1210, 0.4), hit + 0.17, 1.0)]
    return yard(join(1.15, *parts), 0.05, 0.8, 0.14, 3600)


def howling(rng, line, level, moments, shapes, scale=1.0, ghost=0.18, shake=0.0075):
    seconds = line[-1][0]
    count = frames(seconds)
    t = clock(count)
    late = np.clip((t / seconds - 0.30) / 0.25, 0, 1) * np.clip((1 - t / seconds) / 0.12, 0, 1)
    f = np.exp(curve([(at, np.log(value)) for at, value in line], count, 0.045))
    f = f * (1 + shake * np.sin(TAU * np.cumsum(4.7 * (1 + 0.10 * drift(count, rng, 0.3, 1.5))) / SR) * late + 0.0030 * drift(count, rng, 1.5, 7) + 0.0014 * drift(count, rng, 9, 35))
    size = curve(level, count, 0.05)
    phase = np.cumsum(f) / SR
    source = np.zeros(count)
    for k in range(1, 15):
        source += np.sin(TAU * k * phase + 0.4 * k * k) * k ** -1.05 * np.clip(0.35 + size, 0, 1.2) ** (0.5 * (k - 1)) * np.clip((9000 - k * f) / 2000, 0, 1)
    source += even(band(rng.standard_normal(count), 250, 3800, 1)) * 0.035 * (1 + np.sin(TAU * phase))
    voice = even(speak(source, [SONG[name] for name in shapes], moments, scale))
    pure = np.sin(TAU * phase)
    shadow = np.sin(TAU * phase / 2 + 0.5) * np.clip(1 + 0.4 * drift(count, rng, 4, 18), 0, 2) + hiss(count, rng, 45) * np.sin(TAU * phase / 2) * 0.5
    return (voice * 0.70 + pure * 0.62 + shadow * ghost) * size


def howl(rng, index):
    line, level, moments = (
        ([(0, 162), (0.30, 193), (0.95, 310), (1.35, 332), (2.35, 327), (2.95, 314), (3.45, 254), (3.85, 176)], [(0, 0), (0.22, 0.32), (0.9, 0.86), (1.6, 1), (2.8, 0.88), (3.4, 0.58), (3.85, 0)], (0, 0.7, 1.5, 2.6, 3.7)),
        ([(0, 196), (0.35, 246), (0.80, 292), (1.42, 294), (1.52, 393), (2.45, 389), (3.05, 372), (3.55, 292), (4.05, 174)], [(0, 0), (0.25, 0.4), (0.8, 0.8), (1.40, 0.74), (1.56, 0.92), (2.4, 1), (3.1, 0.78), (3.6, 0.50), (4.05, 0)], (0, 0.6, 1.7, 2.9, 3.9)),
        ([(0, 220), (0.25, 294), (0.95, 330), (1.30, 432), (1.75, 440), (2.05, 405), (2.30, 371), (2.95, 368), (3.45, 292), (3.95, 196)], [(0, 0), (0.18, 0.45), (0.9, 0.72), (1.35, 1), (1.8, 0.94), (2.2, 0.70), (2.6, 0.80), (3.1, 0.62), (3.55, 0.42), (3.95, 0)], (0, 0.5, 1.45, 2.5, 3.8))
    )[index]
    out = howling(rng, line, level, moments, ('u', 'o', 'a', 'o', 'u'), (0.92, 0.90, 0.95)[index])
    return afar(out, line[-1][0] + 1.35, [(0.62, -10, 1600), (1.27, -15, 1100)], 3.1, 2400, 0.25, 67 + index)


def howl_far(rng, _):
    first = howling(rng, [(0, 196), (0.8, 331), (1.7, 322), (2.4, 220)], [(0, 0), (0.6, 0.9), (1.6, 0.9), (2.4, 0)], (0, 0.8, 2.3), ('u', 'a', 'u'), 0.95, 0.05)
    second = howling(rng, [(0, 150), (0.9, 247), (2.0, 239), (2.9, 150)], [(0, 0), (0.7, 0.9), (1.9, 0.9), (2.9, 0)], (0, 0.9, 2.7), ('u', 'a', 'u'), 0.85, 0.05)
    out = join(4.1, (first, 0, 0.9), (second, 1.2, 0.8))
    return high(low(afar(out, 5.0, [(0.61, -8, 1300), (1.22, -12, 900)], 3.6, 1700, 0.55, 69), 2300, 1), 130, 2)


def wolf_growl(rng, _):
    seconds = 1.75
    count = frames(seconds)
    t = clock(count)
    voice, phase = beast(rng, [(0, 54), (0.6, 66), (1.2, 74), (seconds, 58)], [(0, 0.05), (0.9, 0.55), (seconds, 0.2)], count, (0.5, [(0, 24), (seconds, 33)]), 0.30, 0.65, 0.35, 2.2, 0.6, 0.5, 1.0)
    teeth = throaty(rng, phase, 1700, 5200) * np.clip((t - 0.4) / 0.5, 0, 1)
    return (voice + teeth * 0.22) * swell(count, 0.25, 0.5)


def wolf_breath(rng, _):
    parts = []
    for at, long, size in ((0, 0.10, 0.7), (0.17, 0.12, 0.9)):
        parts.append((even(formant(rng.standard_normal(frames(long)), [(1150, 300, 0), (2700, 500, -4), (4300, 900, -10)])) * arch(frames(long), 0.02, 0.05), at, 0.5 * size))
    count = frames(1.0)
    t = clock(count)
    give = even(formant(noise(count, rng, -1.0, 150, 7000), [(330, 120, 0), (900, 260, -5), (2400, 600, -12)])) * np.clip(t / 0.12, 0, 1) * np.exp(-np.maximum(0, t - 0.15) / 0.28)
    frost = grains(rng, 0.7, 45, 3500, 9000, 0.4, 0.6, (0.0006, 0.003))
    return join(1.45, *parts, (give, 0.42, 0.8), (frost, 0.6, 0.10))


def wolf_snap(rng, index):
    base = (1420, 1260)[index]
    clack = lambda size: join(0.12, (modes(base * np.array([1, 1.71, 2.6, 4.2]) * rng.normal(1, 0.015, 4), np.array([1, .8, .5, .25]) * size, [0.022, 0.016, 0.011, 0.007], frames(0.1), rng.uniform(0, 1, 4)), 0, 1.0), (burst(rng, 0.03, 900, 9000, 0.0018), 0, 2.0 * size))
    rush = even(noise(frames(0.10), rng, -1.5, 500, 5000)) * np.linspace(0, 1, frames(0.10)) ** 2.5
    count = frames(0.24)
    grunt, _ = beast(rng, [(0, 96), (0.24, 62)], [(0, 0.5), (0.24, 0.05)], count, (0.4, [(0, 34), (0.24, 28)]), 0.3, 0.4)
    out = join(0.5, (rush, 0, 0.30), (clack(1.0), 0.10, 1.0), (clack(0.6), 0.112, 1.0), (drum(150, 66, 0.03, 0.05, 0.3), 0.10, 0.8), (grunt * swell(count, 0.03, 0.16), 0.13, 0.42))
    return yard(out, 0.12, 0.8, 0.16, 3600)


def aether_call(rng, index):
    seconds, bend, peaks, tune, crest = (
        (3.9, [(0, -5.0), (0.75, -0.2), (1.1, 0), (2.5, 0.2), (3.2, -1.6), (3.9, -5.5)], [(0, 0), (0.7, 0.8), (1.6, 1), (2.6, 0.85), (3.9, 0)], [(0, -5), (0.6, 0), (1.05, 7), (1.55, 9), (2.6, 9), (3.2, 7), (3.9, 0)], [(0.4, 0), (1.1, 0.7), (1.8, 1), (2.7, 0.8), (3.8, 0)]),
        (2.1, [(0, -4.0), (0.4, 0), (1.0, 0), (1.5, 2.0), (2.1, 2.2)], [(0, 0), (0.35, 0.9), (1.2, 1), (2.1, 0)], [(0, 0), (0.35, 5), (0.9, 7), (1.35, 12), (2.1, 14)], [(0.1, 0), (0.6, 0.8), (1.5, 1), (2.1, 0)])
    )[index]
    count = frames(seconds)
    slide, level = curve(bend, count, 0.06), curve(peaks, count, 0.08)
    out = np.zeros(count)
    for order, (pitch, size) in enumerate((('D3', 0.62), ('A3', 0.95), ('E4', 1.0), ('B4', 0.72), ('F#5', 0.44), ('C#6', 0.16))):
        late = 0.055 * order
        own = np.interp(clock(count) - late, clock(count), level, left=0)
        path = np.interp(clock(count) - late, clock(count), slide, left=slide[0])
        for side in (-1, 1):
            f = hz(pitch) * 2 ** ((path + side * 0.045) / 12) * (1 + 0.0035 * np.sin(TAU * (4.3 + 0.25 * order) * clock(count) + side) * own)
            out += bowl(rng, f, own, 0.13 * order + 0.31 * side, 1.3 + 0.35 * order) * size * 0.5
    choir = howling(rng, [(at, 146.8 * 2 ** (step / 12)) for at, step in bend], peaks, (0, seconds * 0.4, seconds), ('u', 'a', 'u'), 0.95, 0.30, 0.004)
    song = curve(tune, count, 0.07)
    lead = bowl(rng, 440 * 2 ** (song / 12) * (1 + 0.004 * np.sin(TAU * 4.8 * clock(count)) * level), np.interp(clock(count), *zip(*crest)), 0.3, 1.1, 0.05)
    taps = [(ring('glass', pitch, 0.4, rng, 1.6, 0.9), 0.12 + 0.17 * order, 0.30 - 0.03 * order) for order, pitch in enumerate(('D5', 'A5', 'E6', 'B6'))]
    whole = join(seconds, (out + choir * 0.34 + lead * 0.55, 0, 1.0), *taps)
    return afar(high(whole, 100, 2), seconds + 1.2, [(0.55, -13, 2600)], 3.2, 4200, 0.30, 71)


def aether_step(rng, index):
    pitches = (('D5', 'A5', 'E6'), ('E5', 'B5', 'F#6'), ('A4', 'E5', 'B5'))[index]
    count = frames(0.5)
    t = clock(count)
    f = 92 + 150 * np.clip(t / 0.20, 0, 1) ** 1.6
    blob = np.sin(TAU * np.cumsum(f) / SR) * np.clip(t / 0.012, 0, 1) * np.exp(-t / 0.085)
    plop = np.sin(TAU * np.cumsum(250 + 520 * np.clip((t - 0.03) / 0.10, 0, 1) ** 1.4) / SR) * np.clip((t - 0.03) / 0.01, 0, 1) * np.exp(-np.maximum(0, t - 0.03) / 0.035)
    ripple = droplets(rng, 0.8, 26, 700, 2600, 0.22, 0.10)
    bell = [(ring('glass', pitch, velocity, rng, 1.5, 0.8), 0.045 + 0.012 * order, size) for order, (pitch, velocity, size) in enumerate(zip(pitches, (0.7, 0.5, 0.4), (0.62, 0.40, 0.22)))]
    sheet = even(noise(frames(0.7), rng, -2.5, 300, 4200)) * arch(frames(0.7), 0.05, 0.6, 2.2)
    out = join(1.6, (blob, 0, 1.7), (plop, 0, 0.55), (ripple, 0, 0.22), (sheet, 0.02, 0.12), *bell)
    return yard(out, 0.25, 2.2, 0.26, 3600, 72 + index)


def starfall(rng, index):
    scale = ('F#7', 'E7', 'D7', 'B6', 'A6', 'F#6', 'E6', 'D6', 'B5', 'A5')
    scale = scale if index == 0 else scale[::-1]
    parts = []
    for step in range(15):
        at = 0.9 * (step / 15) ** 0.9 + float(rng.uniform(0, 0.03))
        pitch = scale[min(9, int(step * 10 / 15 + rng.uniform(0, 1.2)))]
        parts.append((ring('glass', pitch, float(rng.uniform(0.2, 0.7)), rng, 0.5, 0.3), at, float(rng.uniform(0.35, 1.0)) * 0.5))
    dust = grains(rng, 1.1, 90, 5000, 11000, 0.7, 0.6, (0.0005, 0.003))
    return yard(join(1.45, *parts, (dust, 0, 0.09)), 0.15, 1.6, 0.22, 7000, 74)


def griffin_cry(rng, index):
    seconds, line = ((1.15, [(0, 760), (0.09, 1130), (0.35, 1060), (0.8, 860), (1.15, 560)]), (0.95, [(0, 700), (0.07, 980), (0.20, 900), (0.28, 1180), (0.6, 960), (0.95, 600)]))[index]
    count = frames(seconds)
    t = clock(count)
    phase = turns(curve(line, count, 0.012), rng, 0.025)
    rasp = 0.70 + 0.30 * np.sin(TAU * np.cumsum(46 * (1 + 0.15 * drift(count, rng, 3, 12))) / SR)
    source = sum(np.sin(TAU * k * phase + k * k * 0.3) * size for k, size in enumerate((1.0, 0.8, 0.62, 0.36, 0.22, 0.12), 1))
    voice = even(formant(source + even(band(rng.standard_normal(count), 900, 5200, 1)) * 0.30, [(980, 260, 0), (1950, 380, -2), (3100, 520, -7)])) * rasp
    chest, _ = beast(rng, [(0, 88), (0.25, 126), (seconds, 70)], [(0, 0.2), (0.3, 1), (seconds, 0.2)], count, (0.5, [(0, 28), (seconds, 20)]), 0.35, 0.3, 0.3, 1.8)
    level = np.clip(t / 0.03, 0, 1) * np.clip((seconds - t) / (seconds * 0.55), 0, 1) ** 1.1
    return afar(soften((voice * 0.62 + chest * 0.5) * level, 1.4), seconds + 0.85, [(0.33, -12, 2400), (0.70, -17, 1500)], 2.0, 3000, 0.24, 75)


def griffin_roar(rng, _):
    seconds = 1.55
    count = frames(seconds)
    t = clock(count)
    line = [(0, 96), (0.13, 166), (0.45, 158), (1.0, 122), (seconds, 72)]
    lion, phase = beast(rng, line, [(0, 0.15), (0.16, 1), (1.05, 0.85), (seconds, 0.25)], count, (0.62, [(0, 34), (0.6, 27), (seconds, 16)]), 0.20, 0.34, 0.35, 2.0)
    throat = throaty(rng, phase, 700, 3400)
    beak = turns(curve([(0, 560), (0.13, 996), (0.45, 948), (1.0, 732), (seconds, 430)], count, 0.012), rng, 0.03)
    edge = even(formant(sum(np.sin(TAU * k * beak + k * k * 0.3) * size for k, size in enumerate((1.0, 0.8, 0.55, 0.3, 0.16), 1)), [(1050, 280, 0), (2100, 420, -3), (3300, 560, -9)]))
    edge *= np.clip((t - 0.06) / 0.10, 0, 1) * np.clip((1.25 - t) / 0.55, 0, 1) * (0.62 + 0.38 * np.sin(TAU * phase / 3))
    gust = even(noise(count, rng, -2.6, 240, 3600)) * np.clip((t - 0.2) / 0.5, 0, 1) * np.clip((seconds - t) / 0.7, 0, 1) ** 1.2
    whole = (lion + throat * 0.45 + edge * 0.46 + gust * 0.12) * np.interp(t, [0, 0.05, 0.2, 0.7, 1.1, seconds], [0, 0.75, 1, 0.8, 0.42, 0])
    whole = join(seconds, (whole, 0, 1.0), (drum(150, 58, 0.06, 0.14, 0.6), 0.03, 0.8))
    return afar(soften(whole, 1.5), seconds + 0.75, [(0.36, -13, 2300), (0.74, -18, 1500)], 1.9, 2800, 0.24, 76)


def griffin_purr(rng, _):
    seconds = 1.7
    count = frames(seconds)
    voice, _ = beast(rng, [(0, 58), (0.8, 70), (seconds, 60)], [(0, 0), (0.8, 0.18), (seconds, 0)], count, (0.88, [(0, 21), (0.9, 25), (seconds, 21)]), 0.28, 0.4, 0.0, 1.5, 0.6, 0.3, 0.4)
    t = clock(count)
    trill = np.sin(TAU * np.cumsum(np.interp(t, [0, 0.9, seconds], [587, 740, 659])) / SR) * np.clip(np.sin(TAU * np.cumsum(np.interp(t, [0, 0.9, seconds], [21, 25, 21])) / SR), 0, 1) ** 2
    return (voice + trill * 0.26) * swell(count, 0.3, 0.6)


def wing_beat(rng, index):
    long = (0.62, 0.70, 0.56)[index]
    count = frames(long)
    t = clock(count)
    push = (0.13, 0.15, 0.11)[index]
    air = even(noise(count, rng, -4.0, 38, 760)) * np.clip(t / push, 0, 1) ** 2.2 * np.exp(-np.maximum(0, t - push) / 0.085)
    feather = even(noise(count, rng, -2.0, 700, 5200)) * np.clip(t / push, 0, 1) ** 2 * np.exp(-np.maximum(0, t - push) / 0.11) * np.clip(1 + 0.8 * drift(count, rng, 22, 70), 0, 2.4)
    return join(long, (air, 0, 1.1), (feather, 0, 0.42), (drum(76, 40, 0.05, 0.09, 0.4), push - 0.02, 0.6))


def claws(rng, index):
    parts = []
    for order, at in enumerate((0, 0.05, 0.13, 0.17) if index == 0 else (0, 0.035, 0.09, 0.16)):
        long = float(rng.uniform(0.09, 0.17))
        count = frames(long)
        path = curve([(0, float(rng.uniform(2300, 3100))), (long, float(rng.uniform(1500, 2000)))], count)
        parts += [(veil(rng, path, 420) * arch(count, 0.006, long * 0.8), at, 0.45), (modes([float(rng.uniform(1700, 2500)), 3900], [1, 0.5], [0.014, 0.008], frames(0.06)), at, 0.9)]
    return yard(join(0.62, *parts, (drum(110, 58, 0.04, 0.07, 0.4), 0.02, 0.9), (burst(rng, 0.25, 90, 700, 0.045, 0.003, 1), 0.02, 1.1), (grains(rng, 0.4, 60, 1200, 6000, 0.16), 0.1, 0.12)), 0.1, 0.9, 0.16, 3600)


def cloak(rng, open_):
    seconds = 1.05 if open_ else 0.9
    count = frames(seconds)
    t = clock(count)
    k = t / seconds
    raw = even(noise(count, rng, -2.2, 160, 9000))
    delay = 0.0072 * (1 - k) ** 1.7 + 0.00022 if open_ else 0.00022 + 0.0072 * k ** 1.5
    ghost = even(sweep(raw, delay))
    level = np.sin(np.pi * np.clip(k, 0, 1) ** (0.8 if open_ else 1.1)) ** 1.3
    flaps = join(seconds, *((burst(rng, 0.16, 150, 1400, 0.030, 0.008, 1), at, size) for at, size in ((0.05, 1.0), (0.17, 0.7), (0.30, 0.45))))
    glide = hz(57) * 2 ** (np.interp(k, [0, 1], [0, 1.6]) if open_ else np.interp(k, [0, 1], [1.4, -0.6]))
    whisper = veil(rng, glide * 2, 26) * level
    out = join(seconds + 0.55, (ghost * level, 0, 0.55), (flaps, 0, 1.1 if open_ else 0.8), (whisper, 0, 0.35))
    notes = ((0.50, 'A5', 0.5), (0.60, 'E6', 0.65), (0.72, 'B6', 0.45)) if open_ else ((0.12, 'E6', 0.4), (0.26, 'B5', 0.4), (0.44, 'F#5', 0.3))
    shine = join(seconds + 0.55, *((ring('glass', pitch, size, rng, 0.75, 0.4), at, 0.42 * size) for at, pitch, size in notes))
    return yard(out + shine, 0.0, 1.2, 0.18, 5200, 76)


def cloak_open(rng, _):
    return cloak(rng, True)


def cloak_close(rng, _):
    return fade(cloak(rng, False), 0.001, 0.4)


def lantern(rng, _):
    seconds = 2.6
    count = frames(seconds)
    t = clock(count)
    hum = sum(size * np.sin(TAU * f * t + f) for f, size in ((220, 1.0), (220.9, 0.7), (330.2, 0.45), (440.6, 0.22), (660.9, 0.10)))
    glow = bowl(rng, np.full(count, 659.3), np.full(count, 0.5), 0.2, 2.1) * 0.34
    flame = even(noise(count, rng, -5, 60, 700)) * np.clip(1 + 0.7 * drift(count, rng, 5, 16), 0, 2.4) * 0.22
    return (hum + glow + flame) * np.sin(np.pi * np.clip(t / seconds, 0, 1)) ** 0.5


def rising(rng, seconds, start, stop, wide, power=1.0):
    k = clock(frames(seconds)) / seconds
    return veil(rng, start * (stop / start) ** (k ** power), wide)


def spell_float(rng, _):
    notes = ('D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6')
    parts = [(ring('glass', pitch, 0.35 + 0.05 * step, rng, 0.75, 0.4), 0.10 + 0.115 * step * (1 - 0.018 * step), 0.40) for step, pitch in enumerate(notes)]
    count = frames(1.25)
    lift = rising(rng, 1.25, 240, 1900, 160, 0.9) * arch(count, 0.45, 0.6, 1.4)
    balloon = np.sin(TAU * np.cumsum(np.interp(clock(count), [0, 1.25], [147, 440])) / SR) * arch(count, 0.12, 0.8, 1.3) * (0.75 + 0.25 * np.sin(TAU * 7.5 * clock(count)))
    return yard(join(1.6, (lift, 0, 0.30), (balloon, 0, 0.45), *parts), 0.2, 1.7, 0.24, 6000, 77)


def spell_clone(rng, _):
    word = (('E5', 0.0), ('B5', 0.085), ('A5', 0.17))
    parts = []
    for at, size, shift in ((0.0, 1.0, 0.0), (0.46, 0.85, 0.09), (0.475, 0.8, -0.11)):
        parts += [(low(ring('vibes', float(np.log2(hz(pitch) / 440) * 12 + 69 + shift), 0.75, rng, 0.42, 0.25), 5200, 1), at + late, 0.7 * size) for pitch, late in word]
    parts += [(pop_clip(rng, 210, 760, 0.055), 0.40, 1.3), (pop_clip(rng, 260, 900, 0.045), 0.445, 0.9), (burst(rng, 0.05, 1800, 8000, 0.006), 0.40, 0.5)]
    zip_ = rising(rng, 0.36, 500, 2600, 220, 1.6) * arch(frames(0.36), 0.28, 0.06, 1.5)
    return yard(join(1.15, (zip_, 0.05, 0.22), *parts), 0.15, 1.0, 0.16, 6000, 78)


def spell_hue(rng, _):
    seconds = 1.5
    count = frames(seconds)
    t = clock(count)
    turn = 1.15 * t
    out = np.zeros(count)
    for shift, size in ((0.0, 1.0), (7 / 12, 0.7), (14 / 12, 0.45)):
        for octave in range(8):
            place = (octave + shift + turn) % 8
            f = 55 * 2 ** place
            out += np.sin(TAU * np.cumsum(f) / SR + octave) * np.exp(-((place - 3.6) / 1.25) ** 2) * size
    comb = sweep(even(noise(count, rng, -2.5, 300, 8000)), 0.0012 + 0.0009 * np.sin(TAU * 1.4 * t))
    wheel = [(ring(kind, pitch, 0.7, rng, 0.45, 0.25), 0.04 + 0.13 * step, 0.62) for step, (pitch, kind) in enumerate(zip(('D5', 'F#5', 'A5', 'B5', 'E5', 'F#5', 'A5', 'D6'), ('glass', 'box', 'vibes', 'steelbar') * 2))]
    dry = [(ring('glass', pitch, 0.6, rng, 0.75, 0.5), 1.08, size) for pitch, size in (('D5', 0.5), ('A5', 0.55), ('F#6', 0.45))]
    return yard(join(1.75, (even(out) * arch(count, 0.12, 0.55, 1.1), 0, 0.30), (even(comb) * arch(count, 0.3, 0.8, 1.4), 0, 0.07), *wheel, *dry), 0.15, 1.4, 0.2, 6500, 79)


def spell_jump(rng, _):
    count = frames(0.62)
    t = clock(count)
    sway = np.exp(-t / 0.26) * np.sin(TAU * np.cumsum(np.interp(t, [0, 0.62], [11, 21])) / SR)
    f = 130 * 2 ** (1.9 * np.clip(t / 0.34, 0, 1) ** 0.7) * 2 ** (sway * 0.34)
    phase = np.cumsum(f) / SR
    spring = (np.sin(TAU * phase) + 0.45 * np.sin(TAU * 2 * phase + 0.4) + 0.25 * np.sin(TAU * 3 * phase + 0.8) + 0.10 * np.sin(TAU * 5 * phase)) * np.clip(t / 0.006, 0, 1) * np.exp(-t / 0.24)
    air = rising(rng, 0.5, 380, 3200, 420, 0.8) * arch(frames(0.5), 0.07, 0.38, 1.4)
    parts = [(ring('steelbar', pitch, 0.6, rng, 0.55, 0.3), 0.27 + 0.055 * step, 0.34) for step, pitch in enumerate(('A5', 'E6', 'A6'))]
    return yard(join(1.0, (spring, 0, 0.85), (air, 0, 0.35), (drum(150, 58, 0.03, 0.07, 0.3), 0, 1.0), *parts), 0.12, 0.9, 0.16, 5600, 80)


def spell_feather(rng, _):
    seconds = 1.9
    count = frames(seconds)
    t = clock(count)
    weight = even(noise(count, rng, -4.5, 34, 260)) * np.exp(-t / 0.22) * np.clip(t / 0.02, 0, 1)
    slide = np.sin(TAU * np.cumsum(70 * 2 ** (np.clip(t / 0.8, 0, 1) ** 1.5 * 2.6)) / SR) * arch(count, 0.04, 1.4, 1.5)
    air = np.zeros(count)
    for order, pitch in enumerate(('A4', 'E5', 'B5', 'F#6')):
        own = np.clip((t - 0.18 - 0.11 * order) / 0.45, 0, 1) ** 1.2 * np.clip((seconds - t) / 0.8, 0, 1) ** 1.3 * (0.72 + 0.28 * np.sin(TAU * (3.1 + 0.4 * order) * t + order))
        air += bowl(rng, np.full(count, float(hz(pitch))), own, 0.2 * order, 1.1 + 0.3 * order) * (1.0, 0.8, 0.5, 0.28)[order]
    down = grains(rng, 1.5, 34, 4500, 10000, 0.9, 0.5, (0.001, 0.006))
    return yard(join(seconds, (weight, 0, 0.9), (slide, 0, 0.42), (air, 0, 0.42), (down, 0.3, 0.06)), 0.15, 1.9, 0.24, 6000, 81)


def spell_turbo(rng, _):
    seconds = 1.45
    count = frames(seconds)
    t = clock(count)
    build = np.clip(t / 0.42, 0, 1)
    fire = np.clip((t - 0.42) / 0.03, 0, 1) * np.exp(-np.maximum(0, t - 0.46) / 0.42)
    whine = np.cumsum(180 * 2 ** (build ** 1.6 * 2.6) * (1 + 0.004 * drift(count, rng, 9, 40))) / SR
    wind_up = (np.sin(TAU * whine) + 0.5 * np.sin(TAU * 2.01 * whine) + 0.35 * np.sin(TAU * 3.02 * whine)) * build ** 1.4 * np.where(t < 0.44, 1, np.exp(-np.maximum(0, t - 0.44) / 0.16))
    jet = even(noise(count, rng, -3.2, 70, 5200)) * fire * np.clip(1 + 0.35 * drift(count, rng, 14, 60), 0.2, 2)
    roar = soften(even(flow(turns(np.interp(t, [0, 0.45, seconds], [90, 146, 98]), rng, 0.03), rng, 0.2, 0.2)) * fire, 1.6)
    parts = [(ring('steelbar', pitch, 0.6, rng, 0.6, 0.35), 0.42 + 0.03 * step, 0.24) for step, pitch in enumerate(('E5', 'B5', 'E6', 'F#6'))]
    return yard(join(seconds, (wind_up, 0, 0.62), (jet, 0, 0.75), (low(roar, 900, 1), 0, 0.5), (drum(140, 44, 0.05, 0.14, 0.6), 0.42, 1.7), (burst(rng, 0.2, 500, 7000, 0.02, 0.001, 1), 0.42, 0.9), *parts), 0.12, 0.9, 0.14, 4600, 82)


def zaps(rng, seconds, count, lo=900, hi=1900):
    parts = []
    for at in np.sort(rng.uniform(0, seconds - 0.06, count)):
        t = clock(frames(0.06))
        arc = signal.square(TAU * np.cumsum(float(rng.uniform(lo, hi)) * np.exp(-t / 0.03)) / SR, 0.35) * np.exp(-t / float(rng.uniform(0.006, 0.02)))
        size = float(rng.uniform(0.35, 1.0))
        parts += [(band(arc, 320, 6000, 1), float(at), 0.6 * size), (burst(rng, 0.05, 1100, 10000, float(rng.uniform(0.001, 0.005)), 0.0001, 1), float(at), 1.4 * size)]
    return join(seconds, *parts)


def spell_storm(rng, _):
    seconds = 2.5
    hit = 0.72
    count = frames(seconds)
    t = clock(count)
    gather = rising(rng, hit, 160, 2400, 240, 1.5) * np.clip(clock(frames(hit)) / hit, 0, 1) ** 2
    boom = even(noise(count, rng, -4.6, 28, 260)) * np.clip((t - hit) / 0.012, 0, 1) * np.exp(-np.maximum(0, t - hit) / 0.42) * np.clip(1 + 0.5 * drift(count, rng, 4, 13), 0.1, 2.4)
    rip = even(band(rng.standard_normal(count), 600, 7500, 1)) * np.clip((t - hit) / 0.001, 0, 1) * np.exp(-np.maximum(0, t - hit) / 0.075) * np.clip(0.6 + 0.6 * drift(count, rng, 30, 150), 0, 2)
    parts = [(ring('steelbar', pitch, 0.8, rng, 1.5, 0.8), hit + 0.02 + 0.045 * step, 0.34) for step, pitch in enumerate(('E5', 'B5', 'F#6', 'B6', 'E6'))]
    return yard(join(seconds, (gather, 0, 0.95), (zaps(rng, hit, 9), 0, 0.55), (rip, 0, 1.1), (boom, 0, 1.2), (drum(128, 38, 0.05, 0.22, 0.9), hit, 2.0), (zaps(rng, 0.7, 12), hit + 0.08, 0.38), *parts), 0.1, 1.9, 0.22, 4200, 83)


def mage_volt(rng, _):
    parts = [(ring('steelbar', pitch, 0.8, rng, 0.8, 0.5), 0.05 + 0.05 * step, 0.34) for step, pitch in enumerate(('B5', 'F#6', 'E6', 'B6'))]
    buzz = signal.sawtooth(TAU * 123.5 * clock(frames(0.7))) + signal.sawtooth(TAU * 185.0 * clock(frames(0.7)))
    buzz = band(buzz, 240, 3200, 1) * arch(frames(0.7), 0.02, 0.6, 1.5) * np.clip(1 + 0.8 * drift(frames(0.7), rng, 18, 70), 0, 2.2)
    return yard(join(1.15, (zaps(rng, 0.75, 17), 0, 0.75), (buzz, 0, 0.22), (drum(170, 60, 0.03, 0.08, 0.3), 0, 1.2), *parts), 0.12, 1.0, 0.16, 5600, 84)


def mage_fire(rng, _):
    seconds = 1.3
    count = frames(seconds)
    t = clock(count)
    flame = even(noise(count, rng, -4.2, 55, 2600)) * np.clip(t / 0.10, 0, 1) ** 1.6 * np.exp(-np.maximum(0, t - 0.12) / 0.34) * np.clip(1 + 0.5 * drift(count, rng, 7, 26), 0.1, 2.4)
    warm = np.zeros(count)
    for pitch, size in (('E3', 1.0), ('B3', 0.7), ('F#4', 0.4)):
        phase = np.cumsum(hz(pitch) * np.ones(count) * (1 - 0.05 * np.exp(-t / 0.05))) / SR
        warm += size * sum(np.sin(TAU * k * phase + k) / k ** 1.3 for k in range(1, 7))
    warm = low(warm, 1500, 1) * arch(count, 0.08, 1.0, 1.4)
    spit = grains(rng, 1.0, 26, 900, 6000, 0.6, 0.9, (0.001, 0.005))
    return yard(join(seconds, (flame, 0, 1.0), (warm, 0, 0.16), (spit, 0.1, 0.30), (drum(110, 45, 0.05, 0.12, 0.5), 0.05, 1.4)), 0.12, 1.0, 0.14, 3800, 85)


def mage_ice(rng, _):
    parts, at = [], 0.0
    for step in range(13):
        base = float(rng.uniform(1700, 4300))
        parts += [(modes(base * np.array([1, 1.47, 2.09, 2.76]) * rng.normal(1, 0.01, 4), [0.7, 0.5, 0.35, 0.2], [0.10, 0.07, 0.05, 0.03], frames(0.2), rng.uniform(0, 1.2, 4)), at, 0.35 + 0.03 * step), (burst(rng, 0.02, 2200, 11000, 0.0016), at, 0.9)]
        at += float(rng.uniform(0.02, 0.06)) * (1 + 0.05 * step)
    parts += [(ring('glass', pitch, 0.6, rng, 0.9, 0.5), 0.30 + 0.07 * step, 0.5) for step, pitch in enumerate(('E6', 'B6', 'F#6', 'B5'))]
    cold = rising(rng, 1.0, 3300, 5200, 700) * arch(frames(1.0), 0.35, 0.6, 1.4)
    return yard(join(1.3, (cold, 0, 0.10), *parts), 0.12, 1.5, 0.2, 8000, 86)


def mirror(rng, inside):
    seconds = 1.25
    count = frames(seconds)
    t = clock(count)
    k = t / seconds
    path = 170 * 2 ** ((k ** 1.3 if inside else 1 - k ** 0.7) * 2.7)
    wave = 1 + 0.10 * np.sin(TAU * np.cumsum(np.interp(k, [0, 1], [6, 15] if inside else [15, 5])) / SR)
    phase = np.cumsum(path * wave) / SR
    liquid = (np.sin(TAU * phase) + 0.35 * np.sin(TAU * 2.76 * phase) + 0.12 * np.sin(TAU * 5.4 * phase)) * arch(count, 0.10 if inside else 0.03, 0.5, 1.3)
    ripples = droplets(rng, seconds, 34, 500, 2400, 0.4 if inside else 0.25, 0.02)
    glassy = [(ring('glass', pitch, 0.5, rng, 0.9, 0.6), at, 0.36) for at, pitch in (((0.52, 'E6'), (0.60, 'B6')) if inside else ((0.05, 'B6'), (0.13, 'E6'), (0.24, 'A5')))]
    air = even(sweep(noise(count, rng, -2.2, 250, 8000), 0.0045 * (1 - k if inside else k) + 0.0003)) * arch(count, 0.5 if inside else 0.06, 0.45, 1.4)
    return yard(join(seconds, (liquid, 0, 0.5), (ripples, 0, 0.30), (air, 0, 0.20), *glassy), 0.15, 1.7, 0.24, 5600, 87)


def mirror_in(rng, _):
    return mirror(rng, True)


def mirror_out(rng, _):
    return mirror(rng, False)


def carpet_flap(rng, index):
    parts = []
    for at, size in (((0, 1.0), (0.17, 0.7), (0.31, 0.4)), ((0, 0.8), (0.13, 1.0)))[index]:
        parts += [(burst(rng, 0.22, 70, 520, 0.040, 0.010, 1), at, 1.6 * size), (burst(rng, 0.18, 500, 3400, 0.026, 0.008, 1), at + 0.008, 0.34 * size), (drum(120, 70, 0.04, 0.04, 0.25), at, 0.3 * size)]
    return join(0.56, *parts)


def broom_swish(rng, index):
    seconds = (0.75, 0.6)[index]
    count = frames(seconds)
    t = clock(count)
    k = t / seconds
    path = np.interp(k, [0, 0.45, 1], ([900, 2100, 1100], [1300, 2600, 900])[index])
    rush = veil(rng, path, 520) * np.exp(-((k - 0.45) / 0.22) ** 2)
    bristle = even(noise(count, rng, -1, 2400, 9000)) * np.clip(1 + drift(count, rng, 25, 90), 0, 2.4) * np.exp(-((k - 0.48) / 0.17) ** 2)
    return join(seconds, (rush, 0, 0.8), (bristle, 0, 0.24), (even(noise(count, rng, -4, 80, 500)) * np.exp(-((k - 0.45) / 0.2) ** 2), 0, 0.5))


def dome_chime(rng, _):
    notes = ((0, 'A4', 0.8), (0.16, 'E5', 0.75), (0.32, 'C#6', 0.7), (0.50, 'B5', 0.55), (0.66, 'E6', 0.75), (0.68, 'A5', 0.5))
    parts = [(ring('vibes', pitch, size, rng, 1.9, 1.0), at, 0.42 * size) for at, pitch, size in notes]
    parts += [(ring('glass', pitch, 0.4, rng, 1.0, 0.6), at + 0.01, 0.20) for at, pitch, _ in notes]
    count = frames(2.1)
    t = clock(count)
    warmth = sum(bowl(rng, np.full(count, float(hz(pitch))), arch(count, 0.5, 1.2, 1.3), 0.17 * order, 1.0) * size for order, (pitch, size) in enumerate((('A3', 0.8), ('E4', 0.6), ('C#5', 0.35))))
    return yard(join(2.3, (warmth, 0, 0.16), *parts), 0.15, 2.0, 0.24, 6000, 88)


def sheep_baa(rng, index):
    seconds, base = ((1.15, 212), (0.85, 246))[index]
    count = frames(seconds)
    t = clock(count)
    beat = np.sin(TAU * np.cumsum(np.interp(t, [0, 0.3, seconds], [6.5, 6.2, 4.2])) / SR)
    f = curve([(0, base * 0.80), (0.12, base * 1.02), (seconds * 0.55, base * 0.95), (seconds, base * 0.68)], count, 0.02) * (1 + 0.022 * beat)
    source = even(flow(turns(f, rng, 0.012), rng, 0.14, 0.1))
    raw = source + even(np.diff(source, prepend=0)) * 0.5 + even(band(rng.standard_normal(count), 800, 5000, 1)) * 0.10
    voice = even(speak(raw, [MOUTH['n'], MOUTH['e'], MOUTH['ae'], MOUTH['e'], MOUTH['n']], (0, 0.13, seconds * 0.45, seconds * 0.75, seconds)))
    level = np.clip(t / 0.05, 0, 1) * np.clip((seconds - t) / 0.35, 0, 1) ** 0.9 * (1 - 0.42 * np.clip((t - 0.12) / 0.15, 0, 1) * (0.5 - 0.5 * beat))
    return yard(soften(voice * level, 1.2), 0.15, 0.8, 0.14, 3400, 89)


def goat_chuckle(rng, index):
    steps, base = ((6, 330), (5, 372))[index]
    parts, at = [], 0.0
    for step in range(steps):
        long = 0.105 - 0.004 * step
        pitch = base * (1.10 - 0.055 * step) * float(rng.uniform(0.98, 1.02))
        clip = bark(rng, [(0, pitch * 0.92), (0.025, pitch * 1.08), (long, pitch * 0.90)], ('e', 'ae', 'e'), (0, long * 0.5, long), [(0, 0), (0.012, 1), (long * 0.6, 0.7), (long, 0)], 0.55, 0.22, 1.05, 0.12, 0.25)
        parts.append((clip, at, 0.9 ** step))
        at += 0.128 + 0.006 * step
    return yard(join(at + 0.1, *parts), 0.12, 0.8, 0.14, 3600, 90)


def book_flutter(rng, index):
    seconds = (0.95, 0.75)[index]
    flap = paper(rng, seconds, ((13, 10), (16, 13))[index], 500, 5200)
    return join(seconds, (flap * arch(frames(seconds), 0.08, 0.3, 1.0), 0, 0.8), (burst(rng, 0.2, 90, 500, 0.05, 0.01, 1), 0.02, 0.5))


def page_turn(rng, index):
    seconds = (0.42, 0.34)[index]
    count = frames(seconds)
    k = clock(count) / seconds
    slide = veil(rng, np.interp(k, [0, 0.6, 1], [1500, 3400, 2300]), 900) * np.sin(np.pi * k) ** 1.6 * np.clip(1 + 0.7 * drift(count, rng, 20, 80), 0, 2.2)
    return join(seconds + 0.08, (slide, 0, 0.7), (grains(rng, seconds, 110, 2500, 9000, 9.0, 0.6, (0.0004, 0.002))[:count] * np.sin(np.pi * k), 0, 0.4), (burst(rng, 0.08, 300, 2600, 0.012, 0.002, 1), seconds * 0.78, 0.8))


def frog(rng, index):
    words = (((0, 0.10, 26, 0.7), (0.15, 0.17, 38, 1.0)), ((0, 0.26, 30, 1.0),), ((0, 0.07, 34, 0.8), (0.11, 0.07, 34, 0.9), (0.22, 0.15, 42, 1.0)))[index]
    parts = []
    for at, long, pace, size in words:
        count = frames(long + 0.03)
        t = clock(count)
        beat = np.cumsum(np.interp(t, [0, long], [pace, pace * 1.5])) / SR
        ticks = np.diff(np.floor(beat), prepend=-1) > 0
        mouth = formant(ticks.astype(float), [((370, 300, 440)[index], 60, 0), ((960, 760, 1150)[index], 110, -5), (2100, 260, -16)]) * 40
        parts.append((mouth * arch(count, 0.012, 0.05), at, size))
    return yard(join(0.42, *parts), 0.15, 0.9, 0.2, 3000, 91)


def pop_clip(rng, start, stop, ring_):
    count = frames(ring_ * 4)
    t = clock(count)
    return np.sin(TAU * np.cumsum(start + (stop - start) * np.clip(t / (ring_ * 1.1), 0, 1) ** 0.8) / SR) * np.clip(t / 0.0015, 0, 1) * np.exp(-t / (ring_ * 0.55))


def bubbles(rng, _):
    parts, at = [], 0.0
    while at < 1.45:
        base = float(np.exp(rng.uniform(np.log(130), np.log(420))))
        parts.append((pop_clip(rng, base, base * float(rng.uniform(1.7, 2.6)), float(rng.uniform(0.05, 0.10))), at, float(rng.uniform(0.35, 1.0))))
        at += float(rng.uniform(0.05, 0.21))
    return join(1.75, *parts, (droplets(rng, 1.6, 16, 500, 1700, 0.8), 0, 0.22))


def pop(rng, index):
    start, stop = ((270, 940), (210, 720), (360, 1250))[index]
    return join(0.2, (pop_clip(rng, start, stop, 0.042), 0, 1.0), (burst(rng, 0.03, 1200, 8000, 0.0016), 0, 0.5))


def drum_tap(rng, index):
    skin = drum(262, 186, 0.012, 0.022, 0.11) + 0.4 * drum(420, 330, 0.01, 0.012, 0.11)
    wires = (burst(rng, 0.11, 1500, 7800, 0.022, 0.0008), 0.002, (0.95, 1.1, 0.85)[index])
    return join(0.12, (skin, 0, 0.8), wires, (burst(rng, 0.02, 2500, 9000, 0.0015), 0, 0.7))


VOICE = {
    'hoot': (hoot, 3, -16, 1.5), 'hootFar': (hoot_far, 1, -18, 1.6), 'owlWings': (owl_wings, 2, -21, 1.0), 'letter': (letter, 2, -19, 1.0),
    'whistle': (whistle, 2, -13, 1.25), 'chuff': (chuff, 4, -16, 1.0), 'brakes': (brakes, 1, -18, 1.0), 'steam': (steam, 2, -19, 1.0), 'stationBell': (station_bell, 1, -16, 1.25), 'crossingBell': (crossing_bell, 1, -17, 1.0), 'railClack': (rail_clack, 3, -18, 1.0),
    'barkTry': (bark_try, 2, -12, 1.2), 'barkCatch': (bark_catch, 2, -12, 1.2), 'barkFinally': (bark_finally, 2, -12, 1.4), 'dogSnore': (dog_snore, 1, -18, 1.5), 'dogWhimper': (dog_whimper, 1, -15, 1.25), 'dogGrowl': (dog_growl, 1, -16, 1.5), 'chainClink': (chain_clink, 3, -19, 1.0), 'chainTaut': (chain_taut, 1, -14, 1.0),
    'houseSnore': (house_snore, 1, -19, 1.6), 'houseHuff': (house_huff, 1, -15, 1.25),
    'howl': (howl, 3, -12.5, 1.6), 'howlFar': (howl_far, 1, -16, 2.0), 'wolfGrowl': (wolf_growl, 1, -15, 1.3), 'wolfBreath': (wolf_breath, 1, -20, 1.0), 'wolfSnap': (wolf_snap, 2, -13, 1.0),
    'aetherCall': (aether_call, 2, -13, 1.5), 'aetherStep': (aether_step, 3, -15, 1.25), 'starfall': (starfall, 2, -19, 1.0),
    'griffinCry': (griffin_cry, 2, -13, 1.2), 'griffinRoar': (griffin_roar, 1, -12.5, 1.3), 'griffinPurr': (griffin_purr, 1, -18, 1.6), 'wingBeat': (wing_beat, 3, -15, 1.4), 'claws': (claws, 2, -17, 1.0),
    'cloakOpen': (cloak_open, 1, -16, 1.0), 'cloakClose': (cloak_close, 1, -17, 1.0), 'lantern': (lantern, 1, -22, 2.0),
    'spellFloat': (spell_float, 1, -16, 1.0), 'spellClone': (spell_clone, 1, -15, 1.0), 'spellHue': (spell_hue, 1, -16, 1.0), 'spellJump': (spell_jump, 1, -15, 1.0), 'spellFeather': (spell_feather, 1, -16, 1.0), 'spellTurbo': (spell_turbo, 1, -14, 1.0), 'spellStorm': (spell_storm, 1, -12, 1.0),
    'mageVolt': (mage_volt, 1, -14, 1.0), 'mageFire': (mage_fire, 1, -14, 1.0), 'mageIce': (mage_ice, 1, -15, 1.0),
    'mirrorIn': (mirror_in, 1, -16, 1.0), 'mirrorOut': (mirror_out, 1, -16, 1.0), 'carpetFlap': (carpet_flap, 2, -18, 1.0), 'broomSwish': (broom_swish, 2, -19, 1.0),
    'domeChime': (dome_chime, 1, -15, 1.0), 'sheepBaa': (sheep_baa, 2, -18, 1.3), 'goatChuckle': (goat_chuckle, 2, -18, 1.2),
    'bookFlutter': (book_flutter, 2, -21, 1.0), 'pageTurn': (page_turn, 2, -22, 1.0), 'frog': (frog, 3, -20, 1.4), 'bubbles': (bubbles, 1, -20, 1.3), 'pop': (pop, 3, -17, 1.0), 'drumTap': (drum_tap, 3, -21, 1.0)
}


def packed(make, pace):
    return lambda rng, index: settle(make(rng, index)) if pace == 1.0 else quick(settle(make(rng, index)), 1 / pace)


if __name__ == '__main__':
    voice = {name: (packed(make, pace), count, level) for name, (make, count, level, pace) in VOICE.items()}
    bundle('magic', voice, BOOK, RECIPE, 'audio', sys.argv[1:], pace={name: round(1 / pace, 2) for name, (*_, pace) in VOICE.items() if pace != 1.0})
