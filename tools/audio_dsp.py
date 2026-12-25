import re

import numpy as np
from scipy import fft, ndimage, signal
from scipy.io import wavfile

SR = 48000
TAU = 2 * np.pi
STEPS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def note(name):
    if not isinstance(name, str):
        return name
    letter, accidental, octave = re.fullmatch(r'([A-G])([#b]*)(-?\d)', name).groups()
    return STEPS[letter] + accidental.count('#') - accidental.count('b') + 12 * (int(octave) + 1)


def hz(pitch):
    return 440.0 * 2 ** ((np.asarray(note(pitch), dtype=float) - 69) / 12)


def db(value):
    return 10 ** (value / 20)


def to_db(value):
    return 20 * np.log10(np.maximum(np.abs(value), 1e-12))


def frames(seconds):
    return int(round(seconds * SR))


def clock(count):
    return np.arange(count) / SR


def fade(clip, attack=0.002, release=0.01):
    clip = np.array(clip, dtype=np.float64)
    a, r = min(frames(attack), clip.shape[-1]), min(frames(release), clip.shape[-1])
    if a:
        clip[..., :a] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a)
    if r:
        clip[..., -r:] *= 0.5 + 0.5 * np.cos(np.pi * (np.arange(r) + 1) / r)
    return clip


def curve(points, count, smooth=0.0):
    times, values = zip(*points)
    if not smooth:
        return np.interp(clock(count), times, values)
    coarse = np.arange(0, count / SR + 0.02, 0.01)
    line = ndimage.gaussian_filter1d(np.interp(coarse, times, values), smooth * 100, mode='nearest')
    return np.interp(clock(count), coarse, line)


def modes(freqs, amps, rings, count, phases=None, block=256):
    freqs, amps, rings = (np.array(item, dtype=float) for item in np.broadcast_arrays(np.atleast_1d(freqs), amps, rings))
    phases = np.broadcast_to(0.0 if phases is None else phases, freqs.shape)
    keep = (freqs > 0) & (freqs < SR * 0.46) & (np.abs(amps) > 1e-7)
    if not keep.any():
        return np.zeros(count)
    freqs, amps, rings, phases = freqs[keep], amps[keep], rings[keep], phases[keep]
    step = np.log(1e-3) / (rings * SR) + 1j * TAU * freqs / SR
    head = np.exp(step[:, None] * np.arange(block))
    tail = (amps * np.exp(1j * phases))[:, None] * np.exp(step[:, None] * (block * np.arange(-(-count // block))))
    out = tail.imag.T.astype(np.float32) @ head.real.astype(np.float32) + tail.real.T.astype(np.float32) @ head.imag.astype(np.float32)
    return out.reshape(-1)[:count].astype(np.float64)


def sos(kind, freq, order=2):
    return signal.butter(order, np.asarray(freq, dtype=float), kind, fs=SR, output='sos')


def run(stages, x):
    if x.ndim == 1:
        return signal.sosfilt(stages, x)
    out = np.empty_like(x)
    for index in range(len(x)):
        out[index] = signal.sosfilt(stages, x[index])
    return out


def low(x, freq, order=2):
    return run(sos('lowpass', freq, order), x)


def high(x, freq, order=2):
    return run(sos('highpass', freq, order), x)


def band(x, lo, hi, order=2):
    return run(sos('bandpass', (lo, hi), order), x)


def shaped(kind, freq, gain=0.0, q=0.707):
    a, w = 10 ** (gain / 40), TAU * freq / SR
    c, alpha = np.cos(w), np.sin(w) / (2 * q)
    if kind == 'peak':
        b0, b1, b2, a0, a1, a2 = 1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a
    else:
        s = 1 if kind == 'high' else -1
        root = 2 * np.sqrt(a) * alpha
        b0 = a * ((a + 1) + s * (a - 1) * c + root)
        b1 = -2 * s * a * ((a - 1) + s * (a + 1) * c)
        b2 = a * ((a + 1) + s * (a - 1) * c - root)
        a0 = (a + 1) - s * (a - 1) * c + root
        a1 = 2 * s * ((a - 1) - s * (a + 1) * c)
        a2 = (a + 1) - s * (a - 1) * c - root
    return np.array([[b0, b1, b2, a0, a1, a2]]) / a0


def tone(x, *stages):
    return run(np.vstack([shaped(*stage) for stage in stages]), x)


def circular(process, x, lead=2.0):
    size = min(frames(lead), x.shape[-1])
    return process(np.concatenate([x[..., -size:], x], axis=-1))[..., size:]


def fold(x, count):
    out = np.zeros((*x.shape[:-1], count))
    for start in range(0, x.shape[-1], count):
        part = x[..., start:start + count]
        out[..., :part.shape[-1]] += part
    return out


def convolve(x, ir):
    count = x.shape[-1]
    out = np.empty(np.broadcast_shapes(x.shape[:-1], ir.shape[:-1]) + (count,), dtype=np.float32)
    for index in np.ndindex(out.shape[:-1]):
        one = fft.rfft(x[index if x.ndim > 1 else ()].astype(np.float32))
        one *= fft.rfft(fold(ir[index if ir.ndim > 1 else ()], count).astype(np.float32))
        out[index] = fft.irfft(one, count, overwrite_x=True)
    return out


def noise(count, rng, slope=0.0, lo=20.0, hi=20000.0, channels=1):
    freqs = fft.rfftfreq(count, 1 / SR)
    weight = np.maximum(freqs, 1.0) ** (slope / 6.0206)
    weight *= 1 / np.sqrt(1 + (lo / np.maximum(freqs, 1e-3)) ** 8) / np.sqrt(1 + (freqs / hi) ** 8)
    spectrum = weight * (rng.standard_normal((channels, len(freqs))) + 1j * rng.standard_normal((channels, len(freqs))))
    spectrum[:, 0] = 0
    out = fft.irfft(spectrum, count, axis=-1)
    out /= np.sqrt(np.mean(out ** 2, axis=-1, keepdims=True)) + 1e-12
    return out if channels > 1 else out[0]


def drift(count, rng, slowest, fastest):
    freqs = fft.rfftfreq(count, 1 / SR)
    inside = (freqs >= slowest) & (freqs <= fastest)
    spectrum = np.zeros(len(freqs), dtype=complex)
    spectrum[inside] = (rng.standard_normal(inside.sum()) + 1j * rng.standard_normal(inside.sum())) / np.sqrt(np.maximum(freqs[inside], 1e-3))
    out = fft.irfft(spectrum, count)
    return out / (np.sqrt(np.mean(out ** 2)) + 1e-12)


def room(rng, ring=2.4, bass=1.15, air=0.45, predelay=0.018, early=0.35, length=None, dark=7000.0, build=0.02):
    centers = np.array([90, 180, 360, 720, 1440, 2880, 5760, 11520], dtype=float)
    rings = ring * np.interp(np.log2(centers), np.log2([90, 500, 2000, 12000]), [bass, 1.0, 0.82, air])
    count = frames(length or ring * 1.15)
    t = clock(count)
    out = np.zeros((2, count))
    for center, seconds in zip(centers, rings):
        raw = rng.standard_normal((2, count + 4096))
        lo, hi = center / np.sqrt(2), min(center * np.sqrt(2), 21000)
        out += band(raw, lo, hi, 1)[:, 4096:] * 10 ** (-3 * t / seconds)
    out *= 1 - np.exp(-t / build)
    out = low(out, dark, 1)
    out /= np.sqrt(np.sum(out ** 2, axis=-1, keepdims=True))
    start = frames(predelay)
    ir = np.zeros((2, count + start))
    ir[:, start:] = out
    for index in range(14):
        at = frames(0.006 + 0.075 * rng.random() ** 1.3)
        size = early * 0.5 * (0.82 ** index) * rng.choice([-1, 1])
        pan = rng.uniform(0.15, 0.85)
        ir[0, at] += size * np.cos(pan * np.pi / 2)
        ir[1, at + int(rng.integers(0, 22))] += size * np.sin(pan * np.pi / 2)
    return high(low(ir, 11000, 1), 110, 1)


def echoes(delay, feedback, count, cross=True, dark=2600.0, bright=220.0):
    span = frames(delay * count) + 6000
    out = np.zeros((2, span))
    tap = np.zeros(4000)
    tap[0] = 1.0
    for index in range(count):
        tap = high(low(tap, dark, 1), bright, 1)
        at = frames(delay * (index + 1))
        side = index % 2 if cross else 0
        size = feedback ** index
        out[side, at:at + 4000] += tap * size
        out[1 - side, at:at + 4000] += tap * size * (0.28 if cross else 1.0)
    return out


def pan(clip, where):
    angle = (where + 1) * np.pi / 4
    return np.stack([clip * np.cos(angle), clip * np.sin(angle)]) * np.sqrt(2)


def lay(buffer, clip, seconds, gain=1.0, where=0.0):
    count = buffer.shape[-1]
    if buffer.ndim == 2 and clip.ndim == 1:
        angle = (where + 1) * np.pi / 4
        for channel, share in enumerate((np.cos(angle) * np.sqrt(2), np.sin(angle) * np.sqrt(2))):
            lay(buffer[channel], clip, seconds, gain * share)
        return
    start = int(round(seconds * SR)) % count
    done = 0
    while done < clip.shape[-1]:
        size = min(count - start, clip.shape[-1] - done)
        buffer[..., start:start + size] += clip[..., done:done + size] * gain
        done += size
        start = 0


def follow(level, attack, release, step):
    up, down = np.exp(-step / attack), np.exp(-step / release)
    out = np.empty_like(level)
    state = level[0]
    for index, value in enumerate(level):
        rate = up if value > state else down
        state = value + (state - value) * rate
        out[index] = state
    return out


def compress(x, threshold=-20.0, ratio=1.8, attack=0.025, release=0.22, knee=8.0, key=None):
    block = 48
    source = x if key is None else key
    power = np.mean(np.atleast_2d(source) ** 2, axis=0)
    blocks = len(power) // block
    level = 10 * np.log10(power[:blocks * block].reshape(blocks, block).mean(axis=1) + 1e-12)
    over = level - threshold
    drop = np.where(over <= -knee / 2, 0, np.where(over >= knee / 2, over, (over + knee / 2) ** 2 / (2 * knee))) * (1 / ratio - 1)
    gain = -follow(-drop, attack, release, block / SR)
    return x * db(np.interp(np.arange(x.shape[-1]), np.arange(blocks) * block + block / 2, gain))


def crest(x, block=1 << 18, edge=64):
    count = x.shape[-1]
    peak = np.empty(count)
    for start in range(0, count, block):
        a, b = max(0, start - edge), min(count, start + block + edge)
        dense = np.max(np.abs(signal.resample_poly(x[..., a:b], 4, 1, axis=-1)), axis=0).reshape(-1, 4).max(axis=1)
        size = min(block, count - start)
        peak[start:start + size] = dense[start - a:start - a + size]
    return peak


def limit(x, ceiling=-1.5, look=0.005, release=0.09):
    top = db(ceiling)
    need = np.minimum(1.0, top / np.maximum(crest(x), 1e-9))
    size = frames(look)
    need = ndimage.minimum_filter1d(need, 2 * size + 1, mode='nearest')
    slow = signal.lfilter([1 - np.exp(-1 / (release * SR))], [1, -np.exp(-1 / (release * SR))], need[::-1] - 1)[::-1] + 1
    need = np.minimum(need, slow)
    window = np.hanning(2 * size + 1)
    return x * signal.oaconvolve(np.pad(need, size, mode='edge'), window / window.sum(), mode='valid')


def soften(x, drive=1.0, bias=0.0):
    return (np.tanh(x * drive + bias) - np.tanh(bias)) / drive


WEIGHTING = np.array([
    [1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, 0.73248077421585],
    [1.0, -2.0, 1.0, 1, -1.99004745483398, 0.99007225036621]
])


def loudness(x, gated=True):
    x = np.atleast_2d(x)
    hop = frames(0.1)
    if x.shape[-1] < hop * 4:
        x = np.pad(x, ((0, 0), (0, hop * 4 - x.shape[-1])))
    blocks = x.shape[-1] // hop
    power = np.zeros(blocks)
    for channel in x:
        weighted = signal.sosfilt(WEIGHTING, channel)[:blocks * hop].reshape(blocks, hop)
        power += np.einsum('ij,ij->i', weighted, weighted) / hop
    power = np.convolve(power, np.full(4, 0.25), 'valid') * (2 if len(x) == 1 else 1)
    if not gated:
        return -0.691 + 10 * np.log10(power.max() + 1e-12)
    loud = power[power > 10 ** ((-70 + 0.691) / 10)]
    if not len(loud):
        return -np.inf
    loud = loud[loud > loud.mean() * 0.1]
    return -0.691 + 10 * np.log10(loud.mean())


def true_peak(x):
    return float(to_db(crest(np.atleast_2d(x)).max()))


def save(path, x):
    wavfile.write(str(path), SR, np.atleast_2d(x).T.astype(np.float32))


def load(path):
    rate, data = wavfile.read(str(path))
    if data.dtype.kind == 'i':
        data = data / float(np.iinfo(data.dtype).max)
    data = np.atleast_2d(data.T).astype(np.float64)
    return data if rate == SR else signal.resample_poly(data, SR, rate, axis=-1)
