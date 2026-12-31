import numpy as np

from audio_dsp import TAU, band, circular, clock, convolve, curve, db, echoes, fade, frames, high, hz, lay, low, noise, note, room, soften, tone
from audio_magic import bowl, hoo
from audio_score import Score, chord, harmony, lead, tune
from audio_voices import brush, clarinet, deep, nylon_body, phrases, pluck, section, shaker, struck, swell, tick, upright_body, vowel, whistle

SECONDS = 90.0
BARS = 36
HOME, OPEN, LAKE, BACK = 5, 13, 21, 29

CHORDS = '''Em9:2 A6:3 | Em9:2 A6:3 | Em9:2 A6:3 | Bm11:5
| Em9:2 A6:3 | A6:2 Dadd9:3 | Gmaj9:2 A6:3 | A13:5 | Em9:2 A6:3 | F#m7:2 Bm7:3 | Gmaj9:2 Bm9:3 | A13:2 Em9:3
| Gmaj9#11:5 | A6/G:5 | F#m7:5 | Bm9:5 | Gmaj9:5 | A13:5 | Cmaj9#11:5 | Dadd9:5
| D69:10 | G69:10 | C69:10 | A69:10
| Em9:2 A6:3 | A6:2 Dadd9:3 | Gmaj9:2 A6:3 | A13:5 | Em9:2 A6:3 | F#m7:2 Bm7:3 | Gmaj9:2 Bm9:3 | A13:2 Em9:3'''
BASS = {
    1: [], 2: [(0, 1.7, 'E2', .62), (2, 1.6, 'A1', .7), (4.5, .4, 'B1', .42)], 3: [(0, 1.7, 'E2', .7), (2, 1.6, 'A1', .7), (4, .8, 'C#2', .5)], 4: [(0, 1.8, 'B1', .72), (2, 1.4, 'F#2', .6), (3.5, .45, 'E2', .46), (4, .45, 'F#2', .5), (4.5, .45, 'D2', .5)],
    5: [(0, 1.7, 'E2', .74), (2, 1.8, 'A1', .7), (4.5, .4, 'B1', .44)], 6: [(0, 1.7, 'C#2', .72), (2, 1.7, 'D2', .7), (4, .45, 'E2', .46), (4.5, .4, 'F#2', .5)], 7: [(0, 1.7, 'G2', .74), (2, 1.8, 'A2', .66), (4.5, .4, 'B1', .44)], 8: [(0, 1.4, 'A1', .74), (1.5, .4, 'E2', .46), (2, 1.4, 'A2', .62), (3.5, .9, 'G2', .56), (4.5, .4, 'F#2', .5)],
    9: [(0, 1.7, 'E2', .74), (2, 1.8, 'A1', .7), (4.5, .4, 'E2', .44)], 10: [(0, 1.7, 'F#2', .72), (2, 1.7, 'B1', .7), (4, .45, 'D2', .48), (4.5, .4, 'F#2', .5)], 11: [(0, 1.7, 'G2', .74), (2, 1.8, 'B1', .7), (4.5, .4, 'B1', .46)], 12: [(0, 1.7, 'A1', .74), (2, 1.4, 'E2', .7), (3.5, .4, 'B1', .5), (4, .7, 'E2', .56)],
    13: [(0, 1.9, 'G2', .72), (2, 2.4, 'D2', .62), (4.5, .4, 'A2', .46)], 14: [(0, 1.9, 'G2', .7), (2, 2.4, 'E2', .62), (4.5, .4, 'G2', .46)], 15: [(0, 1.9, 'F#2', .7), (2, 2.4, 'C#2', .62), (4.5, .4, 'A1', .46)], 16: [(0, 1.9, 'B1', .72), (2, 1.9, 'F#2', .62), (4, .9, 'A2', .5)],
    17: [(0, 1.9, 'G2', .74), (2, 2.4, 'D2', .64), (4.5, .4, 'G2', .48)], 18: [(0, 1.9, 'A2', .72), (2, 2.4, 'E2', .64), (4.5, .4, 'D2', .48)], 19: [(0, 1.9, 'C2', .74), (2, 2.8, 'G2', .62)], 20: [(0, 4.4, 'D2', .7)],
    28: [(2, 1.4, 'A1', .5), (3.5, .45, 'B1', .52), (4, .45, 'C#2', .58), (4.5, .45, 'D2', .62)]
}
BASS.update({BACK + step: BASS[HOME + step] for step in range(7)})
BASS[36] = [(0, 1.7, 'A1', .74), (2, 1.3, 'E2', .7), (4, .3, 'E1', .8)]

REED_ASK = '''G4:.5 F#4:.3 r:.7 B4:1 A4:.5 C#5:.5 B4:.3 r:1.2 | E4:.5 F#4:.3 r:.7 D4:1 E4:.35 r:2.15
| G4:.5 F#4:.3 r:.7 B4:1 A4:.5 C#5:.5 D5:.5 E5:.5 F#5:.5 | G5:1.5 F#5:.5 E5:.5 C#5:.5 A4:.3 r:.7 B4:.3 r:.7'''
REED_TELL = '''G4:.5 F#4:.3 r:.7 B4:1 A4:.5 C#5:.5 B4:.3 r:1.2 | E4:.5 F#4:.3 r:.7 D4:1 E4:.5 F#4:.5 A4:.3 r:1.2
| B4:.5 A4:.3 r:.7 D5:1 C#5:.5 E5:.5 D5:.3 r:1.2 | C#5:.5 A4:.3 r:.7 F#4:1 G4:.5 E4:.3 r:1.7'''
REED_OPEN = '''r:5 | r:3.5 E4:.5 F#4:.3 r:.7 | r:5 | r:3.5 D4:.5 E4:.3 r:.7
| B3:2 D4:2.8 r:.2 | C#4:2 B3:1 A3:1.7 r:.3 | E4:2 D4:2.8 r:.2 | F#4:.5 E4:.5 A3:1.6 r:2.4'''
REED_CALL = 'r:3.5 D4:.5 E4:.5 F#4:.5'
REED_UNDER = 'G4:1.5 E4:1 F#4:2 r:.5 | A4:1.5 F#4:1 D4:2 r:.5 | D4:1.5 B3:1 F#4:2 r:.5'
REED_WINK = 'C#5:.5 A4:.3 r:.7 F#4:1 G4:.5 E4:.3 r:.7 E3:.35 r:.65'
PIPE = '''D6:2 F#6:2 E6:1 | C#6:2 A5:1.6 r:1.4 | C#6:2 E6:2 D6:1 | B5:2 F#5:1.6 r:1.4
| D6:1 F#6:1 A6:2 G6:1 | F#6:1.5 E6:.5 C#6:1 E6:1.6 r:.4 | D6:2 G6:2 F#6:1 | E6:1 A5:2.8 r:1.2'''
PIPE_LAST = '''G5:.5 F#5:.3 r:.7 B5:1 A5:.5 C#6:.5 B5:.3 r:1.2 | E5:.5 F#5:.3 r:.7 D5:1 E5:.5 F#5:.5 A5:.3 r:1.2
| B5:.5 A5:.3 r:.7 D6:1 C#6:.5 E6:.5 D6:.3 r:1.2 | C#6:.5 A5:.3 r:.7 F#5:1 G5:.5 E5:.3 r:1.7'''

BOX = [
    (1, 4, 'C#6', .40), (1, 4.5, 'B5', .32), (3, 1.5, 'B5', .34), (3, 2.5, 'A5', .28), (3, 4, 'E6', .42), (3, 4.5, 'D6', .34),
    (4, 3, 'F#5', .32), (4, 3.5, 'A5', .37), (4, 4, 'B5', .42), (4, 4.5, 'D6', .50),
    (5, 4, 'C#6', .50), (5, 4.5, 'B5', .40), (8, 3.5, 'A6', .42), (8, 4.5, 'B6', .46), (9, 1, 'F#6', .26), (10, 4, 'F#6', .44), (10, 4.5, 'A6', .50),
    (12, 3.5, 'E6', .38), (12, 4, 'F#6', .44), (12, 4.5, 'G6', .52),
    (22, 1.5, 'F#6', .26), (22, 2, 'E6', .22), (24, 1.5, 'B6', .28), (24, 2, 'A6', .24), (24, 4, 'E6', .20), (26, 3, 'E6', .24), (26, 3.5, 'D6', .20), (28, 1, 'C#7', .28), (28, 1.5, 'B6', .24),
    (29, 0, 'G6', .44), (29, 1.5, 'B6', .44), (29, 3, 'C#7', .40), (29, 4, 'C#6', .50), (29, 4.5, 'B5', .42), (30, 0, 'E6', .42), (30, 1.5, 'D6', .42), (30, 3.5, 'F#6', .36), (30, 4, 'A6', .42), (30, 4.5, 'D7', .46),
    (31, 0, 'G6', .44), (31, 1.5, 'B6', .44), (31, 3, 'C#7', .38), (31, 4, 'E7', .40), (32, 0, 'G6', .42), (32, 2, 'E6', .38), (32, 3.5, 'A6', .42), (32, 4.5, 'B6', .46),
    (33, 4, 'C#7', .42), (33, 4.5, 'B6', .36), (34, 1, 'C#6', .30), (34, 4, 'F#6', .42), (34, 4.5, 'A6', .46), (35, 1, 'D6', .30), (35, 4, 'E6', .42), (35, 4.5, 'D6', .36), (36, 1, 'E6', .28), (36, 4.5, 'E7', .52)
]
GLASS = [
    (2, 3, 'C#5', 1, .50), (2, 4, 'B4', 2.2, .46), (4, .5, 'D5', 1, .46), (4, 1.5, 'C#5', 1.4, .42),
    (6, 3, 'A5', 1, .50), (6, 4, 'F#5', 1.2, .44), (9, 4, 'C#6', .5, .46), (9, 4.5, 'B5', 1.4, .44), (11, 4, 'E6', .5, .46), (11, 4.5, 'D6', .8, .44), (12, 3, 'B5', 2.2, .42), (12, 3, 'E5', 2.2, .36),
    (17, 0, 'B5', 2.4, .24), (17, 2.5, 'A5', 2.4, .22), (18, 0, 'G5', 2.4, .24), (18, 2.5, 'A5', 2.4, .22), (19, 0, 'G5', 2.4, .24), (19, 2.5, 'B5', 2.4, .24), (20, 0, 'A5', 4.8, .24), (20, 0, 'F#5', 4.8, .24),
    (29, .5, 'F#5', .9, .42), (29, 2.5, 'A5', .5, .38), (29, 3.5, 'B5', 1.4, .42), (30, .5, 'F#5', .9, .40), (30, 2.5, 'E5', 1, .40), (31, .5, 'F#5', .9, .42), (31, 2.5, 'A5', .5, .38), (31, 3.5, 'D6', .5, .40), (31, 4.5, 'F#6', .5, .40), (32, 1.5, 'F#6', .5, .38), (32, 2.5, 'C#6', 1.4, .38),
    (33, 4, 'E5', 1, .34), (34, 4, 'D5', 1, .34), (35, 4, 'F#5', 1, .36), (36, 3, 'B4', 2.4, .44), (36, 3, 'F#5', 2.4, .40)
]
STARS = {21: ('D4', 'A4', 'E5', 'B5', 'F#6'), 23: ('G3', 'D4', 'A4', 'E5', 'B5'), 25: ('C4', 'G4', 'D5', 'A5', 'E6'), 27: ('A3', 'E4', 'B4', 'F#5', 'C#6')}
CHOIR = [
    (3, 10, 'E3 B3 E4', .30), (5, 40, 'E3 B3', .22), (13, 5, 'G3 D4 A4', .52), (14, 5, 'A3 E4 B4', .52), (15, 5, 'A3 E4 A4', .50), (16, 5, 'B3 F#4 B4', .54), (17, 5, 'G3 D4 A4', .60), (18, 5, 'A3 E4 B4', .62), (19, 5, 'C4 G4 D5', .66), (20, 5, 'D4 A4 E5', .60),
    (21, 10, 'D3 A3 B4', .44), (23, 20, 'G3 D4 A4', .42), (27, 10, 'A3 E4 B4', .46),
    (29, 20, 'E3 B3', .26), (33, 5, 'E3 B3 E4', .40), (34, 5, 'F#3 B3 F#4', .40), (35, 5, 'G3 D4 A4', .44), (36, 4, 'A3 E4 B4', .38)
]
OWLS = [(22, 2.4, 'F#4', .5, .7, .38), (22, 3.35, 'E4', .28, .6, .38), (22, 3.75, 'E4', .28, .7, .38), (22, 4.2, 'F#4', 1.7, 1.0, .38), (26, 2.4, 'E4', .5, .5, -.55), (26, 3.35, 'D4', .28, .42, -.55), (26, 3.75, 'D4', .28, .5, -.55), (26, 4.2, 'E4', 1.6, .7, -.55)]
SHINE = [(5, 'E7', .3), (13, 'D7', .42), (13, 'A6', .3), (17, 'B6', .4), (17, 'F#7', .26), (21, 'A6', .3), (21, 'E7', .34), (25, 'G6', .26), (25, 'D7', .3), (29, 'E7', .42), (29, 'B6', .3), (33, 'B6', .38), (33, 'F#7', .28)]


def swung(beat):
    return beat + (0.045 if abs(beat % 1 - 0.5) < 0.01 else 0)


def thin(s, floor):
    return curve([(0, 1), (s.at(LAKE) - 0.6, 1), (s.at(LAKE) + 0.8, floor), (s.at(BACK) - 0.5, floor), (s.at(BACK) + 0.4, 1), (SECONDS, 1)], s.count, 0.3)


def rubbed(pitch, length, velocity, rng):
    count = frames(length + 1.0)
    t = clock(count)
    level = (1 - np.exp(-(t / 0.10) ** 1.5 * 2)) * (0.82 + 0.18 * np.exp(-t / 0.5)) * np.exp(-(np.maximum(0, t - length) / 0.36) ** 1.2 * 2)
    level = fade(level, 0, 0.05)
    turn, slow = rng.uniform(0, 1), rng.uniform(1.0, 1.5)
    return np.stack([bowl(rng, np.full(count, float(hz(pitch)) * (1 + side * 7e-4)), level, turn + 0.21 * side, slow + 0.15 * side, 0.008) for side in (-1, 1)]) * velocity


def drip(rng, pitch, velocity):
    count = frames(0.30)
    t = clock(count)
    f = float(hz(pitch)) * (1 - 0.16 * np.exp(-t / 0.011))
    phase = TAU * np.cumsum(f) / 48000
    return fade((np.sin(phase) + 0.12 * np.sin(phase * 2.62)) * np.exp(-t / 0.055), 0.0012, 0.05) * velocity


def puff(rng, velocity):
    count = frames(0.24)
    t = clock(count)
    shape = np.clip(t / 0.010, 0, 1) * np.exp(-t / (0.045 + 0.035 * velocity))
    return fade(band(rng.standard_normal(count), 260, 1500, 1) * shape, 0.002, 0.02) * velocity


def line(s, part, text, bar, base, shape=(70, 0.10), lazy=0.004):
    notes = tune(text, (bar - 1) * 5)
    starts = [s.human(s.beat * swung(beat), 0.004, lazy) for beat, _, _ in notes]
    out = []
    for index, (beat, length, name) in enumerate(notes):
        slurs = index + 1 < len(notes) and abs(notes[index + 1][0] - beat - length) < 0.01
        size = starts[index + 1] - starts[index] if slurs else length * s.beat
        accent = 0.05 if beat % 5 in (0, 1.5) else 0.0
        v = s.touch(base + shape[1] * (note(name) - shape[0]) / 12 + accent + (0.03 if length >= 1.5 else 0), 0.025)
        out.append((starts[index], size, note(name), v))
        s.log(part, starts[index], size, name, v, s.beat * swung(beat))
    return out


def build():
    s = Score('mistico', SECONDS, 505, bpm=BARS * 5 * 60 / SECONDS, beats=5)
    rng, step = s.rng, s.beat
    s.bars = [s.at(bar) for bar in range(1, BARS + 1)]
    changes = harmony(CHORDS, 0)
    s.chords = [(beat * step, name) for beat, _, name in changes]
    when = lambda bar, beat: s.at(bar, swung(beat))
    grooves = [bar for bar in range(1, BARS + 1) if not LAKE <= bar < BACK]

    reed = [note_ for text, bar, base in ((REED_ASK, HOME, .60), (REED_TELL, HOME + 4, .60), (REED_OPEN, OPEN, .42), (REED_CALL, 28, .48), (REED_ASK, BACK, .62), (REED_UNDER, BACK + 4, .40), (REED_WINK, BARS, .60)) for note_ in line(s, 'clarinet', text, bar, base)]
    voice = phrases(clarinet, reed, s.count, rng, gap=0.9)
    voice = circular(lambda x: tone(low(x, 7200, 1), ('peak', 420, 1.5, 0.8), ('peak', 1500, 2.0, 0.8)), voice[None])[0]
    s.mix('clarinet', np.stack([voice * 1.06, voice * 0.94]), -21.5, -10)
    del voice

    pipe = [note_ for text, bar, base in ((PIPE, OPEN, .58), (PIPE_LAST, BACK + 4, .64)) for note_ in line(s, 'whistle', text, bar, base, (86, 0.08), 0.010)]
    voice = phrases(whistle, pipe, s.count, rng, gap=0.9)
    s.mix('whistle', circular(lambda x: low(x, 7000, 1), voice[None])[0], -23.5, -6)
    del voice

    box = s.blank()
    for bar, beat, pitch, velocity in BOX:
        start = s.human(when(bar, beat), 0.005, 0.002)
        v = s.touch(velocity, 0.02)
        lay(box, low(struck('box', pitch, v, rng), 8200, 1), start, 1, 0.42)
        s.log('box', start, 0.5, pitch, v, when(bar, beat))
    spread = [(bar, name) for bar, name in zip(range(OPEN, LAKE), [c[2] for c in changes if (OPEN - 1) * 5 <= c[0] < (LAKE - 1) * 5])]
    for bar, name in spread:
        tones = [p for p in range(note('D6'), note('A7')) if p % 12 in chord(name)['tones']]
        for index, spot in enumerate((0.5, 1.5, 2.5, 3.5, 4.5)):
            if rng.random() < 0.12:
                continue
            pitch = tones[(0, 3, 1, 4, 2)[index] % len(tones)] if bar % 2 else tones[(4, 1, 3, 0, 2)[index] % len(tones)]
            start = s.human(when(bar, spot), 0.006, 0.003)
            v = s.touch(0.20 if bar < 17 else 0.26, 0.03)
            lay(box, low(struck('box', pitch, v, rng), 6500, 1), start, 0.55, 0.42 if index % 2 else 0.1)
            s.log('box', start, 0.4, pitch, v, when(bar, spot))
    s.mix('box', box + convolve(box, echoes(1.5 * step, 0.35, 3, dark=4200)) * 0.22, -25.0, -7)
    del box

    glass = s.blank()
    for bar, beat, pitch, length, velocity in GLASS:
        start = s.human(when(bar, beat), 0.006, -0.035)
        v = s.touch(velocity, 0.02)
        lay(glass, rubbed(pitch, length * step, v, rng) * np.array([[1.25], [0.75]]), start)
        s.log('glass', start, length * step, pitch, v, when(bar, beat) - 0.035)
    for bar, pitches in STARS.items():
        for index, pitch in enumerate(pitches):
            start = s.human(when(bar, index), 0.008, -0.03)
            v = s.touch(0.52 - 0.05 * index, 0.02)
            side = np.array([[1.0 + 0.12 * (2 - index)], [1.0 - 0.12 * (2 - index)]])
            lay(glass, rubbed(pitch, (9.2 - index) * step, v, rng) * side, start)
            s.log('glass', start, (9.2 - index) * step, pitch, v, when(bar, index) - 0.03)
    s.mix('glass', glass * thin(s, 0.40), -25.0, -5)
    del glass

    choir = s.blank()
    for bar, length, names, velocity in CHOIR:
        for seat, pitch in enumerate(names.split()):
            clip = section(pitch, length * step + 0.2, velocity, rng, 5, 700, 1600, 0.75, 0.95, 20, 0.55, 8, (-0.35, 0.3, 0.0, -0.15)[seat], 0.8)
            lay(choir, clip, s.at(bar) - 0.18, 0.9 if seat else 1.0)
            s.log('choir', s.at(bar), length * step, pitch, velocity)
    choir = circular(lambda x: high(vowel(x, 'oo') + 0.42 * vowel(x, 'oh'), 120, 1), choir) * thin(s, 0.50)
    s.mix('choir', choir, -29.0, -4)
    del choir

    bass = s.blank(1)
    for bar, notes in BASS.items():
        for beat, length, pitch, velocity in notes:
            start = s.human(when(bar, beat), 0.004, 0.004)
            v = s.touch(velocity, 0.03)
            lay(bass, pluck('upright', pitch, v, length * step, rng), start)
            s.log('bass', start, length * step, pitch, v, when(bar, beat))
    s.mix('bass', circular(lambda x: tone(x, ('low', 75, 1.5), ('peak', 98, -4.0, 3.0), ('peak', 700, 3.0, 0.7)), convolve(bass, upright_body(np.random.default_rng(13)))), -25.0, -20)
    del bass

    names = [name for _, _, name in changes]
    grips = lead(names, [('D3', 'B3'), ('G3', 'E4')], gap=(3, 9), rootless=True)
    chug, steam, taps, rails = s.blank(1), s.blank(1), s.blank(), s.blank()
    accents = (.62, .26, .42, .30, .60, .26, .40, .30, .44, .34)
    for (beat, length, name), grip in zip(changes, grips):
        if not (beat < (LAKE - 1) * 5 or beat >= (BACK - 1) * 5):
            continue
        root = next(p for p in range(note('E2'), note('E3')) if p % 12 == chord(name)['bass'])
        for index in range(int(length * 2)):
            spot = beat + index / 2
            here = int(round((spot % 5) * 2))
            quiet = 0.62 if spot < 5 else 0.85 if OPEN <= spot // 5 + 1 < LAKE else 1.0
            v = s.touch(accents[here] * quiet, 0.03)
            start = s.human(step * swung(spot), 0.003, 0.002)
            pitches = (root, *grip) if here in (0, 4) else grip if here % 2 == 0 else grip[1:]
            for late, pitch in enumerate(pitches):
                lay(chug, pluck('nylon', pitch, v, 0.11 if here in (3, 7) else 0.045, rng, 0.13), start + 0.004 * late)
            s.log('chug', start, 0.08, pitches[-1], v, step * swung(spot))
            if here % 2 == 0:
                lay(steam, puff(rng, s.touch((.9, 0, .45, 0, .8, 0, .42, 0, .5)[here] * quiet, 0.05)), start - 0.006)
    s.mix('chug', convolve(circular(lambda x: tone(low(high(x, 85, 1), 2600, 1), ('peak', 480, 2.0, 0.8)), chug[None])[0], nylon_body(np.random.default_rng(11))), -28.0, -14)
    s.mix('steam', steam, -37.0, -12)
    del chug, steam

    for bar in grooves:
        full = bar >= 3
        for beat, velocity in (((1, .44), (3, .48), (4, .32)) if full else ((3, .30),)):
            start = s.human(when(bar, beat), 0.004, 0.007)
            v = s.touch(velocity, 0.04)
            lay(taps, brush(rng, v, 0.16, 0.30), start, 0.9, -0.15)
            s.log('brush', start, .1, 38, v, when(bar, beat))
        if full and rng.random() < 0.7:
            start = s.human(when(bar, 4.5), 0.004, 0.004)
            lay(taps, brush(rng, s.touch(.17, .03), 0.09, 0.1), start, 0.9, 0.2)
            s.log('brush', start, .1, 38, .17, when(bar, 4.5))
        for beat in (0, 2):
            for late, velocity in ((0, .5), (0.105, .34)):
                lay(rails, tick(rng, 640 if beat else 720, 0.016, 0.8, 0.22), s.at(bar, beat) + late + 0.055, velocity, -0.5)
        if 17 <= bar < LAKE or BACK <= bar < BARS:
            for index in range(10):
                start = s.human(when(bar, index / 2), 0.003, 0.003)
                lay(rails, shaker(rng, s.touch(.42 if index % 2 else .24, .04), 0.07, index % 2 == 0), start, 0.5, 0.45)
    for index in range(10):
        start = s.at(28) + index * step / 2
        lay(taps, brush(rng, 0.10 + 0.035 * index, 0.12, 0.12), s.human(start, 0.004), 0.9, 0.1)
    s.mix('taps', taps, -33.0, -10)
    s.mix('rails', low(rails, 7000, 1), -41.0, -12)
    del taps, rails

    t = clock(s.count)
    beats = t / step
    stir = 0.45 + 0.55 * np.abs(np.sin(np.pi * beats / 2 + 0.6)) ** 1.5
    away = curve([(0, .8), (s.at(3), 1), (s.at(20), 1), (s.at(21), 0), (s.at(27.4), 0), (s.at(29), 1), (s.at(36), 1), (SECONDS, .8)], s.count, 0.5)
    whisk = noise(s.count, rng, -3, 1300, 6200, 2)
    whisk[0] *= stir * away
    whisk[1] *= np.roll(stir, frames(step / 2)) * away
    s.mix('whisk', whisk, -43.0, -14)
    del whisk, stir, away, beats, t

    steps, rain, owls = s.blank(1), s.blank(), s.blank()
    roots = {21: 'D2', 23: 'G1', 25: 'C2', 27: 'A1'}
    for bar in range(LAKE, BACK):
        root = roots[bar if bar % 2 else bar - 1]
        for beat, velocity in ((0, .72), (2, .50)):
            if bar == 28 and beat:
                continue
            start = s.human(s.at(bar, beat), 0.006)
            lay(steps, deep(root, 0.22, velocity, rng, 0.03, 0.30, 0.55), start)
            s.log('steps', start, .3, root, velocity, s.at(bar, beat))
            lay(rain, struck('glass', note(STARS[bar if bar % 2 else bar - 1][2]) + 12, velocity * 0.5, rng), start + 0.05, 0.5, 0.3 if beat else -0.3)
        tones = [note(p) + 12 * lift for p in STARS[bar if bar % 2 else bar - 1][1:] for lift in (1, 2) if note('B5') <= note(p) + 12 * lift <= note('E7')]
        for index in range(10):
            if rng.random() < (0.52 if index % 2 else 0.26):
                v = float(rng.uniform(.25, .9))
                start = s.human(s.at(bar, swung(index / 2)), 0.008)
                lay(rain, drip(rng, int(rng.choice(tones)), v), start, 1, float(rng.uniform(-0.8, 0.8)))
                s.log('drips', start, .1, 84, v, s.at(bar, swung(index / 2)))
    s.mix('steps', low(soften(steps, 0.8), 420, 1), -31.0, -9)
    s.mix('rain', rain + convolve(rain, echoes(0.75 * step, 0.5, 4, dark=4600)) * 0.35, -32.0, -5)
    for bar, beat, pitch, length, velocity, where in OWLS:
        size = length * step
        f = float(hz(pitch))
        start = s.human(s.at(bar, beat), 0.006)
        lay(owls, hoo(rng, [(0, f * 0.90), (min(0.07, size * 0.3), f * 1.01), (size * 0.6, f), (size, f * 0.93)], size, 0.006, 0.08), start, velocity, where)
        s.log('owl', start, size, pitch, velocity, s.at(bar, beat))
    s.mix('owl', owls, -26.5, -5)
    del steps, rain, owls

    shine, air = s.blank(), s.blank()
    for bar, pitch, velocity in SHINE:
        lay(shine, struck('steelbar', pitch, velocity, rng), s.human(s.at(bar), 0.008), 1, float(rng.uniform(-0.6, 0.6)))
    for bar, long in ((OPEN, 2.6), (LAKE, 3.4), (BACK, 3.0)):
        lay(air, swell(rng, long, 500, 5200, 0.9), s.at(bar) - long * 0.9)
    s.mix('shine', shine, -36.0, -4)
    s.mix('air', air, -39.0, -6)
    del shine, air

    ir = room(np.random.default_rng(5), ring=2.7, bass=1.0, air=0.42, predelay=0.024, early=0.28, dark=5600)
    return s, s.finish(ir, tilt=lambda x: tone(x, ('peak', 230, -1.5, 0.9), ('peak', 3000, 1.0, 0.6)))
