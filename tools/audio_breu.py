import sys

import numpy as np
from scipy import signal

from audio_dsp import SR, TAU, band, clock, curve, db, drift, fade, frames, high, low, noise, room, soften, tone
from audio_effects import burst, grains, join
from audio_pack import bundle
from audio_score import ROOT

BOOK = ROOT / 'src' / 'wings' / 'data' / 'voice.json'
RECIPE = ['-c:a', 'aac', '-b:a', '38k', '-ar', '32000', '-cutoff', '12000']
SLOW = 0.62

SHUT = [(150, 70, 0), (340, 85, 2), (720, 130, 0), (1450, 230, -8)]
GAPE = [(230, 90, 0), (520, 110, 4), (980, 150, 3), (1800, 250, -3), (2900, 400, -9)]


def quick(x, rate):
    return signal.resample_poly(x, round(rate * 100), 100)


def formant(x, spots):
    out = np.zeros_like(x)
    for f, width, level in spots:
        r = np.exp(-np.pi * width / SR)
        w = TAU * f / SR
        gain = (1 - r) * np.sqrt(1 - 2 * r * np.cos(2 * w) + r * r)
        out += signal.lfilter([gain * db(level)], [1, -2 * r * np.cos(w), r * r], x)
    return out


def flow(phase, rng, shimmer=0.28, split=0.4):
    cycle = phase.astype(int)
    u = phase - cycle
    size = np.clip(1 + shimmer * rng.standard_normal(cycle[-1] + 2), 0.2, 2)
    size[1::2] *= 1 - split
    size[2::3] *= 1 - split * 0.5
    push = np.where(u < 0.44, 0.5 - 0.5 * np.cos(np.pi * u / 0.44), np.cos(np.pi / 2 * np.clip((u - 0.44) / 0.08, 0, 1))) * size[cycle]
    return np.diff(push, prepend=0) * len(phase) / (6 * phase[-1])


def turns(f, rng, jitter=0.04):
    return np.cumsum(f * (1 + jitter * drift(len(f), rng, 5, 45))) / SR


def rolls(rng, pace, depth, count, wild=1.0):
    beat = np.cumsum(curve(pace, count) * (1 + 0.12 * wild * drift(count, rng, 2, 9))) / SR
    u = beat % 1
    size = np.clip(1 + 0.32 * wild * rng.standard_normal(int(beat[-1]) + 2), 0.35, 1.9)[beat.astype(int)]
    pulse = np.exp(-u * 3.2) * (1 - np.exp(-u * 26)) * 1.5 * size
    deep = curve(depth, count) if isinstance(depth, list) else depth
    return 1 - deep + deep * pulse


def even(x):
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-12)


def beast(rng, line, gape, count, roll, deep, rasp=0.4, second=0.0, drive=1.5, half=0.6, split=0.4, wild=1.0):
    phase = turns(curve(line, count, 0.03), rng, 0.04 * wild)
    source = even(flow(phase, rng, 0.28 * wild, split))
    if second:
        source += even(flow(phase * 1.5, rng, 0.3 * wild, 0.3)) * second
    wide = np.clip(curve(gape, count, 0.03), 0, 1)
    air = even(noise(count, rng, -2.2, 160, 4200)) * (0.35 + 0.65 * np.clip(low(np.abs(source), 180, 1), 0, 1.6))
    raw = source + even(np.diff(source, prepend=0)) * 0.9 + air * rasp
    voice = even(high(formant(raw, SHUT) * (1 - wide) + formant(raw, GAPE) * wide, 100, 1))
    chest = even(np.sin(TAU * phase) + half * np.sin(TAU * phase / 2 + 0.7))
    depth, pace = roll
    whole = (voice * np.sqrt(1 - deep) + chest * np.sqrt(deep)) * rolls(rng, pace, depth, count, wild)
    return soften(whole, drive), phase


def swell(count, rise, fall, power=1.2):
    t = clock(count)
    seconds = count / SR
    return np.sin(np.pi / 2 * np.clip(t / rise, 0, 1)) * np.clip((seconds - t) / fall, 0, 1) ** power


def valley(x, seconds, spots, ring, dark, wet, seed):
    out = np.zeros(frames(seconds))
    out[:len(x)] = x[:len(out)]
    dry = out.copy()
    for at, level, shade in spots:
        late = low(dry, shade, 1)[:max(0, len(out) - frames(at))] * db(level)
        out[frames(at):frames(at) + len(late)] += late
    space = signal.fftconvolve(out, room(np.random.default_rng(seed), ring=ring, bass=1.5, air=0.2, early=0.4, dark=dark)[0])[:len(out)]
    return out + space * wet


def drum(start, stop, bend, ring, seconds=None):
    t = clock(frames(seconds or ring * 5))
    return np.sin(TAU * np.cumsum(stop + (start - stop) * np.exp(-t / bend)) / SR) * np.exp(-t / ring) * np.clip(t / 0.003, 0, 1)


def slips(rng, seconds, pace, spots, rough=0.45):
    count = frames(seconds)
    beat = np.cumsum(curve(pace, count) * (1 + rough * drift(count, rng, 9, 60))) / SR
    ticks = np.diff(np.floor(np.maximum.accumulate(beat)), prepend=0) > 0
    return formant(ticks * rng.uniform(0.5, 1.3, count), spots) * 40


def purr(rng, index):
    seconds, line, gape, pace = (
        (1.6, [(0, 50), (0.7, 60), (1.6, 72)], [(0, 0), (0.9, 0.12), (1.6, 0.45)], [(0, 11), (1.6, 17)]),
        (2.0, [(0, 68), (0.5, 60), (2.0, 46)], [(0, 0.3), (0.8, 0.1), (2.0, 0)], [(0, 16), (2.0, 10)]),
        (2.3, [(0, 54), (0.6, 66), (0.95, 52), (1.5, 70), (2.3, 48)], [(0, 0), (0.6, 0.3), (0.95, 0), (1.5, 0.45), (2.3, 0)], [(0, 13), (0.9, 9), (1.5, 16), (2.3, 10)])
    )[index]
    count = frames(seconds)
    voice, _ = beast(rng, line, gape, count, (0.85, pace), 0.24, 0.45, 0.0, 1.8)
    level = swell(count, 0.16, 0.5)
    if index == 2:
        level *= 1 - 0.72 * np.exp(-((clock(count) - 0.98) / 0.09) ** 2)
    return quick(voice * level, SLOW)


def snort(rng, index):
    seconds = (1.25, 1.5)[index]
    count = frames(seconds)
    t = clock(count)
    k = t / seconds
    teeth = np.cumsum(np.interp(k, [0, 0.5, 1], [22, 31, 44])) / SR
    flutter = 1 - 0.55 * np.clip(0.5 + 0.5 * np.sin(TAU * teeth) + 0.3 * drift(count, rng, 8, 50), 0, 1)
    raw = rng.standard_normal(count)
    lean = np.clip((k - 0.1) / 0.6, 0, 1)
    air = even(band(raw, 900, 3000, 2)) * (1 - lean) + even(band(raw, 2100, 6800, 2)) * lean
    level = np.clip(t / 0.10, 0, 1) ** 1.4 * np.clip((seconds * 0.86 - t) / (seconds * 0.3), 0, 1) ** 0.8
    chest, _ = beast(rng, [(0, 62), (seconds, 46)], [(0, 0.1), (seconds, 0.4)], count, (0.8, [(0, 12), (seconds, 17)]), 0.45, 0.3)
    out = join(seconds + 0.25, ((air * flutter * 0.62 + chest * 0.5) * level, 0, 1.0))
    late = seconds * 0.58
    out += join(seconds + 0.25, (grains(rng, seconds - late, 55, 1500, 8000, 9.0, 0.9, (0.0008, 0.004)), late, 0.9))
    for step in range(5):
        at = late + (seconds - late) * (0.35 + 0.16 * step) + float(rng.uniform(-0.02, 0.02))
        out += join(seconds + 0.25, (burst(rng, 0.06, 500, 7500, float(rng.uniform(0.003, 0.009)), 0.0002, 1), at, 1.1 + 0.35 * step))
    return out


def roar(rng, index):
    seconds, line, gape = (
        (2.35, [(0, 42), (0.22, 74), (0.62, 97), (1.15, 90), (1.7, 64), (2.35, 36)], [(0, 0), (0.28, 0.75), (0.7, 1), (1.4, 0.9), (2.35, 0.08)]),
        (2.75, [(0, 38), (0.3, 62), (0.62, 58), (0.95, 104), (1.55, 92), (2.05, 60), (2.75, 34)], [(0, 0), (0.3, 0.45), (0.6, 0.3), (0.95, 1), (1.7, 0.95), (2.75, 0.05)])
    )[index]
    count = frames(seconds)
    t = clock(count)
    voice, phase = beast(rng, line, gape, count, ([(0, 0.8), (seconds * 0.25, 0.42), (seconds * 0.6, 0.46), (seconds, 0.9)], [(0, 20), (seconds * 0.35, 38), (seconds * 0.7, 27), (seconds, 10)]), 0.34, 0.3, 0.5, 2.0, 0.8, 0.5, 0.45)
    f = curve(line, count, 0.03)
    wide = np.clip(curve(gape, count, 0.05), 0, 1)
    twist = np.cumsum(f * (5.1 + 0.25 * drift(count, rng, 3, 18)) + 1.9 * f * np.sin(TAU * phase * 1.5 + 2.2 * drift(count, rng, 20, 90))) / SR
    shriek = band(soften(np.sin(TAU * twist) * 1.4 + 0.5 * np.sin(TAU * twist * 2.03), 2.2), 420, 3400, 1) * wide ** 1.6 * (0.55 + 0.45 * np.sin(TAU * phase / 2))
    level = swell(count, 0.11, seconds * 0.42, 1.1) * (0.72 + 0.28 * np.clip((t - 0.25) / 0.45, 0, 1))
    out = tone(voice + shriek * 0.24, ('high', 1300, 5)) * level
    start = drum(88, 38, 0.05, 0.16, 0.7) * 0.9
    out[:len(start)] += start
    tail = [(0.27, -9, 1900), (0.49, -12.5, 1300), (0.81, -16, 900)]
    return fade(valley(out, seconds + 1.05, tail, 2.4, 2300, 0.27, 37 + index), 0.004, 0.55)


def call(rng, index):
    seconds = 2.5
    count = frames(seconds)
    voice, _ = beast(rng, [(0, 46), (0.5, 72), (1.1, 80), (1.7, 64), (2.5, 42)], [(0, 0), (0.5, 0.5), (1.3, 0.8), (2.5, 0)], count, (0.45, [(0, 13), (2.5, 18)]), 0.45, 0.3, 0.45, 1.6, 0.7, 0.4, 0.5)
    out = low(voice * swell(count, 0.35, 1.1), 1500, 1)
    return quick(fade(valley(out, seconds + 1.3, [(0.42, -7, 900), (0.93, -11, 620), (1.38, -15, 450)], 3.0, 1300, 0.5, 41), 0.01, 0.8), 0.8)


def charge(rng, _):
    seconds = 0.74
    count = frames(seconds)
    t = clock(count)
    k = t / seconds
    f = 46 * 2 ** (k ** 1.3 * 1.7)
    phase = turns(f, rng, 0.05)
    arc = soften(even(flow(phase, rng, 0.4, 0.3)) * 0.8 + even(flow(phase * 1.5, rng, 0.4, 0.2)) * 0.5 * k, 1.6)
    arc = low(arc, 420, 1) * (1 - k) + band(arc, 90, 3600, 1) * k
    draw = even(band(rng.standard_normal(count), 220, 1500, 1)) * (1 - k) + even(band(rng.standard_normal(count), 700, 5200, 1)) * k
    draw *= rolls(rng, [(0, 24), (seconds, 58)], 0.55, count)
    crackle = grains(rng, seconds, 85, 1400, 8000, 9.0, 1.0, (0.0007, 0.004))[:count] * k ** 1.5
    return fade(arc * (0.3 + 0.7 * k ** 1.2) + draw * k ** 1.5 * 0.55 + crackle * 0.8, 0.03, 0.02)


def bolt(rng, index):
    seconds = (1.3, 1.15, 1.5)[index]
    parts = []
    at = 0.0
    for step in range((6, 5, 8)[index]):
        size = (1.0, 0.62, 0.85, 0.5, 0.6, 0.38, 0.45, 0.3)[step] * float(rng.uniform(0.85, 1.15))
        parts.append((burst(rng, 0.12, 420, 11000, 0.0045 + 0.002 * step, 0.00015, 1), at, 6.0 * size))
        parts.append((burst(rng, 0.3, 90, 1500, 0.030 + 0.008 * step, 0.0005, 1), at + 0.002, 3.4 * size))
        at += float(rng.uniform(0.012, 0.038)) * (1 + 0.35 * step)
    count = frames(seconds)
    t = clock(count)
    rip = even(band(rng.standard_normal(count), 700, 7000, 1)) * np.exp(-t / 0.085) * (0.4 + 0.6 * np.clip(drift(count, rng, 30, 160), -0.4, 2))
    boom = even(noise(count, rng, -4.0, 26, 230)) * (1 - np.exp(-t / 0.012)) * np.exp(-t / (0.30, 0.24, 0.36)[index]) * np.clip(1 + 0.45 * drift(count, rng, 4, 13), 0.15, 2.4)
    far = even(noise(count, rng, -4.5, 24, 150)) * np.clip((t - 0.12) / 0.2, 0, 1) * np.exp(-t / 0.5) * np.clip(1 + 0.6 * drift(count, rng, 3, 9), 0, 2.6)
    wire = band(signal.square(TAU * 100 * t, 0.3), 180, 3200, 1) * np.exp(-t / 0.13) * 0.35
    parts += [(rip, 0, 1.5), (boom, 0, 1.25), (far, 0, 0.6), (wire, 0.01, 0.8), (drum(110, 36, 0.045, 0.17, 0.8), 0, 1.6), (grains(rng, 0.5, 90, 1300, 8000, 0.16, 1.0, (0.0007, 0.004)), 0.05, 0.7)]
    out = low(soften(join(seconds, *parts) * 0.5, 2.2), 9500, 1)
    space = signal.fftconvolve(out, room(np.random.default_rng(33 + index), ring=1.5, bass=1.5, air=0.25, early=0.6, dark=3200)[0])[:count]
    return fade(out + space * 0.2, 0.0002, 0.4)


def thunder(rng, index):
    seconds = (2.5, 2.95)[index]
    count = frames(seconds)
    t = clock(count)
    level = np.zeros(count)
    starts = ([0.0, 0.17, 0.44, 0.86, 1.34], [0.05, 0.40, 0.70, 1.22, 1.86])[index]
    for step, at in enumerate(starts):
        level += np.clip((t - at) / (0.02 + 0.05 * index + 0.03 * step), 0, 1) * np.exp(-np.maximum(0, t - at) / (0.30 + 0.13 * step)) * (1, .7, .9, .55, .42)[step]
    rumble = noise(count, rng, -5.0, 23, (300, 190)[index]) * np.clip(1 + 0.55 * drift(count, rng, 3, 14), 0.1, 2.6)
    body = noise(count, rng, -3.4, 60, (1100, 520)[index]) * np.exp(-t / (0.5, 0.9)[index])
    out = soften(rumble * level * 0.95 + body * level * (0.45, 0.22)[index], 1.4)
    if index == 0:
        out[:frames(0.4)] += burst(rng, 0.4, 180, 3600, 0.06, 0.004, 1) * 0.7
    return fade(out, 0.01, 0.8)


def spark(rng, index):
    seconds = (0.2, 0.18, 0.3)[index]
    parts = []
    at = 0.0
    for step in range((7, 5, 9)[index]):
        size = float(rng.uniform(0.4, 1.0)) * np.exp(-at / 0.18)
        parts.append((burst(rng, 0.05, 900, 11000, float(rng.uniform(0.001, 0.005)), 0.0001, 1), at, 1.9 * size))
        t = clock(frames(0.05))
        arc = signal.square(TAU * np.cumsum(float(rng.uniform(900, 1700)) * np.exp(-t / 0.02)) / SR, 0.35) * np.exp(-t / 0.012)
        parts.append((band(arc, 300, 5200, 1), at, 0.5 * size))
        at += float(rng.uniform(0.012, 0.05))
        if at > seconds - 0.05:
            break
    return join(seconds, *parts)


LEATHER = [(260, 120, 0), (640, 200, -4), (1500, 420, -13)]


def leather(rng, seconds, lo, hi, pace, rough):
    count = frames(seconds)
    beat = np.cumsum(curve(pace, count) * (1 + rough * drift(count, rng, 3, 12))) / SR
    slap = np.exp(-(beat % 1) * 4.5) * (1 - np.exp(-(beat % 1) * 34)) * 1.6
    return even(noise(count, rng, -3.2, lo, hi)) * slap


def unfold(rng, index):
    seconds = (0.95, 1.05)[index]
    snap = (0.12, 0.17)[index]
    count = frames(seconds)
    t = clock(count)
    gust = even(noise(count, rng, -3.5, 45, 900)) * np.clip(t / snap, 0, 1) ** 1.8 * np.exp(-np.maximum(0, t - snap) / 0.10)
    flap = leather(rng, seconds - snap, 55, 1500, [(0, (19, 16)[index]), (seconds - snap, 8)], 0.3)
    flap *= np.exp(-clock(len(flap)) / 0.26)
    strain = slips(rng, snap + 0.1, [(0, 45), (snap + 0.1, 120)], LEATHER) * np.linspace(0.3, 1, frames(snap + 0.1))
    return join(seconds, (gust, 0, 0.9), (flap, snap, 1.0), (strain, 0, 0.10), (burst(rng, 0.2, 260, 5200, 0.011, 0.0004, 1), snap, 2.6), (burst(rng, 0.3, 60, 520, 0.055, 0.002, 1), snap, 2.2), (drum(94, 40, 0.05, 0.13, 0.6), snap, 1.7), (drum(80, 44, 0.05, 0.08, 0.4), snap + 0.13, 0.7))


def fold(rng, index):
    seconds = (0.72, 0.8)[index]
    count = frames(seconds)
    t = clock(count)
    close = (0.40, 0.46)[index]
    rush = even(noise(count, rng, -3.0, 70, 2200)) * np.sin(np.pi * np.clip(t / close, 0, 1)) ** 1.4
    rush *= 0.55 + 0.45 * np.clip(1 + drift(count, rng, 9, 26), 0, 2) / 2
    drag = leather(rng, close, 110, 1800, [(0, 12), (close, 27)], 0.25) * np.linspace(0.35, 1, frames(close))
    strain = slips(rng, close, [(0, 105), (close, 38)], LEATHER) * np.linspace(1, 0.35, frames(close))
    return join(seconds, (rush, 0, 0.65), (drag, 0, 0.7), (strain, 0, 0.11), (burst(rng, 0.2, 200, 3200, 0.012, 0.0005, 1), close, 1.9), (burst(rng, 0.3, 55, 420, 0.06, 0.002, 1), close, 2.2), (drum(86, 38, 0.05, 0.12, 0.5), close, 1.7))


def snore(rng, index):
    long = (1.35, 1.5)[index]
    count = frames(long)
    voice, _ = beast(rng, [(0, 42), (long * 0.6, 50), (long, 45)], [(0, 0), (long, 0.08)], count, (0.9, [(0, 9), (long, 13)]), 0.5, 0.55, 0.0, 1.5)
    draw = voice * np.sin(np.pi * np.clip(clock(count) / long, 0, 1)) ** 0.8
    out = frames(1.55)
    t = clock(out)
    lips = 1 - 0.5 * np.clip(0.5 + 0.5 * np.sin(TAU * np.cumsum(np.interp(t, [0, 1.55], [15, 8])) / SR), 0, 1)
    breath = even(noise(out, rng, -4.2, 80, 1500)) * np.clip(t / 0.22, 0, 1) * np.exp(-np.maximum(0, t - 0.25) / 0.5) * lips
    return quick(join(long + 1.85, (draw, 0, 1.0), (breath, long + 0.22, 0.62), (spark(rng, index), long + 1.35, 0.05)), SLOW)


VOICE = {
    'purr': (purr, 3, -16), 'call': (call, 1, -14), 'charge': (charge, 1, -17.5), 'bolt': (bolt, 3, -11.5), 'thunder': (thunder, 2, -14), 'spark': (spark, 3, -18),
    'fold': (fold, 2, -17), 'unfold': (unfold, 2, -15), 'roar': (roar, 2, -11), 'snort': (snort, 2, -16), 'snore': (snore, 2, -18)
}

if __name__ == '__main__':
    bundle('breu', {name: VOICE[name] for name in VOICE if not sys.argv[1:] or name in sys.argv[1:]}, BOOK, RECIPE)
