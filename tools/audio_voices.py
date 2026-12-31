import numpy as np
from scipy import ndimage, signal

from audio_dsp import SR, TAU, band, clock, db, fade, frames, high, hz, lay, low, modes, noise, note, pan, soften

STRINGS = {
    'nylon': dict(stiff=4.2e-5, ring=4.4, corner=900, slope=1.25, fall=0.32, dull=1150, vivid=5400, spot=(0.17, 0.24), twin=0.30, tick=(1100, 4200, 0.0045), tick_level=0.06, mute=0.045),
    'steel': dict(stiff=2.6e-5, ring=8.6, corner=2300, slope=1.15, fall=0.30, dull=3300, vivid=10500, spot=(0.13, 0.20), twin=0.34, tick=(2300, 8200, 0.0032), tick_level=0.045, mute=0.09),
    'upright': dict(stiff=7.0e-5, ring=3.3, corner=300, slope=1.2, fall=0.25, dull=330, vivid=1050, spot=(0.20, 0.28), twin=0.22, tick=(180, 1200, 0.012), tick_level=0.05, mute=0.07)
}


def pluck(kind, pitch, velocity, hold, rng, spot=None):
    s = STRINGS[kind]
    f0 = float(hz(pitch))
    count = min(int(90 if kind == 'steel' else 60), int(15000 / f0))
    k = np.arange(1, count + 1)
    stiff = s['stiff'] * (f0 / 110) ** 0.7
    f = k * f0 * np.sqrt(1 + stiff * k * k) / np.sqrt(1 + stiff)
    where = rng.uniform(*s['spot']) if spot is None else spot
    corner = s['dull'] * (s['vivid'] / s['dull']) ** velocity
    corner = max(corner, f0 * 1.6)
    amps = np.sin(np.pi * k * where) / k / (1 + (f / corner) ** 2) ** 0.8
    amps *= db(rng.normal(0, 1.1, count))
    rings = s['ring'] * (110 / f0) ** s['fall'] / (1 + (f / s['corner']) ** s['slope']) * np.exp(rng.normal(0, 0.12, count))
    size = min(frames(hold + s['mute'] * 7), frames(rings.max() * 1.25))
    voice = modes(f, amps, rings * 0.72, size, np.pi / 2)
    voice += s['twin'] * modes(f * (1 + rng.uniform(2.5e-4, 6e-4)), amps, rings * 1.7, size, np.pi / 2 - 0.7)
    lo, hi, long = s['tick']
    burst = noise(4096, rng, -3, lo, hi) * np.exp(-clock(4096) / long)
    voice[:min(size, 4096)] += burst[:size] * s['tick_level'] * (0.35 + velocity) * np.abs(amps).max()
    t = clock(size)
    late = np.maximum(0, t - hold)
    voice *= np.exp(-late / s['mute'])
    return fade(voice, 0.0009, 0.01) * (0.25 + 0.75 * velocity) * 0.8


def body(rng, main, start, top, spacing, q, tilt, ring_cap=0.3, direct=0.12, wide=0.75):
    freqs, qs, peaks = [list(column) for column in zip(*main)]
    f = start
    while f < top:
        freqs.append(f)
        qs.append(rng.uniform(*q))
        peaks.append((start / f) ** tilt * rng.uniform(0.35, 1.0))
        f += spacing * (1 + f / 4000) * rng.uniform(0.6, 1.4)
    freqs, qs, peaks = map(np.array, (freqs, qs, peaks))
    size = frames(ring_cap)
    t = clock(size)
    out = np.zeros((2, size))
    for index, (f, sharp, peak) in enumerate(zip(freqs, qs, peaks)):
        wave = peak * TAU * f / sharp / SR * np.exp(-np.pi * f * t / sharp)
        lean = 0.0 if index < 3 else rng.uniform(-wide, wide)
        sign = 1 if index < 3 or rng.random() < 0.5 else -1
        turn = 0 if index < 3 else rng.uniform(-0.6, 0.6) * wide
        out[0] += sign * (1 + lean) * wave * np.sin(TAU * f * t + turn)
        out[1] += sign * (1 - lean) * wave * np.sin(TAU * f * t - turn)
    out[:, 0] += direct
    return fade(out, 0, 0.03)


def nylon_body(rng):
    return body(rng, [(99, 15, 0.85), (198, 20, 1.0), (243, 24, 0.55), (296, 26, 0.45), (372, 28, 0.6), (438, 30, 0.5)], 520, 7000, 46, (20, 42), 0.55, direct=0.05)


def steel_body(rng):
    return body(rng, [(104, 15, 0.8), (186, 20, 0.85), (225, 22, 0.5), (278, 24, 0.45), (355, 28, 0.55), (420, 30, 0.5)], 500, 11000, 52, (24, 48), 0.35, direct=0.10)


def upright_body(rng):
    return body(rng, [(62, 11, 0.7), (98, 13, 1.0), (142, 15, 0.8), (196, 17, 0.6), (262, 18, 0.5)], 320, 3200, 38, (14, 28), 0.7, direct=0.16, wide=0.35)


def cello_body(rng):
    return body(rng, [(97, 13, 0.7), (178, 16, 1.0), (206, 18, 0.9), (290, 20, 0.7), (405, 22, 0.75), (540, 24, 0.8)], 620, 7500, 60, (12, 30), 0.45, 0.2, 0.22, 0.5)


def violin_body(rng):
    return body(rng, [(278, 14, 0.7), (440, 18, 1.0), (545, 20, 1.0), (700, 20, 0.7), (980, 18, 0.7)], 1100, 9000, 95, (9, 22), 0.25, 0.15, 0.3, 0.6)


def rhodes(pitch, velocity, hold, rng):
    f = float(hz(pitch))
    long = 2.1 + 4.2 * (130 / f) ** 0.55
    size = min(frames(hold + 0.5), frames(long * 1.6))
    t = clock(size)
    swing = (0.10 + 0.62 * velocity ** 1.35) * (220 / f) ** 0.22
    base = modes([f, f * (1 + 4.5e-4)], [1.0, 0.16], [long, long * 1.4], size)
    base *= 0.72 + 0.28 * np.exp(-t / 0.35)
    chime = modes([f * 7.11, f * 20.25], [0.030 + 0.045 * velocity, 0.010 * velocity], [0.32 * (220 / f) ** 0.4, 0.07], size)
    tine = swing * (base + chime)
    slope = lambda u: -2 * u / (1 + u * u) ** 2
    pickup = slope(tine + 0.33) / 0.55
    speed = np.gradient(tine) * SR / (TAU * f)
    voice = -pickup * speed
    thump = modes([92, 164, 310], [0.05, 0.035, 0.02], [0.09, 0.07, 0.04], min(size, 9600)) * (0.3 + velocity * 0.5)
    voice[:len(thump)] += thump * 0.3
    late = np.maximum(0, t - hold)
    voice *= np.exp(-late / 0.075)
    return fade(voice, 0.0012, 0.02)


STRUCK = {
    'box': dict(parts=[(1, 1.0, 1.0), (1.0010, 0.22, 1.35), (6.27, 0.20, 0.14), (17.2, 0.055, 0.045)], ring=2.0, fall=0.55, tick=(3000, 9000, 0.0022, 0.05), warm=0.0),
    'celesta': dict(parts=[(1, 1.0, 1.0), (1.0012, 0.3, 1.25), (2.0, 0.05, 0.55), (4.02, 0.11, 0.24), (9.3, 0.022, 0.07)], ring=2.3, fall=0.6, tick=(500, 2600, 0.006, 0.035), warm=0.3),
    'vibes': dict(parts=[(1, 1.0, 1.0), (4.0, 0.115, 0.26), (9.95, 0.022, 0.06)], ring=6.2, fall=0.75, tick=(300, 1500, 0.006, 0.02), warm=0.3),
    'glass': dict(parts=[(1, 1.0, 1.0), (1.0024, 0.4, 0.9), (2.756, 0.18, 0.42), (5.404, 0.06, 0.18), (8.93, 0.02, 0.09)], ring=2.8, fall=0.5, tick=(4000, 11000, 0.0015, 0.012), warm=0.1),
    'steelbar': dict(parts=[(1, 1.0, 1.0), (2.756, 0.32, 0.55), (5.404, 0.18, 0.3), (8.93, 0.08, 0.16)], ring=3.4, fall=0.7, tick=(3500, 10000, 0.0018, 0.03), warm=0.0)
}


def struck(kind, pitch, velocity, rng, hold=None):
    s = STRUCK[kind]
    f = float(hz(pitch))
    ring = s['ring'] * (523 / f) ** s['fall']
    size = frames(min(ring * 1.15, (hold + 0.5) if hold else 99))
    ratios, amps, rings = [np.array(column, dtype=float) for column in zip(*s['parts'])]
    amps = amps * np.where(ratios > 1.5, (0.3 + 0.9 * velocity), 1.0)
    phases = rng.uniform(-0.35, 0.35, len(ratios)) * (ratios > 1.5)
    voice = modes(ratios * f, amps, rings * ring, size, phases)
    lo, hi, long, level = s['tick']
    burst = noise(4096, rng, -3, lo, hi) * np.exp(-clock(4096) / long) * level * (0.4 + velocity)
    voice[:min(4096, size)] += burst[:size]
    if hold:
        voice *= np.exp(-np.maximum(0, clock(size) - hold) / 0.09)
    return fade(voice, 0.0006 + s['warm'] * 0.004, 0.03) * (0.2 + 0.8 * velocity)


def motor(clip, rate, depth, start):
    t = clock(clip.shape[-1]) + start
    turn = TAU * rate * t
    return np.stack([clip * (1 - depth * (0.5 + 0.5 * np.sin(turn))), clip * (1 - depth * (0.5 + 0.5 * np.sin(turn + 1.1)))])


TABLE = 16384
HOP = 64


def table(harmonics):
    spectrum = np.zeros(TABLE // 2 + 1, dtype=complex)
    spectrum[1:len(harmonics) + 1] = -1j * np.asarray(harmonics) * TABLE / 2
    return np.fft.irfft(spectrum, TABLE).astype(np.float32)


def scan(wave, phase):
    return wave.take((phase * TABLE).astype(np.int64) & (TABLE - 1))


def saw(f, corner, order=1.0, slope=1.0, cap=14000):
    k = np.arange(1, max(2, int(cap / f)))
    return table(1 / k ** slope / (1 + (k * f / corner) ** 2) ** order)


def bend(cents):
    x = cents * (np.log(2) / 1200)
    return 1 + x + 0.5 * x * x


def wander(t, rng, rate, size):
    knots = max(4, int(t[-1] * rate))
    return np.interp(t, np.linspace(0, t[-1], knots), rng.normal(0, size, knots))


def section(pitch, length, velocity, rng, players=5, dark=900, bright=2600, attack=0.28, release=0.45, shake=11.0, spread=0.6, loose=5.0, center=0.0, slope=1.0):
    f = float(hz(pitch))
    steps = int(np.ceil((length + release * 2.2) * SR / HOP)) + 1
    t = np.arange(steps + 1) * HOP / SR
    soft, hard = saw(f, max(dark, f * 1.3), 1.0, slope), saw(f, max(bright, f * 2.2), 1.0, slope)
    swell = (1 - np.exp(-(t / attack) ** 1.6 * 2.2)) * (0.86 + 0.14 * np.sin(np.pi * np.clip(t / max(length, 0.1), 0, 1)))
    swell *= np.exp(-(np.maximum(0, t - length) / release) ** 1.3 * 2.4) * np.clip((t[-1] - t) / 0.04, 0, 1)
    blend = np.clip(velocity * swell, 0, 1).astype(np.float32)
    onset = np.clip((t - 0.15) / 0.5, 0, 1)
    speeds, levels = [], []
    for _ in range(players):
        rate, depth, late = rng.uniform(4.9, 6.1), shake * rng.uniform(0.6, 1.25), rng.uniform(0, 0.03)
        cents = rng.normal(0, loose) + np.sin(TAU * rate * t + rng.uniform(0, TAU)) * depth * onset + wander(t, rng, 2.5, 2.2)
        speeds.append(bend(cents[:-1]) * f / SR)
        levels.append(np.interp(t - late, t, swell, left=0) * (1 + wander(t, rng, 5, 0.10)))
    speeds, levels = np.array(speeds), np.array(levels, dtype=np.float32)
    phases = np.cumsum(speeds * HOP, axis=1) - speeds * HOP + rng.random((players, 1))
    angles = (np.clip(center + rng.uniform(-spread, spread, players), -1, 1) + 1) * np.pi / 4
    sides = (np.stack([np.cos(angles), np.sin(angles)]) * np.sqrt(2)).astype(np.float32)
    out = np.empty((2, steps * HOP), dtype=np.float32)
    ramp = np.arange(HOP)
    part = (ramp / HOP).astype(np.float32)
    for start in range(0, steps, 96):
        end = min(steps, start + 96)
        place = ((phases[:, start:end, None] + speeds[:, start:end, None] * ramp) * TABLE).astype(np.int64) & (TABLE - 1)
        mix = blend[start:end, None]
        voice = soft.take(place) * (1 - mix) + hard.take(place) * mix
        voice *= levels[:, start:end, None] + (levels[:, start + 1:end + 1] - levels[:, start:end])[..., None] * part
        out[:, start * HOP:end * HOP] = sides @ voice.reshape(players, -1)
    return out * (velocity / np.sqrt(players))


FORMANTS = {
    'oo': [(330, 70, 0), (760, 90, -10), (2300, 140, -30), (3100, 180, -36)],
    'oh': [(430, 75, 0), (820, 95, -7), (2450, 140, -26), (3150, 180, -30)],
    'ah': [(690, 95, 0), (1120, 110, -5), (2520, 150, -20), (3250, 190, -24)]
}


def vowel(x, name):
    out = np.zeros_like(x)
    for f, width, level in FORMANTS[name]:
        r = np.exp(-np.pi * width / SR)
        w = TAU * f / SR
        gain = (1 - r) * np.sqrt(1 - 2 * r * np.cos(2 * w) + r * r)
        out += signal.lfilter([gain * db(level)], [1, -2 * r * np.cos(w), r * r], x, axis=-1)
    return out + low(x, 420, 1) * 0.10


def contour(notes, count, glide, attack, release, dip, scoop, rate, depth, late, rng):
    step = 48
    size = count // step + 1
    t = np.arange(size) * step / SR
    pitch, level, shake = np.zeros(size), np.zeros(size), np.zeros(size)
    ordered = sorted(notes, key=lambda item: item[0])
    for index, (start, length, tune, velocity) in enumerate(ordered):
        before = ordered[index - 1] if index else None
        after = ordered[index + 1] if index + 1 < len(ordered) else None
        tied = before is not None and start - (before[0] + before[1]) < 0.045
        slurs = after is not None and after[0] - (start + length) < 0.045
        a = max(0, int((start - (0.0 if tied else 0.06)) * SR / step))
        pitch[a:] = note(tune)
        if not tied and scoop:
            b = int((start + 0.09) * SR / step)
            slide = np.linspace(1, 0, max(1, b - a)) ** 1.6
            pitch[a:b] -= scoop * slide[:len(pitch[a:b])]
        end = after[0] if slurs else start + length
        inside = (t >= start) & (t < end)
        x = (t[inside] - start) / max(end - start, 1e-3)
        rise = np.full(inside.sum(), 1.0) if tied else 1 - np.exp(-((t[inside] - start) / attack) ** 1.5 * 2.5)
        body_shape = 0.90 + 0.16 * np.sin(np.pi * np.clip(x * 1.05, 0, 1) ** 0.8) if length > 0.35 else 0.94
        level[inside] = velocity * rise * body_shape
        if not slurs:
            tail = (t >= end) & (t < end + release * 3)
            level[tail] = np.maximum(level[tail], velocity * 0.9 * np.exp(-((t[tail] - end) / release) ** 1.4 * 2.2))
        if tied:
            notch = np.exp(-((t - start) / 0.018) ** 2)
            level *= 1 - dip * notch
        if length > 0.32:
            shake[inside] = np.clip((t[inside] - start - late) / 0.4, 0, 1)
    pitch[:int(ordered[0][0] * SR / step)] = pitch[int(ordered[0][0] * SR / step)]
    pitch = ndimage.gaussian_filter1d(pitch, glide * SR / step, mode='nearest')
    level = ndimage.gaussian_filter1d(level, 0.006 * SR / step)
    shake = ndimage.gaussian_filter1d(shake, 0.05 * SR / step)
    grid = np.arange(count) / step
    roam = np.interp(grid, np.arange(size), ndimage.gaussian_filter1d(rng.standard_normal(size), 60) * 25)
    speed = rate * (1 + 0.06 * np.interp(grid, np.arange(size), ndimage.gaussian_filter1d(rng.standard_normal(size), 350) * 26))
    wave = np.sin(TAU * np.cumsum(speed) / SR)
    shake = np.interp(grid, np.arange(size), shake)
    tune = np.interp(grid, np.arange(size), pitch) + (roam * 2.2 + depth * wave * shake) / 100
    return hz(tune), np.interp(grid, np.arange(size), level), wave * shake


def phrases(play, notes, count, rng, gap=0.6, lead=0.12, tail=0.7):
    ordered = sorted(notes, key=lambda item: item[0])
    groups = [[ordered[0]]]
    for item in ordered[1:]:
        last = groups[-1][-1]
        if item[0] - (last[0] + last[1]) > gap:
            groups.append([])
        groups[-1].append(item)
    out = np.zeros(count, dtype=np.float32)
    for group in groups:
        start = group[0][0] - lead
        size = frames(group[-1][0] + group[-1][1] + tail - start)
        shifted = [(at - start, *rest) for at, *rest in group]
        lay(out, fade(play(shifted, size, rng), 0.004, 0.05), start)
    return out


def hiss(count, rng, width):
    return low(rng.standard_normal(count), width, 2) * np.sqrt(SR / (2 * width))


FLUTE = np.array([[0, -3, -8, -17, -25, -33, -40, -47], [0, -10, -17, -27, -35, -43, -50, -56], [0, -19, -29, -40, -48, -56, -62, -70]], dtype=float)


def flute(notes, count, rng):
    f, level, wave = contour(notes, count, 0.014, 0.075, 0.075, 0.30, 0.0, 5.1, 9.0, 0.22, rng)
    phase = np.cumsum(f) / SR
    height = np.clip((69 + 12 * np.log2(f / 440) - 60) / 12, 0, 2)
    out = np.zeros(count)
    for k in range(1, 9):
        weight = np.interp(height, [0, 1, 2], FLUTE[:, k - 1])
        drive = level ** (1 + 0.32 * (k - 1)) * (1 + (0.10 + 0.07 * k) * wave)
        out += db(weight) * drive * np.sin(TAU * k * phase + k * 0.7)
        if k <= 4:
            out += db(weight * 0.6 - 25) * np.sqrt(level) * level ** 0.3 * hiss(count, rng, 70 + 25 * k) * np.sin(TAU * k * phase)
    air = band(rng.standard_normal(count), 1800, 7500, 1)
    onset = np.clip(np.gradient(level) * SR / 9.0, 0, 1)
    onset = np.maximum(0, low(onset, 26, 1))
    return high(out * 0.6 + air * (0.010 * level + 0.05 * onset * np.minimum(1, level * 3)), 180)


REED = np.array([
    [0, -36, -6, -35, -11, -30, -15, -27, -20, -29, -25, -33, -30, -37],
    [0, -32, -9, -29, -17, -27, -25, -31, -32, -38, -40, -45, -48, -53],
    [0, -22, -14, -25, -27, -34, -40, -47, -53, -59, -65, -70, -75, -80],
    [0, -19, -20, -30, -36, -44, -52, -60, -67, -74, -80, -85, -90, -95]
], dtype=float)


def clarinet(notes, count, rng):
    f, level, wave = contour(notes, count, 0.010, 0.042, 0.050, 0.40, 0.30, 4.7, 5.0, 0.42, rng)
    phase = np.cumsum(f) / SR
    height = np.clip((69 + 12 * np.log2(f / 440) - 52) / 12, 0, 2.5)
    out = np.zeros(count)
    for k in range(1, 15):
        weight = np.interp(height, [0, 1, 2, 2.5], REED[:, k - 1])
        out += db(weight) * level ** (1 + 0.22 * (k - 1) ** 0.8) * (1 + 0.05 * wave) * np.sin(TAU * k * phase + k * 0.9)
    onset = np.maximum(0, low(np.clip(np.gradient(level) * SR / 11.0, 0, 1), 30, 1))
    air = band(rng.standard_normal(count), 1100, 5200, 1)
    return high(out * 0.6 + air * (0.005 * level + 0.035 * onset * np.minimum(1, level * 3)), 100)


def cello(notes, count, rng):
    f, level, wave = contour(notes, count, 0.026, 0.11, 0.16, 0.22, 0.35, 5.3, 15.0, 0.20, rng)
    phase = np.cumsum(f) / SR
    out = np.zeros(count)
    lowest = float(f.min())
    for corner, lo, hi in ((620, 0.0, 0.45), (1300, 0.45, 0.8), (2500, 0.8, 1.2)):
        share = np.clip(1 - np.abs(level - (lo + hi) / 2) / 0.38, 0, 1)
        out += share * scan(saw(max(lowest, 60), corner, 0.8, 1.0, 9000), phase)
    grain = hiss(count, rng, 1400) * (0.35 + 0.65 * (phase % 1.0 < 0.25))
    out = out * level * (1 + 0.05 * wave) + band(grain, 700, 5200, 1) * 0.022 * level
    return out * 0.5


def whistle(notes, count, rng):
    f, level, wave = contour(notes, count, 0.024, 0.06, 0.06, 0.35, 0.8, 5.6, 17.0, 0.12, rng)
    phase = np.cumsum(f) / SR
    pure = np.sin(TAU * phase) * (1 + 0.10 * wave) + db(-27) * level * np.sin(TAU * 2 * phase + 0.4) + db(-40) * level * np.sin(TAU * 3 * phase)
    breath = hiss(count, rng, 130) * np.sin(TAU * phase + 1.0) * db(-25) + band(rng.standard_normal(count), 1500, 8000, 1) * db(-37)
    return high(pure * level + breath * np.sqrt(level) * np.minimum(1, level * 4), 260) * 0.6


def glow(notes, count, rng):
    f, level, wave = contour(notes, count, 0.030, 0.16, 0.22, 0.12, 0.25, 4.6, 9.0, 0.35, rng)
    phase = np.cumsum(f) / SR
    voice = np.sin(TAU * phase) + db(-17) * np.sin(TAU * 2 * phase + 0.6) * (1 + 0.3 * wave) + db(-25) * np.sin(TAU * 3 * phase) + db(-33) * np.sin(TAU * 5 * phase)
    return level * (voice + hiss(count, rng, 90) * np.sin(TAU * phase) * db(-26))


def deep(pitch, length, velocity, rng, attack=0.018, release=0.14, colour=0.35):
    f = float(hz(pitch))
    size = frames(length + release * 4)
    t = clock(size)
    phase = np.cumsum(f * (1 + 0.012 * np.exp(-t / 0.03))) / SR
    level = (1 - np.exp(-(t / attack) ** 1.4 * 2)) * (0.72 + 0.28 * np.exp(-t / 0.5)) * np.exp(-(np.maximum(0, t - length) / release) ** 1.2 * 2)
    voice = np.sin(TAU * phase) + colour * (0.35 + 0.65 * np.exp(-t / 0.35)) * np.sin(TAU * 2 * phase + 0.5) + colour * 0.45 * np.exp(-t / 0.22) * np.sin(TAU * 3 * phase)
    return soften(voice * level, 0.8, 0.12) * velocity * 0.7


def kick(rng, start=118, end=47, ring=0.26, click=0.10):
    size = frames(ring * 2.2)
    t = clock(size)
    f = end + (start - end) * np.exp(-t / 0.028)
    voice = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-(t / ring) ** 1.25 * 2.6)
    voice += low(rng.standard_normal(size), 1400) * np.exp(-t / 0.004) * click
    return fade(soften(voice, 1.3), 0.0012, 0.02)


def rim(rng, velocity=0.7):
    size = frames(0.16)
    tune = rng.normal(1, 0.006)
    freqs = np.array([412, 742, 1180, 1710, 2240, 3120, 4300]) * tune
    voice = modes(freqs, [0.5, 1.0, 0.85, 0.5, 0.35, 0.2, 0.12], [0.075, 0.062, 0.05, 0.04, 0.03, 0.02, 0.014], size, rng.uniform(0, 1.2, 7))
    voice[:2400] += high(rng.standard_normal(2400), 2200) * np.exp(-clock(2400) / 0.0011) * 0.35
    return fade(voice, 0.0003, 0.02) * velocity


def shaker(rng, velocity=0.6, length=0.085, forward=True):
    size = frames(length * 2.4)
    t = clock(size)
    peak = length * (0.42 if forward else 0.22)
    shape = np.where(t < peak, (t / peak) ** 1.7, np.exp(-(t - peak) / (length * 0.30)))
    grains = rng.standard_normal(size) * (rng.random(size) < 0.35) * 1.6
    voice = band(grains, 3600 if forward else 4300, 10500, 2) + 0.4 * band(grains, 6200, 7600, 1)
    return fade(voice * shape, 0.002, 0.01) * velocity * 0.5


def brush(rng, velocity=0.5, length=0.24, tap=0.5):
    size = frames(length * 2.2)
    t = clock(size)
    shape = np.exp(-(t / length) ** 1.1 * 3.0) * (1 - np.exp(-t / 0.006))
    voice = band(rng.standard_normal(size), 900, 8200, 1) * shape * 0.35
    voice += modes([186, 331, 496], [0.5, 0.3, 0.16], [0.13, 0.10, 0.07], size) * tap * 0.5
    voice[:1800] += band(rng.standard_normal(1800), 1500, 6500, 1) * np.exp(-clock(1800) / 0.003) * tap
    return fade(voice, 0.0008, 0.02) * velocity


def tick(rng, f=2600, ring=0.02, body_level=0.5, grit=0.5):
    size = frames(max(0.05, ring * 3))
    voice = modes([f, f * 1.51, f * 2.37], [1, 0.5, 0.25], [ring, ring * 0.7, ring * 0.45], size, rng.uniform(0, 1.5, 3)) * body_level
    voice[:900] += band(rng.standard_normal(900), 2600, 8200, 1) * np.exp(-clock(900) / 0.0011) * grit
    return fade(voice, 0.0005, 0.01)


def jingles(rng, velocity=0.6, bells=22, spill=0.055, bright=1.0):
    size = frames(0.42)
    out = np.zeros((2, size))
    for _ in range(bells):
        base = rng.uniform(3300, 6400)
        ratios = np.array([1.0, 1.19, 1.52, 1.93, 2.41]) * rng.normal(1, 0.02, 5)
        hits = np.zeros(size)
        start = abs(rng.normal(0, 0.007))
        for _ in range(rng.integers(3, 7)):
            at = frames(start)
            if at < size - 1:
                hits[at] += rng.uniform(0.3, 1.0) * np.exp(-start / spill)
            start += rng.exponential(spill * 0.42) + 0.004
        ring = modes(base * ratios, [1, 0.8, 0.6 * bright, 0.45 * bright, 0.3 * bright], rng.uniform(0.09, 0.24, 5), frames(0.26), rng.uniform(0, TAU, 5))
        voice = signal.fftconvolve(hits, ring)[:size]
        out += pan(voice, rng.uniform(-0.7, 0.7))
    return fade(out, 0.0005, 0.05) * velocity * 0.16


def shakes(rng, count=9, **shape):
    kinds = [jingles(rng, 1.0, **shape) for _ in range(count)]
    return lambda velocity: kinds[int(rng.integers(count))] * velocity


def triangle(rng, velocity=0.4, ring=1.9):
    size = frames(ring * 1.1)
    freqs = np.array([1610, 2490, 4070, 5140, 6290, 8120, 9870, 11900]) * rng.normal(1, 0.003, 8)
    return fade(modes(freqs, [0.22, 0.35, 0.8, 0.6, 0.7, 0.45, 0.3, 0.16], ring * np.array([1, 0.95, 0.8, 0.7, 0.6, 0.45, 0.35, 0.25]), size, rng.uniform(0, TAU, 8)), 0.0005, 0.05) * velocity * 0.3


def swell(rng, length, lo=500, hi=7000, turn=0.85, channels=2):
    size = frames(length)
    t = np.linspace(0, 1, size)
    shape = np.where(t < turn, (t / turn) ** 2.6, (1 - (t - turn) / (1 - turn)) ** 1.5)
    return fade(noise(size, rng, -3, lo, hi, channels) * shape, 0.02, 0.05)
