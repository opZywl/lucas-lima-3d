import numpy as np

from audio_dsp import SR, TAU, circular, clock, convolve, curve, db, drift, echoes, frames, high, hz, lay, low, noise, note, room, soften, tone
from audio_score import Score, lead, strum
from audio_voices import brush, deep, glow, kick, phrases, rhodes, section, struck, swell, tick

SECONDS = 91.43
BARS = 32
VOICINGS = [
    (1, 'Cm9', 'Eb3 G3 Bb3 D4', 'C2'), (3, 'Abmaj9', 'Eb3 G3 Bb3 C4', 'Ab1'), (5, 'Ebmaj9', 'D3 F3 G3 Bb3', 'Eb2'), (7, 'Gm7', 'D3 F3 G3 Bb3', 'G1'), (8, 'Gm11', 'D3 F3 Bb3 C4', 'G1'),
    (9, 'Cm11', 'Eb3 G3 Bb3 D4 F4', 'C2'), (11, 'Abmaj9', 'Eb3 Bb3 C4 G4', 'Ab1'), (13, 'Ebmaj9', 'D3 G3 Bb3 F4', 'Eb2'), (15, '9sus4', 'Eb3 Ab3 C4 F4', 'Bb1'),
    (17, 'Fm9', 'Eb3 Ab3 C4 G4', 'F2'), (19, 'Dbmaj9#11', 'F3 Ab3 C4 G4', 'Db2'), (21, 'Ebmaj9', 'F3 G3 Bb3 D4', 'Eb2'), (23, 'Abmaj9', 'Eb3 G3 Bb3 C4', 'Ab1'), (24, 'Gm11', 'D3 F3 Bb3 C4', 'G1'),
    (25, 'Cm9', 'Eb3 G3 Bb3 D4', 'C2'), (27, 'Abmaj9', 'Eb3 G3 Bb3 C4', 'Ab1'), (29, 'Ebmaj9', 'D3 F3 G3 Bb3', 'Eb2'), (31, 'Gm7', 'D3 F3 G3 Bb3', 'G1')
]
BELLS = [
    (2, 1.0, 'G5', .62), (2, 1.5, 'F5', .5), (2, 2.5, 'D5', .56), (4, 1.0, 'G5', .6), (4, 1.5, 'Eb5', .48), (4, 2.5, 'C5', .55),
    (6, 1.0, 'F5', .6), (6, 1.5, 'D5', .48), (6, 2.5, 'Bb4', .55), (8, 1.0, 'D5', .55), (8, 1.5, 'C5', .45), (8, 2.5, 'F5', .6),
    (10, 1.0, 'G5', .62), (10, 1.5, 'F5', .5), (10, 2.5, 'Bb5', .62), (12, 0.5, 'G5', .52), (12, 1.5, 'Eb5', .46), (12, 2.5, 'F5', .52), (12, 3.5, 'G5', .58),
    (14, 1.0, 'D6', .55), (14, 1.5, 'Bb5', .5), (14, 2.5, 'F5', .56), (16, 1.0, 'Eb5', .48), (16, 1.5, 'F5', .5), (16, 2.5, 'Ab5', .56), (16, 3.5, 'C6', .6),
    (18, 3.0, 'C6', .36), (20, 2.5, 'G5', .4), (20, 3.0, 'C6', .36), (22, 3.5, 'D6', .36),
    (26, 1.0, 'G5', .6), (26, 1.5, 'F5', .48), (26, 2.5, 'D5', .54), (28, 1.0, 'G5', .56), (28, 1.5, 'Eb5', .45), (28, 2.5, 'C5', .5), (30, 1.0, 'F5', .5), (30, 2.5, 'Bb4', .46)
]
LEAD = [
    (17, 0, 'C5', 3, .62), (17, 3, 'Eb5', 1, .6), (18, 0, 'G5', 3.4, .72), (19, 0, 'F5', 3, .7), (19, 3, 'Eb5', 1, .58), (20, 0, 'C5', 3.4, .6),
    (21, 0, 'D5', 3, .64), (21, 3, 'F5', 1, .62), (22, 0, 'Bb5', 2, .76), (22, 2, 'G5', 1.4, .66), (23, 0, 'Eb5', 3, .64), (23, 3, 'C5', 1, .52), (24, 0, 'D5', 3.0, .56)
]


def swung(beat, amount=0.035):
    return beat + (amount if abs((beat * 4) % 2 - 1) < 0.01 else 0)


def build():
    s = Score('lucas', SECONDS, 84, bpm=BARS * 4 * 60 / SECONDS)
    s.bars = [s.at(bar) for bar in range(1, BARS + 1)]
    spans = [(bar, (VOICINGS[i + 1][0] if i + 1 < len(VOICINGS) else BARS + 1)) for i, (bar, *_) in enumerate(VOICINGS)]
    s.chords = [(s.at(bar), 'Bb9sus4' if name == '9sus4' else name) for bar, name, *_ in VOICINGS]
    rng = s.rng

    keys = s.blank()
    for (bar, _, voicing, _), (_, until) in zip(VOICINGS, spans):
        tones = voicing.split()
        long = until - bar
        if long == 1:
            hits = [(0, 0, tones, .5, 2.9), (0, 3.0, tones[1:], .36, 0.95)] if bar < 9 or bar > 16 else [(0, 0, tones, .5, 3.6)]
        elif bar < 9:
            hits = [(0, 0, tones, .56, 3.35), (0, 3.5, tones[1:], .40, 2.2), (1, 3.0, tones[:2], .30, .95)]
        elif bar < 17:
            hits = [(0, 0, tones, .60, 1.35), (0, 1.5, tones[1:], .42, .8), (0, 2.5, tones, .50, 2.3), (1, 3.0, tones[-3:], .38, .9)]
        elif bar < 25:
            hits = [(0, 0, tones, .54, 3.9), (1, 0.0, tones[1:], .40, 1.9), (1, 2.0, tones, .44, 1.9)]
        else:
            hits = [(0, 0, tones, .52, 3.4), (0, 3.5, tones[1:], .36, 3.6)]
        for offset, beat, group, velocity, length in hits:
            start = s.human(s.at(bar + offset, swung(beat)), 0.007, 0.004)
            for pitch, late in zip(group, strum(len(group), rng, 0.016 if beat else 0.028)):
                v = s.touch(velocity, 0.035)
                clip = rhodes(pitch, v, length * s.beat, rng)
                s.log('rhodes', start + late, length * s.beat, pitch, v, s.at(bar + offset, beat))
                lay(keys, clip, start + late, 1, (note(pitch) - 58) / 40)
    t = clock(s.count)
    turn = np.sin(TAU * t * round(SECONDS * 0.62) / SECONDS)
    keys[0] *= 1 + 0.20 * turn
    keys[1] *= 1 - 0.20 * turn
    keys = circular(lambda x: tone(low(soften(x, 1.6, 0.1), 5200, 1), ('low', 160, -2.5), ('peak', 230, -3.0, 0.9), ('peak', 2100, 2.5, 0.7)), keys)
    wide = np.stack([np.roll(keys[1], frames(0.011)), np.roll(keys[0], frames(0.0137))])
    keys = keys + wide * 0.22

    bass = s.blank(1)
    lines = {0: [(0, 2.6, 0, .8), (3.5, .45, 7, .5)], 1: [(0, 1.4, 0, .66), (2.5, 1.3, 12, .52)]}
    for (bar, _, _, root), (_, until) in zip(VOICINGS, spans):
        for offset in range(until - bar):
            here = bar + offset
            if here < 5 or here > 30:
                continue
            for beat, length, step, velocity in ([(0, 3.7, 0, .72)] if here in (5, 6, 7, 8, 29, 30) else lines[offset % 2]):
                pitch = note(root) + (step if note(root) + step <= note('Eb3') else step - 12)
                start = s.human(s.at(here, beat), 0.004, 0.006)
                v = s.touch(velocity, 0.03)
                lay(bass, deep(pitch, length * s.beat, v, rng), start)
                s.log('bass', start, length * s.beat, pitch, v, s.at(here, beat))

    names = [name for _, name in s.chords]
    voices = lead(names, [('G2', 'D3'), ('C3', 'Bb3'), ('F3', 'Eb4'), ('Bb3', 'G4')], start=('G2', 'Eb3', 'Bb3', 'D4'), rootless=True)
    pad = s.blank()
    for (bar, until), voicing in zip(spans, voices):
        length = (until - bar) * 4 * s.beat
        for index, pitch in enumerate(voicing):
            clip = section(pitch, length + 0.5, .62, rng, 4, 420, 1150, 1.1, 1.3, 7, 0.8, 7.5, slope=0.95)
            lay(pad, clip, s.at(bar) - 0.12, 0.8 if index else 0.6)
            s.log('pad', s.at(bar), length, pitch, .4)
    shape = curve([(0, .62), (s.at(9), .7), (s.at(17), 1.15), (s.at(22), 1.25), (s.at(25), .85), (s.at(31), .62), (SECONDS, .62)], s.count, 1.0)
    pad = circular(lambda x: high(low(x, 2900, 2), 190, 2), pad) * shape

    bells = s.blank()
    for bar, beat, pitch, velocity in BELLS:
        start = s.human(s.at(bar, swung(beat)), 0.008, 0.008)
        v = s.touch(velocity, 0.03)
        clip = struck('glass', pitch, v, rng)
        lay(bells, low(clip, 6800, 1), start, 1, float(rng.uniform(-0.35, 0.35)))
        s.log('bells', start, 1.0, pitch, v, s.at(bar, beat))
    bells = bells + convolve(bells, echoes(0.75 * s.beat, 0.55, 6)) * 0.42

    notes = [(s.human(s.at(bar, beat), 0.008, 0.01), length * s.beat * (1.02 if length <= 1 or beat == 0 and length == 3 else 1), pitch, v) for bar, beat, pitch, length, v in LEAD]
    voice = phrases(glow, notes, s.count, rng)
    voice = np.stack([voice, np.roll(voice, frames(0.009))])
    voice = voice + convolve(voice, echoes(1.5 * s.beat, 0.45, 4)) * 0.35
    for (start, length, pitch, v), (bar, beat, *_) in zip(notes, LEAD):
        s.log('lead', start, length, pitch, v, s.at(bar, beat))

    drum = s.blank(1)
    snap, hats, dust = s.blank(), s.blank(), s.blank()
    for bar in range(5, 31):
        full = 9 <= bar <= 28 and bar not in (16, 24)
        beats = ([0, 2.5] if bar % 2 else [0, 1.75, 2.5]) if full else ([0] if bar in (7, 16, 24) else [])
        for beat in beats:
            start = s.human(s.at(bar, beat), 0.002)
            v = s.touch(.8 if beat == 0 else .56, 0.03)
            lay(drum, kick(rng, 104, 46, 0.24, 0.05), start, v)
            s.log('kick', start, 0.1, 36, v, s.at(bar, beat))
        if full:
            start = s.human(s.at(bar, 2), 0.003, 0.010)
            lay(snap, brush(rng, s.touch(.5, .04), 0.13, 0.35), start, 0.8, 0.12)
            lay(snap, tick(rng, 1480, 0.018, 0.4, 0.35), start + 0.003, 0.55, -0.12)
            s.log('snap', start, 0.1, 38, .5, s.at(bar, 2))
            for index in range(16):
                beat = index / 4
                odd = index % 4 == 2
                if not odd and rng.random() > (0.26 if index % 2 else 0.12):
                    continue
                start = s.human(s.at(bar, swung(beat, 0.045)), 0.003)
                v = s.touch(.55 if odd else .24, 0.06)
                size = frames(0.07)
                clip = high(rng.standard_normal(size), 7200, 2) * np.exp(-clock(size) / (0.013 if odd else 0.007)) * v
                lay(hats, clip, start, 0.6, 0.35 if index % 8 < 4 else -0.3)
                s.log('hats', start, 0.05, 42, v, s.at(bar, beat))
    scale = [note(p) for p in ('C7', 'Eb7', 'G7', 'Bb7', 'F7', 'G6', 'Bb6')]
    for bar in range(1, BARS + 1):
        for index in range(16):
            if rng.random() < (0.10 if 5 <= bar <= 28 else 0.055):
                beat = index / 4
                start = s.human(s.at(bar, beat), 0.003)
                v = float(rng.uniform(.25, .8))
                lay(dust, tick(rng, float(hz(int(rng.choice(scale)))), float(rng.uniform(0.008, 0.026)), 0.6, 0.28), start, v, float(rng.uniform(-0.85, 0.85)))
                s.log('clicks', start, 0.05, 80, v, s.at(bar, beat))
    dust = dust + convolve(dust, echoes(0.75 * s.beat, 0.5, 4, dark=5200)) * 0.4

    air = np.zeros((2, s.count))
    for bar in (9, 17, 25, 33):
        clip = swell(rng, 4.2, 380, 5200, 0.9)
        lay(air, clip, s.at(bar) - 3.85, 1.0 if bar in (9, 17) else 0.7)
    bed = noise(s.count, rng, -4.5, 260, 7000, 2) * (1 + 0.25 * drift(s.count, rng, 1 / SECONDS, 0.12))

    pump = np.ones(s.count)
    for start, _, _, v, _ in s.parts['kick']:
        dip = 1 - 0.20 * v * np.exp(-clock(frames(0.5)) / 0.13)
        at = frames(start) % s.count
        size = min(len(dip), s.count - at)
        pump[at:at + size] *= dip[:size]

    s.mix('rhodes', keys * pump, -20.0, -11)
    s.mix('bass', bass, -24.5)
    s.mix('pad', pad * pump, -28.5, -9)
    s.mix('bells', bells, -25.5, -5)
    s.mix('lead', voice, -25.0, -6)
    s.mix('kick', drum, -29.0)
    s.mix('snap', snap, -32.0, -5)
    s.mix('hats', low(hats, 10500, 2), -39.5, -12)
    s.mix('clicks', dust, -38.5, -6)
    s.mix('air', air, -36.0, -8)
    s.mix('bed', bed, -50.0)
    ir = room(np.random.default_rng(1), ring=3.4, bass=1.1, air=0.35, predelay=0.028, early=0.22, dark=5200)
    return s, s.finish(ir, tilt=lambda x: tone(x, ('low', 80, 0.8), ('peak', 210, -2.0, 0.9), ('peak', 3200, 1.5, 0.6)))
