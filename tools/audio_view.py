from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import signal

from audio_dsp import SR, hz, to_db

INK, DIM, LINE, BACK = (255, 255, 255), (161, 161, 170), (39, 39, 42), (17, 15, 16)
RAMP = np.array([[8, 7, 10], [38, 22, 66], [96, 34, 130], [178, 52, 122], [240, 110, 74], [252, 196, 92], [255, 255, 230]], dtype=float)


def font(size):
    for name in ('consola.ttf', 'DejaVuSansMono.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def heat(values):
    spot = np.clip(values, 0, 1) * (len(RAMP) - 1)
    base = np.minimum(spot.astype(int), len(RAMP) - 2)
    return (RAMP[base] + (RAMP[base + 1] - RAMP[base]) * (spot - base)[..., None]).astype(np.uint8)


def spectrogram(x, width, height, lo=30.0, hi=20000.0, floor=-96.0, size=4096):
    x = np.atleast_2d(x).mean(axis=0)
    x = np.pad(x, (size // 2, size // 2))
    window = np.hanning(size)
    starts = np.linspace(0, len(x) - size, width).astype(int)
    image = np.zeros((height, width))
    bins = np.geomspace(lo, hi, height + 1) * size / SR
    for column, start in enumerate(starts):
        power = np.abs(np.fft.rfft(x[start:start + size] * window)) ** 2 / (window.sum() / 2) ** 2
        total = np.concatenate([[0], np.cumsum(power)])
        edges = np.interp(bins, np.arange(len(total)), total)
        span = np.maximum(np.diff(bins), 1.0)
        thin = np.interp((bins[1:] + bins[:-1]) / 2, np.arange(len(power)), power)
        image[::-1, column][:] = np.where(np.diff(bins) > 1, np.diff(edges) / np.sqrt(span), thin)
    return np.clip((10 * np.log10(image + 1e-14) - floor) / -floor, 0, 1)


def sheet(path, rows, width=1500, height=300, marks=(), lo=30.0, hi=20000.0, floor=-96.0, size=4096):
    left, wave, gap = 64, 70, 34
    canvas = Image.new('RGB', (width + left + 12, len(rows) * (height + wave + gap) + 8), BACK)
    draw = ImageDraw.Draw(canvas)
    small, title = font(11), font(14)
    top = 4
    for name, x in rows:
        x = np.atleast_2d(x)
        seconds = x.shape[-1] / SR
        peak = to_db(np.max(np.abs(x)))
        rms = 10 * np.log10(np.mean(x ** 2) + 1e-14)
        draw.text((left, top), f'{name}   {seconds:.2f}s  pico {peak:.1f} dBFS  rms {rms:.1f}', INK, title)
        top += 20
        edges = np.linspace(0, x.shape[-1], width + 1).astype(int)
        for channel in range(len(x)):
            middle = top + wave * (channel + 0.5) / len(x)
            scale = wave / len(x) * 0.48
            for column in range(width):
                piece = x[channel, edges[column]:max(edges[column] + 1, edges[column + 1])]
                draw.line([(left + column, middle - piece.max() * scale), (left + column, middle - piece.min() * scale)], DIM)
        top += wave
        canvas.paste(Image.fromarray(heat(spectrogram(x, width, height, lo, hi, floor, size))), (left, top))
        for f in (50, 100, 200, 500, 1000, 2000, 5000, 10000, 15000):
            if lo < f < hi:
                y = top + height * (1 - np.log(f / lo) / np.log(hi / lo))
                draw.line([(left - 5, y), (left, y)], DIM)
                draw.text((4, y - 6), f'{f}', DIM, small)
        step = next(s for s in (0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20) if seconds / s <= 24)
        for index in range(int(seconds / step) + 1):
            at = left + width * index * step / seconds
            draw.line([(at, top + height - 6), (at, top + height)], INK)
            draw.text((at + 2, top + height - 14), f'{index * step:g}', INK, small)
        for mark in marks:
            at = left + width * mark / seconds
            draw.line([(at, top), (at, top + 8)], (0, 255, 0))
        top += height + gap - 20
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    canvas.crop((0, 0, canvas.width, min(canvas.height, int(top) + 6))).save(path)


def spectrum(path, rows, width=1500, height=320, lo=20.0, hi=20000.0, floor=-100.0, targets=()):
    left = 64
    canvas = Image.new('RGB', (width + left + 12, len(rows) * (height + 34) + 8), BACK)
    draw = ImageDraw.Draw(canvas)
    small, title = font(11), font(14)
    top = 4
    for name, x in rows:
        x = np.atleast_2d(x).mean(axis=0)
        size = min(len(x), 1 << 16)
        freqs, power = signal.welch(x, SR, 'hann', size, scaling='spectrum')
        level = 10 * np.log10(power * 2 + 1e-16)
        draw.text((left, top), name, INK, title)
        top += 20
        draw.rectangle([left, top, left + width, top + height], outline=LINE)
        for target in targets:
            if lo < target < hi:
                at = left + width * np.log(target / lo) / np.log(hi / lo)
                draw.line([(at, top), (at, top + height)], (60, 30, 90))
        spot = left + width * np.log(np.maximum(freqs, 1e-3) / lo) / np.log(hi / lo)
        inside = (freqs > lo) & (freqs < hi)
        points = list(zip(spot[inside], top + height * np.clip(level[inside] / floor, 0, 1)))
        draw.line(points, INK)
        for f in (30, 50, 100, 200, 500, 1000, 2000, 5000, 10000):
            if lo < f < hi:
                at = left + width * np.log(f / lo) / np.log(hi / lo)
                draw.text((at + 2, top + height - 14), f'{f}', DIM, small)
        for level_line in range(0, int(floor), -20):
            y = top + height * level_line / floor
            draw.text((8, y - 5), f'{level_line}', DIM, small)
        top += height + 14
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    canvas.save(path)


def roll(path, title, seconds, parts, bars=(), chords=(), width=2000, height=640, lo=None, hi=None):
    pitches = [pitch for _, _, notes in parts for _, _, pitch, _ in notes]
    lo = lo if lo is not None else int(min(pitches)) - 2
    hi = hi if hi is not None else int(max(pitches)) + 2
    left, top = 50, 44
    canvas = Image.new('RGB', (width + left + 10, height + top + 20), BACK)
    draw = ImageDraw.Draw(canvas)
    small = font(11)
    draw.text((left, 4), title, INK, font(14))
    key = height / (hi - lo)
    for pitch in range(lo, hi):
        y = top + height - (pitch - lo + 1) * key
        if pitch % 12 in (1, 3, 6, 8, 10):
            draw.rectangle([left, y, left + width, y + key], fill=(24, 22, 24))
        if pitch % 12 == 0:
            draw.text((8, y - 1), f'C{pitch // 12 - 1}', DIM, small)
    for bar in bars:
        at = left + width * bar / seconds
        draw.line([(at, top), (at, top + height)], (58, 58, 64))
    for at, label in chords:
        draw.text((left + width * at / seconds + 2, top - 14), label, (252, 196, 92), small)
    offset = left + 320
    for name, colour, notes in parts:
        draw.text((offset, 5), name, colour, small)
        offset += 14 + 7 * len(name)
        for start, length, pitch, velocity in notes:
            shade = tuple(int(c * (0.45 + 0.55 * min(1, velocity))) for c in colour)
            x0, x1 = left + width * start / seconds, left + width * min(seconds, start + length) / seconds
            y = top + height - (pitch - lo + 1) * key
            draw.rectangle([x0, y + 0.5, max(x0 + 2, x1 - 1), y + max(key - 0.5, 2)], fill=shade)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    canvas.save(path)


def partials(x, pitch, count=6):
    x = np.atleast_2d(x).mean(axis=0)
    size = 1 << 17
    window = np.hanning(len(x))
    power = np.abs(np.fft.rfft(x * window, size * 2))
    out = []
    for k in range(1, count + 1):
        f = hz(pitch) * k
        a, b = int(f * 0.975 * size * 2 / SR), int(f * 1.025 * size * 2 / SR) + 2
        i = a + int(np.argmax(power[a:b]))
        p, q, r = np.log(power[i - 1:i + 2] + 1e-20)
        spot = i + 0.5 * (p - r) / (p - 2 * q + r - 1e-20)
        out.append((1200 * np.log2(spot * SR / (size * 2) / f), float(to_db(power[i] / power.max()))))
    return out
