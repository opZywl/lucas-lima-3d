import itertools
import json
import re
from pathlib import Path

import numpy as np

from audio_dsp import SR, circular, compress, convolve, db, frames, high, limit, loudness, low, note, save, soften, true_peak

ROOT = Path(__file__).resolve().parent.parent
STEMS = ROOT / 'assets-src' / 'audio'
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
SHAPES = {
    '': (0, 4, 7), 'm': (0, 3, 7), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), '69': (0, 2, 4, 7, 9), 'm69': (0, 2, 3, 7, 9),
    '7': (0, 4, 7, 10), 'maj7': (0, 4, 7, 11), 'm7': (0, 3, 7, 10), 'mmaj7': (0, 3, 7, 11),
    '9': (0, 2, 4, 7, 10), 'maj9': (0, 2, 4, 7, 11), 'm9': (0, 2, 3, 7, 10), 'm11': (0, 2, 3, 5, 7, 10), '13': (0, 2, 4, 9, 10),
    '7b9': (0, 1, 4, 7, 10), '13b9': (0, 1, 4, 9, 10), '7b13': (0, 4, 8, 10), '9#11': (0, 2, 4, 6, 10), 'maj7#11': (0, 4, 6, 7, 11), 'maj9#11': (0, 2, 4, 6, 7, 11),
    'sus4': (0, 5, 7), 'sus2': (0, 2, 7), '7sus4': (0, 5, 7, 10), '9sus4': (0, 2, 5, 7, 10), '13sus4': (0, 2, 5, 9, 10),
    'm7b5': (0, 3, 6, 10), 'dim7': (0, 3, 6, 9), 'dim': (0, 3, 6), 'aug': (0, 4, 8), 'add9': (0, 2, 4, 7), 'madd9': (0, 2, 3, 7)
}


def chord(name):
    root, kind, bass = re.fullmatch(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?', name).groups()
    value = lambda text: (NAMES[text[0]] + text.count('#') - text.count('b')) % 12
    base = value(root)
    return dict(name=name, root=base, bass=value(bass) if bass else base, tones=[(base + step) % 12 for step in SHAPES[kind]], steps=SHAPES[kind])


def lead(chords, ranges, ceiling=None, gap=(2, 12), start=None, rootless=False):
    layers = []
    for index, name in enumerate(chords):
        c = chord(name)
        third = [(c['root'] + s) % 12 for s in c['steps'] if s in (3, 4, 5, 2)][:1] if len(c['steps']) == 3 else [(c['root'] + s) % 12 for s in c['steps'] if s in (3, 4) or (s == 5 and 4 not in c['steps'] and 3 not in c['steps'])]
        color = [(c['root'] + s) % 12 for s in c['steps'] if s in (9, 10, 11)]
        choices = [[p for p in range(note(lo), note(hi) + 1) if p % 12 in c['tones']] for lo, hi in ranges]
        layer = []
        for voicing in itertools.product(*choices):
            steps = np.diff(voicing)
            if np.any(steps < 1) or np.any(steps[1:] > gap[1]) or (len(steps) and (steps[0] < gap[0] or steps[0] > 16)):
                continue
            if np.any((np.array(voicing[1:]) < 60) & (steps < 3)):
                continue
            if ceiling and ceiling[index] is not None and voicing[-1] > ceiling[index]:
                continue
            present = {p % 12 for p in voicing}
            cost = 6 * sum(t not in present for t in third) + 4 * sum(t not in present for t in color)
            cost += 2.0 * (len(voicing) - len(present))
            cost += 3 * (rootless and c['root'] in present) + 1.5 * (not rootless and c['root'] not in present)
            cost += 0.05 * np.sum(np.abs(np.array(voicing) - [(note(a) + note(b)) / 2 for a, b in ranges]))
            layer.append((voicing, cost))
        layers.append((np.array([v for v, _ in layer]), np.array([c for _, c in layer])))
    total, trail = [layers[0][1].copy()], []
    if start is not None:
        total[0] += np.abs(layers[0][0] - np.array([note(p) for p in start])).sum(axis=1)
    for (before, _), (after, cost) in zip(layers, layers[1:]):
        move = after[None] - before[:, None]
        step = np.abs(move)
        price = step.sum(axis=2) + np.maximum(0, step - 4).sum(axis=2) * 1.5 + (step[:, :, -1] > 7) * 4
        for a, b in itertools.combinations(range(before.shape[1]), 2):
            gap_before = (before[:, b] - before[:, a])[:, None] % 12
            gap_after = (after[:, b] - after[:, a])[None] % 12
            same = (gap_before == gap_after) & np.isin(gap_before, (0, 7)) & (move[:, :, a] != 0) & (move[:, :, b] != 0)
            price = price + same * 7
        scores = total[-1][:, None] + price + cost[None]
        trail.append(scores.argmin(axis=0))
        total.append(scores.min(axis=0))
    index = int(total[-1].argmin())
    path = [index]
    for back in reversed(trail):
        index = int(back[index])
        path.append(index)
    return [tuple(int(p) for p in layers[i][0][j]) for i, j in enumerate(reversed(path))]


def tune(text, origin):
    out, beat = [], origin
    for word in text.replace('|', ' ').split():
        name, _, rest = word.partition(':')
        length, _, shift = rest.partition('@')
        if shift:
            out.append((origin + float(shift), float(length), name))
            continue
        if name != 'r':
            out.append((beat, float(length), name))
        beat += float(length)
    return out


def harmony(text, origin):
    out, beat = [], origin
    for word in text.replace('|', ' ').split():
        name, length = word.split(':')
        out.append((beat, float(length), name))
        beat += float(length)
    return out


def held(voicings, changes, breaks=(), longest=5.5):
    lines = []
    for voice in range(len(voicings[0])):
        current = None
        for voicing, (beat, length, _) in zip(voicings, changes):
            if current and current[2] == voicing[voice] and beat not in breaks and current[1] < longest:
                current[1] += length
            else:
                current = [beat, length, voicing[voice]]
                lines.append((voice, current))
    return [(voice, *item) for voice, item in lines]


class Score:
    def __init__(self, name, seconds, seed, bpm=None, beats=4):
        self.name, self.seconds, self.count = name, seconds, frames(seconds)
        self.rng = np.random.default_rng(seed)
        self.beat = 60 / bpm if bpm else None
        self.beats = beats
        self.parts, self.chords, self.bars = {}, [], []
        self.dry = np.zeros((2, self.count), dtype=np.float32)
        self.wet = np.zeros((2, self.count), dtype=np.float32)
        self.report = {}

    def at(self, bar, beat=0.0):
        return ((bar - 1) * self.beats + beat) * self.beat

    def tempo(self, spans):
        beats, times = [0.0], [0.0]
        for count, first, last in spans:
            steps = int(count * 48)
            speed = first + (last - first) * (np.arange(steps) + 0.5) / steps
            times.extend(times[-1] + np.cumsum(60 / speed / 48))
            beats.extend(beats[-1] + (np.arange(steps) + 1) / 48)
        self.map = np.array(beats), np.array(times) * self.seconds / times[-1]
        self.stretch = times[-1] / self.seconds

    def when(self, beat):
        beats, times = self.map
        total = beats[-1]
        return float(np.interp(beat % total, beats, times) + (beat // total) * self.seconds)

    def blank(self, channels=2):
        return np.zeros((channels, self.count) if channels > 1 else self.count, dtype=np.float32)

    def log(self, part, start, length, pitch, velocity, exact=None):
        self.parts.setdefault(part, []).append((float(start), float(length), int(note(pitch)), float(velocity), float(start if exact is None else exact)))

    def human(self, start, spread=0.006, late=0.0):
        return start + late + float(np.clip(self.rng.normal(0, spread), -2.2 * spread, 2.2 * spread))

    def touch(self, velocity, spread=0.05):
        return float(np.clip(velocity + self.rng.normal(0, spread), 0.05, 1.0))

    def mix(self, name, x, level, send=-60.0):
        x = np.asarray(x)
        loud = loudness(x)
        gain = db(level - loud) if np.isfinite(loud) else 0
        self.report[name] = round(float(level), 1)
        for channel in range(2):
            part = ((x if x.ndim == 1 else x[channel]) * gain).astype(np.float32)
            self.dry[channel] += part
            if send > -59:
                part *= db(send)
                self.wet[channel] += part

    def finish(self, ir, target=-16.0, tilt=None, squeeze=1.6, drive=0.35, ceiling=-1.8):
        out = self.dry + convolve(self.wet, ir)
        self.dry = self.wet = None
        out = circular(lambda x: low(high(x, 32, 2), 17500, 2), out)
        if tilt is not None:
            out = circular(tilt, out)
        side = circular(lambda x: high(x, 110, 1), (out[:1] - out[1:]) / 2)[0]
        middle = (out[0] + out[1]) / 2
        out = np.stack([middle + side, middle - side])
        out *= db(-20 - loudness(out))
        out = circular(lambda x: compress(x, -21, squeeze, 0.03, 0.28, 10), out, 4)
        out = soften(out * db(-15 - loudness(out)), drive)
        extra = 0.0
        plain = out * db(target - loudness(out))
        for _ in range(2):
            out = circular(lambda x: limit(x, ceiling), plain * db(extra), 1)
            extra += target - loudness(out)
        return out

    def write(self, out):
        STEMS.mkdir(parents=True, exist_ok=True)
        save(STEMS / f'{self.name}.wav', out)
        data = dict(name=self.name, seconds=self.seconds, beat=self.beat, bars=[float(b) for b in self.bars], chords=[(float(t), n) for t, n in self.chords], parts=self.parts, levels=self.report)
        (STEMS / f'{self.name}.json').write_text(json.dumps(data), encoding='utf8')
        middle = np.sqrt(np.mean((out[0] + out[1]) ** 2)) / np.sqrt(np.mean(out[0] ** 2 + out[1] ** 2) * 2)
        print(f'{self.name}: {out.shape[1] / SR:.3f}s  {loudness(out):.2f} LUFS  pico {true_peak(out):.2f} dBTP  mono {20 * np.log10(middle):.2f} dB  dc {np.abs(out.mean(axis=1)).max():.1e}')


def strum(count, rng, spread=0.018, up=False):
    order = np.arange(count)[::-1] if up else np.arange(count)
    return np.sort(np.abs(rng.normal(0, spread * 0.15, count)) + np.linspace(0, spread, count))[np.argsort(order)]
