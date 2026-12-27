import json
import sys
import time

import numpy as np
from scipy import signal

import audio_pack
from audio_dsp import SR, TAU, band, clock, curve, db, drift, fade, frames, high, lay, limit, loudness, low, modes, noise, room, save, soften, to_db, tone, true_peak
from audio_effects import FOLDER, blank, burst, grains, join, trim
from audio_score import ROOT

BOOK = ROOT / 'src' / 'wings' / 'data' / 'voice.json'
FORK = np.array([1.0, 2.0, 2.76, 4.07, 5.40, 8.93])
RECIPE = ['-c:a', 'aac', '-b:a', '46k', '-ar', '32000', '-cutoff', '14000']


def formant(x, spots):
    out = np.zeros_like(x)
    for f, width, level in spots:
        r = np.exp(-np.pi * width / SR)
        w = TAU * f / SR
        gain = (1 - r) * np.sqrt(1 - 2 * r * np.cos(2 * w) + r * r)
        out += signal.lfilter([gain * db(level)], [1, -2 * r * np.cos(w), r * r], x)
    return out


def throat(f, slope=1.05, top=8000.0, rough=0.0, rng=None):
    phase = np.cumsum(f) / SR
    out = np.zeros(len(f))
    for k in range(1, int(top / max(40.0, f.min())) + 1):
        keep = np.clip((top - k * f) / (top * 0.2), 0, 1)
        if keep.max() <= 0:
            break
        out += np.sin(TAU * k * phase + 0.35 * k * k % TAU) * k ** -slope * keep
    if rough:
        out *= 1 - rough * (0.5 + 0.5 * np.sin(TAU * phase / 2)) * (0.8 + 0.2 * drift(len(f), rng, 8, 40))
    return out


def mouth(x, shut, wide, open_):
    return formant(x, shut) * (1 - open_) + formant(x, wide) * open_


SMALL = [(300, 80, 0), (720, 110, -8), (2100, 200, -24)]
WIDE = [(560, 100, 0), (1080, 130, -4), (2500, 220, -16), (3600, 300, -24)]
DEEP = [(210, 60, 0), (520, 90, -6), (1500, 180, -22)]
MAW = [(430, 90, 0), (880, 120, -3), (1900, 200, -12), (2900, 300, -20)]


def fork(base, seconds, level=1.0, beat=5.5, ring=1.0):
    freqs = np.concatenate([base * FORK, base * FORK[:3] + beat])
    amps = np.array([1, .26, .5, .16, .2, .07, .8, .2, .36]) * level
    rings = np.array([1, .7, .55, .36, .28, .16, 1, .66, .5]) * ring
    return modes(freqs, amps, rings, frames(seconds), np.linspace(0, 4, 9))


def purring(rng, seconds, pace, pitch, level):
    count = frames(seconds)
    t = clock(count)
    rate = curve(pace, count)
    beat = np.cumsum(rate) / SR
    pulse = np.exp(-((beat % 1) * 3.4)) * (1 - np.exp(-(beat % 1) * 40))
    f = curve(pitch, count, 0.02) * (1 + 0.012 * drift(count, rng, 3, 20))
    voice = throat(f, 1.0, 5200)
    rasp = band(rng.standard_normal(count), 260, 1900, 1) * 0.35
    return (voice + rasp) * (0.14 + 0.86 * pulse) * curve(level, count, 0.015), t


def purr(rng, index):
    if index == 0:
        first, _ = purring(rng, 0.62, [(0, 25), (0.62, 37)], [(0, 128), (0.4, 170), (0.62, 262)], [(0, 0), (0.1, 0.8), (0.45, 1), (0.55, 0.75), (0.62, 0)])
        tip = clock(frames(0.24))
        f = np.interp(tip, [0, 0.10, 0.24], [330, 610, 742])
        chirp = throat(f, 1.5, 6000) * np.sin(np.pi * np.clip(tip / 0.24, 0, 1)) ** 0.8
        return join(0.95, (mouth(first, SMALL, WIDE, np.linspace(0, 0.5, len(first))), 0, 1.0), (formant(chirp, WIDE), 0.56, 0.62), (fork(1318, 0.3, 0.05), 0.62, 1.0))
    if index == 1:
        a, _ = purring(rng, 0.34, [(0, 30), (0.34, 34)], [(0, 190), (0.2, 236), (0.34, 214)], [(0, 0), (0.05, 1), (0.28, 0.9), (0.34, 0)])
        b, _ = purring(rng, 0.44, [(0, 32), (0.44, 40)], [(0, 214), (0.24, 300), (0.44, 408)], [(0, 0), (0.05, 1), (0.36, 0.9), (0.44, 0)])
        return join(0.95, (formant(a, SMALL), 0, 0.9), (mouth(b, SMALL, WIDE, np.linspace(0, 0.8, len(b))), 0.43, 1.0), (fork(1568, 0.25, 0.04), 0.78, 1.0))
    a, _ = purring(rng, 0.95, [(0, 27), (0.5, 24), (0.95, 20)], [(0, 176), (0.25, 206), (0.95, 118)], [(0, 0), (0.08, 0.9), (0.6, 0.8), (0.95, 0)])
    return join(1.0, (formant(a, SMALL), 0, 1.0))


def call(rng, index):
    seconds, line, open_ = (
        (1.05, [(0, 208), (0.16, 322), (0.42, 418), (0.72, 408), (1.05, 306)], [(0, 0), (0.3, 1), (0.8, 0.8), (1.05, 0.1)]),
        (0.98, [(0, 262), (0.14, 392), (0.34, 372), (0.44, 300), (0.56, 440), (0.80, 523), (0.98, 494)], [(0, 0.1), (0.14, 0.8), (0.44, 0.1), (0.62, 1), (0.98, 0.3)]),
        (1.2, [(0, 330), (0.2, 296), (0.5, 392), (0.9, 330), (1.2, 236)], [(0, 0.4), (0.5, 1), (1.2, 0)])
    )[index]
    count = frames(seconds)
    t = clock(count)
    shake = np.clip((t - seconds * 0.4) / 0.2, 0, 1) * np.sin(TAU * 6.1 * t) * 0.013
    f = curve(line, count, 0.018) * (1 + shake + 0.004 * drift(count, rng, 2, 14))
    voice = throat(f, 1.25, 7000, 0.22, rng) + band(rng.standard_normal(count), 500, 4200, 1) * 0.10
    level = np.clip(t / 0.045, 0, 1) * np.clip((seconds - t) / 0.22, 0, 1) ** 0.8
    if index == 1:
        level *= 1 - 0.75 * np.exp(-((t - 0.44) / 0.045) ** 2)
    voice = mouth(voice, SMALL, WIDE, np.clip(curve(open_, count, 0.02), 0, 1)) * level
    over = np.sin(TAU * np.cumsum(f * 3.0) / SR) * level * 0.05 * (1 + 0.6 * np.sin(TAU * 7 * t))
    out = join(seconds + 0.45, (voice + over, 0, 1.0), (fork(1174.7, 0.8, 0.035, 6), 0.22, 1.0))
    space = signal.fftconvolve(out, room(np.random.default_rng(31), ring=0.9, early=0.4, dark=4600)[0])[:len(out)]
    return fade(out + space * 0.24, 0.004, 0.2)


def charge(rng, _):
    seconds = 0.74
    count = frames(seconds)
    t = clock(count)
    k = t / seconds
    f = 52 * 2 ** (k ** 1.35 * 2.1)
    buzz = soften(throat(f, 0.85, 7000), 1.4) * (0.5 + 0.5 * np.sin(TAU * np.cumsum(9 + 30 * k) / SR) ** 2)
    buzz = low(buzz, 700, 1) * (1 - k) + band(buzz, 220, 5200, 1) * k
    rise = np.sin(TAU * np.cumsum(420 * 2 ** (k * 1.65)) / SR) + 0.6 * np.sin(TAU * np.cumsum(426 * 2 ** (k * 1.65)) / SR) + 0.35 * np.sin(TAU * np.cumsum(1160 * 2 ** (k * 1.5)) / SR)
    crackle = grains(rng, seconds, 70, 2400, 9000, 9.0, 1.0, (0.0006, 0.003))[:count] * k ** 1.6
    out = buzz * (0.25 + 0.75 * k ** 1.3) * 0.5 + rise * k ** 2.2 * 0.20 + crackle * 0.55
    return fade(out, 0.03, 0.02)


def bolt(rng, index):
    seconds = (0.95, 0.85, 1.05)[index]
    parts = [(burst(rng, 0.2, 900, 15000, 0.011, 0.0002, 1), 0, 3.2), (burst(rng, 0.3, 160, 2600, 0.045, 0.0006, 1), 0.002, 1.7)]
    t = clock(frames(0.22))
    f = np.interp(t, [0, 0.03, 0.12, 0.22], [(3200, 2700, 3700)[index], 1300, 380, 120])
    zap = signal.sawtooth(TAU * np.cumsum(f) / SR) * np.sin(TAU * np.cumsum(f * 0.5 + 60) / SR) * np.exp(-t / 0.07)
    parts.append((band(zap, 180, 9000, 1), 0, 1.1))
    punch = np.sin(TAU * np.cumsum(np.interp(clock(frames(0.4)), [0, 0.05, 0.4], [118, 58, 38])) / SR) * np.exp(-clock(frames(0.4)) / 0.11)
    parts.append((punch, 0, 1.5))
    for step in range(1, 5):
        at = step / 12 + float(rng.uniform(-0.012, 0.012))
        size = 0.62 ** step * float(rng.uniform(0.8, 1.25))
        parts.append((burst(rng, 0.12, 700, 13000, 0.008, 0.0002, 1), at, 2.4 * size))
        parts.append((band(zap, 400, 7000, 1), at, 0.7 * size))
    hum = signal.square(TAU * 118 * clock(frames(0.6)), 0.3) * np.exp(-clock(frames(0.6)) / 0.16)
    parts.append((band(hum, 240, 4200, 1), 0.02, 0.22))
    parts.append((grains(rng, 0.6, 110, 2200, 9500, 0.18, 1.0, (0.0006, 0.003)), 0.03, 0.55))
    out = soften(join(seconds, *parts) * 0.6, 1.2)
    space = signal.fftconvolve(out, room(np.random.default_rng(33 + index), ring=0.8, early=0.6, dark=5200)[0])[:len(out)]
    return fade(out + space * 0.22, 0.0002, 0.25)


def thunder(rng, index):
    seconds = (2.5, 2.9)[index]
    count = frames(seconds)
    t = clock(count)
    level = np.zeros(count)
    starts = ([0.0, 0.16, 0.42, 0.80, 1.25], [0.05, 0.38, 0.62, 1.10, 1.70])[index]
    for step, at in enumerate(starts):
        own = np.clip((t - at) / (0.02 + 0.05 * index + 0.03 * step), 0, 1) * np.exp(-np.maximum(0, t - at) / (0.30 + 0.12 * step))
        level += own * (1, .7, .85, .5, .4)[step]
    rumble = noise(count, rng, -5.0, 26, (420, 240)[index]) * (1 + 0.5 * drift(count, rng, 3, 14))
    body = noise(count, rng, -3.0, 60, (1500, 700)[index]) * np.exp(-t / (0.5, 0.9)[index])
    out = soften(rumble * level * 0.8 + body * level * (0.5, 0.25)[index], 1.1)
    if index == 0:
        out[:frames(0.4)] += burst(rng, 0.4, 300, 5200, 0.05, 0.004, 1) * 0.6
    return fade(out, 0.01, 0.7)


def spark(rng, index):
    seconds = 0.32
    parts = []
    at = 0.0
    for step in range((7, 5, 9)[index]):
        size = float(rng.uniform(0.4, 1.0)) * np.exp(-at / 0.16)
        parts.append((burst(rng, 0.04, 1800, 14000, float(rng.uniform(0.0009, 0.004)), 0.0001, 1), at, 1.8 * size))
        t = clock(frames(0.045))
        start = float(rng.uniform(2600, 4300))
        chirp = signal.square(TAU * np.cumsum(start * np.exp(-t / 0.024)) / SR, 0.35) * np.exp(-t / 0.011)
        parts.append((band(chirp, 700, 9000, 1), at, 0.55 * size))
        at += float(rng.uniform(0.012, 0.055))
        if at > seconds - 0.05:
            break
    parts.append((fork((1760, 2093, 1568)[index], 0.3, 0.10, 9, 0.35), 0, 1.0))
    return join(seconds, *parts)


def fold(rng, index):
    seconds = 0.44
    count = frames(seconds)
    t = clock(count)
    k = t / seconds
    base = (880, 988)[index]
    bell = fork(base, seconds, 1.0, 6, 0.55)[::-1]
    glide = np.sin(TAU * np.cumsum(base * 0.5 * 2 ** (k ** 2 * 1.6)) / SR) * k ** 2
    sweep = noise(count, rng, -2, 200, 9000)
    sweep = low(sweep, 900, 1) * (1 - k) * 0.6 + high(sweep, 1400, 1) * k ** 2
    wings = band(rng.standard_normal(count), 140, 700, 1) * np.exp(-((t - 0.07) / 0.05) ** 2)
    out = bell * 0.35 + glide * 0.35 + sweep * 0.32 * k ** 1.4 + wings * 0.9
    return join(0.55, (fade(out, 0.01, 0.006), 0, 1.0), (burst(rng, 0.05, 1200, 8000, 0.004), seconds - 0.004, 0.5))


def unfold(rng, index):
    base = (1318.5, 1174.7)[index]
    t = clock(frames(0.09))
    pop = np.sin(TAU * np.cumsum(np.interp(t, [0, 0.05, 0.09], [150, 430, 520])) / SR) * np.exp(-t / 0.026)
    count = frames(0.42)
    sail = band(rng.standard_normal(count), 160, 1100, 1) * np.exp(-((clock(count) - 0.13) / 0.075) ** 2)
    parts = [(pop, 0, 1.4), (burst(rng, 0.05, 900, 7000, 0.006), 0, 0.7), (sail, 0.02, 1.0), (fork(base, 0.9, 0.24, 7, 0.75), 0.004, 1.0)]
    for step in range(6):
        parts.append((modes(base * (1.5, 2.0, 2.25, 3.0, 2.67, 4.0)[step], 0.10, 0.28, frames(0.4)), 0.12 + step * 0.055 + float(rng.uniform(0, 0.02)), 0.9 ** step))
    return join(0.95, *parts)


def roar(rng, index):
    seconds = (1.35, 1.6)[index]
    count = frames(seconds)
    t = clock(count)
    line = ([(0, 74), (0.18, 132), (0.55, 148), (0.95, 118), (1.35, 66)], [(0, 58), (0.3, 112), (0.62, 104), (0.80, 138), (1.2, 104), (1.6, 54)])[index]
    f = curve(line, count, 0.03) * (1 + 0.03 * drift(count, rng, 6, 32))
    voice = soften(throat(f, 0.72, 6000, 0.55, rng) * 0.55, 1.6)
    breath = band(rng.standard_normal(count), 350, 3800, 1) * (0.6 + 0.4 * np.sin(TAU * np.cumsum(f) / SR / 2))
    open_ = np.clip(curve([(0, 0), (0.22, 0.9), (seconds * 0.6, 1), (seconds, 0.05)], count, 0.03), 0, 1)
    level = np.clip(t / 0.07, 0, 1) * np.clip((seconds - t) / 0.38, 0, 1) ** 0.9
    out = mouth(voice + breath * 0.32, DEEP, MAW, open_) * level
    out = tone(out, ('low', 130, 5), ('peak', 900, 2, 0.8))
    out = join(seconds + 0.5, (out, 0, 1.0), (fork(587.3, 1.1, 0.012, 4), 0.2, 1.0))
    space = signal.fftconvolve(out, room(np.random.default_rng(37), ring=1.3, early=0.5, dark=3600)[0])[:len(out)]
    return fade(out + space * 0.30, 0.004, 0.35)


def snort(rng, index):
    count = frames(0.5)
    t = clock(count)
    level = np.zeros(count)
    for at, size, ring in (((0.0, 1.0, 0.07), (0.19, 0.75, 0.10)), ((0.0, 0.8, 0.05), (0.11, 1.0, 0.16)))[index]:
        level += np.clip((t - at) / 0.012, 0, 1) * np.exp(-np.maximum(0, t - at) / ring) * size
    flutter = 0.6 + 0.4 * np.sin(TAU * np.cumsum(np.interp(t, [0, 0.5], [46, 30])) / SR)
    air = noise(count, rng, -2.5, 180, 5200)
    voice = throat(np.interp(t, [0, 0.12, 0.5], [120, 88, 70]), 1.0, 2600) * 0.35
    out = formant(air * 1.4 + voice, [(260, 120, 0), (900, 260, -5), (2300, 500, -9)]) * level * flutter
    return join(0.55, (out, 0, 1.0), (grains(rng, 0.35, 34, 2600, 9000, 0.2, 1.0, (0.0006, 0.002)), 0.05, 0.035))


def snore(rng, index):
    inhale, _ = purring(rng, 0.85, [(0, 17), (0.85, 23)], [(0, (74, 82)[index]), (0.85, (104, 96)[index])], [(0, 0), (0.35, 0.8), (0.72, 1), (0.85, 0)])
    count = frames(0.62)
    t = clock(count)
    f = np.interp(t, [0, 0.2, 0.62], ([560, 610, 390], [494, 470, 330])[index]) * (1 + 0.01 * np.sin(TAU * 7 * t))
    sigh = (np.sin(TAU * np.cumsum(f) / SR) * 0.5 + band(rng.standard_normal(count), 400, 2600, 1) * 0.35) * np.sin(np.pi * t / 0.62) ** 1.3
    return join(1.75, (formant(inhale, DEEP), 0, 1.0), (sigh, 1.02, 0.10), (spark(rng, index)[:frames(0.2)], 1.52, 0.03))


VOICE = {
    'purr': (purr, 3, -17), 'call': (call, 3, -14), 'charge': (charge, 1, -17), 'bolt': (bolt, 3, -10), 'thunder': (thunder, 2, -14), 'spark': (spark, 3, -18),
    'fold': (fold, 2, -18), 'unfold': (unfold, 2, -17), 'roar': (roar, 2, -12), 'snort': (snort, 2, -17), 'snore': (snore, 2, -19)
}


def main(names):
    FOLDER.mkdir(parents=True, exist_ok=True)
    start = time.time()
    lengths = {}
    for name, (make, count, level) in VOICE.items():
        lengths[name] = []
        for index in range(count):
            target = FOLDER / f'{name}-{index}.wav'
            clip = high(np.asarray(make(np.random.default_rng(sum(map(ord, name)) * 131 + index), index), dtype=float), 30, 2)
            clip = fade(trim(clip, -52), 0.0003, 0.02)
            clip *= db(level - loudness(clip, gated=False))
            clip = limit(np.atleast_2d(np.pad(clip, (0, 480))), -1.6, 0.0015, 0.04)
            save(target, clip)
            lengths[name].append(round(clip.shape[1] / SR, 3))
            print(f'{name}-{index}: {clip.shape[1] / SR:.2f}s  max {loudness(clip, gated=False):.1f} LUFS  pico {true_peak(clip):.1f}')
    audio_pack.OUT = ROOT / 'public' / 'assets' / 'sky'
    audio_pack.RECIPES['breu'] = RECIPE
    sheet = audio_pack.sprite('breu', {name: dict(group='breu', lengths=spots) for name, spots in lengths.items()}, 1)
    BOOK.write_text(json.dumps(sheet, separators=(',', ':')) + '\n', encoding='utf8', newline='\n')
    print(f'[breu] voz em {time.time() - start:.1f}s, {(audio_pack.OUT / "breu.m4a").stat().st_size / 1000:.0f} kB, lista {BOOK.stat().st_size} bytes')


if __name__ == '__main__':
    main(sys.argv[1:])
