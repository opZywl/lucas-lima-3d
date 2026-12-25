import numpy as np

from audio_dsp import circular, convolve, curve, fade, frames, band, high, lay, low, note, room, tone
from audio_score import Score, harmony, held, lead, tune
from audio_voices import cello, cello_body, flute, phrases, pluck, section, steel_body, violin_body

BARS = 32
SECONDS = 83.48
SHAPES = {
    'Dadd9': 'D2 A2 D3 A3 D4 E4', 'D': 'D2 A2 D3 A3 D4 F#4', 'A/C#': '- C#3 E3 A3 C#4 E4', 'Bm7': '- B2 F#3 A3 D4 F#4', 'Gadd9': 'G2 B2 D3 A3 D4 G4', 'D/F#': 'F#2 A2 D3 A3 D4 F#4',
    'Em7': 'E2 B2 D3 G3 D4 E4', 'G6': 'G2 B2 D3 G3 D4 E4', 'Asus4': '- A2 E3 A3 D4 E4', 'A': '- A2 E3 A3 C#4 E4', 'A7sus4': '- A2 E3 G3 D4 E4', 'F#m7': 'F#2 C#3 E3 A3 C#4 E4', 'Gmaj7': 'G2 B2 D3 G3 D4 F#4', 'Em9': 'E2 B2 D3 G3 D4 F#4'
}
CHORDS = '''Dadd9:4 | A/C#:4 | Bm7:4 | Gadd9:4 | D/F#:4 | Em7:4 | G6:4 | Asus4:2 A:2
| Dadd9:4 | A/C#:4 | Bm7:4 | Gadd9:4 | D/F#:4 | Em7:4 | A7sus4:4 | Dadd9:4
| Bm7:4 | F#m7:4 | Gmaj7:4 | D/F#:4 | Em7:4 | Bm7:4 | G6:4 | Asus4:2 A:2
| D:4 | A/C#:4 | Bm7:4 | Gadd9:4 | D/F#:4 | Em9:4 | Gmaj7:4 | A7sus4:4'''
FLUTE = '''F#5:1.5 E5:.5 D5:1 A4:1 | C#5:2 B4:.5 C#5:.5 E5:1 | D5:1.5 C#5:.5 B4:1 A4:1 | B4:2.5 A4:.5 D5:1
| F#5:1.5 G5:.5 A5:1.5 F#5:.5 | G5:1.5 F#5:.5 E5:1 B4:1 | D5:1 E5:1.5 G5:.5 E5:1 | D5:3.4 r:.6'''
FLUTE_ANSWER = '''r:4 | A5:3.4 r:.6 | B5:1.5 A5:.5 G5:1 D5:1 | E5:2 C#5:1.5 r:.5'''
FLUTE_LAST = '''F#5:1.5 E5:.5 D5:.5 E5:.5 A5:1 | E5:2 C#5:.5 D5:.5 E5:1 | F#5:1.5 E5:.5 D5:1 B4:1 | D5:2 B4:.5 D5:.5 G5:1
| A5:2 B5:.5 A5:.5 F#5:1 | G5:1.5 F#5:.5 E5:1 D5:1 | B4:1 D5:1 F#5:1.5 E5:.5 | E5:3 r:1'''
CELLO = '''F#3:1 B3:2 C#4:1 | E4:1.5 C#4:.5 A3:2 | B3:1 D4:2 E4:1 | F#4:1.5 E4:.5 D4:1 A3:1 | G3:1 B3:2 D4:1 | D4:1.5 C#4:.5 B3:2 | B3:1 D4:1 G4:1.5 F#4:.5 | E4:2 C#4:2'''
CELLO_LAST = '''D3:1 F#3:3 | E3:4 | D3:2 F#3:2 | G3:3 F#3:1 | A3:4 | G3:3 F#3:1 | D3:2 G3:2 | E3:3 r:1'''
PICKS = {
    'open': [(0, 'b', .62), (0, 0, .34), (0.5, 2, .40), (1, 3, .46), (1.5, 1, .48), (2, 'c', .52), (2.5, 2, .40), (3, 3, .44), (3.5, 0, .52)],
    'walk': [(0, 'b', .62), (0.5, 2, .42), (1, 3, .46), (1.5, 0, .52), (2, 'c', .52), (2.5, 1, .46), (3, 3, .42), (3.5, 2, .42)],
    'roll': [(0, 'b', .64), (0, 1, .36), (0.5, 3, .40), (0.75, 2, .36), (1, 1, .46), (1.5, 0, .50), (2, 'c', .52), (2.5, 2, .42), (3, 1, .46), (3.5, 2, .38)],
    'half': [(0, 'b', .62), (0, 0, .36), (0.5, 2, .40), (1, 1, .46), (1.5, 0, .44), (2, 'b', .56), (2, 1, .40), (2.5, 2, .40), (3, 1, .44), (3.5, 0, .46)],
    'rest': [(0, 'b', .60), (0.5, 3, .38), (1, 2, .42), (1.5, 1, .46), (2, 0, .52), (3, 2, .34)]
}
PLAN = ['open', 'walk', 'open', 'roll', 'open', 'walk', 'roll', 'half', 'open', 'walk', 'open', 'roll', 'walk', 'open', 'walk', 'rest',
        'walk', 'open', 'roll', 'walk', 'open', 'walk', 'roll', 'half', 'open', 'roll', 'open', 'walk', 'roll', 'open', 'walk', 'rest']


def build():
    s = Score('serra', SECONDS, 92, bpm=BARS * 4 * 60 / SECONDS)
    rng, step = s.rng, s.beat
    changes = harmony(CHORDS, 0)
    s.bars = [bar * 4 * step for bar in range(BARS)]
    s.chords = [(beat * step, name) for beat, _, name in changes]
    under = lambda beat: next(c for c in changes if c[0] <= beat % (BARS * 4) < c[0] + c[1])

    plucks = []
    for bar, plan in enumerate(PLAN):
        for spot, string, velocity in PICKS[plan]:
            beat = bar * 4 + spot
            shape = [note(p) if p != '-' else None for p in SHAPES[under(beat)[2]].split()]
            if string == 'b':
                slot = 0 if shape[0] is not None else 1
            elif string == 'c':
                slot = 1 if shape[0] is not None else 2
            else:
                slot = 5 - string
            if string == 3 and slot == 2 and plan in ('open', 'walk') and spot == 3 and bar % 4 == 3:
                slot = 1 if shape[0] is not None else 2
            swing = 0.02 if spot % 1 == 0.5 else 0
            bloom = 0.05 if 16 <= bar < 30 else -0.03 if bar in (30, 31) else 0
            exact = beat * step
            plucks.append([s.human(exact + swing * step, 0.006, 0.0 if slot < 2 else 0.003), slot, shape[slot], s.touch(velocity + bloom, .035), exact])
    plucks.sort(key=lambda item: item[0])
    guitar = s.blank()
    names = {note(p): p for shape in SHAPES.values() for p in shape.split() if p != '-'}
    for index, (start, slot, pitch, velocity, exact) in enumerate(plucks):
        later = [p[0] for p in plucks[index + 1:] if p[1] == slot]
        until = later[0] if later else SECONDS + next(p[0] for p in plucks if p[1] == slot)
        for beat, length, name in [*changes, *[(b + BARS * 4, l, n) for b, l, n in changes[:3]]]:
            if beat * step > start + 0.05 and beat * step < until and SHAPES[name].split()[slot] != str(names[pitch]):
                until = beat * step + float(rng.uniform(-0.01, 0.03))
                break
        hold = min(until - start - 0.012, 5.2)
        clip = pluck('steel', pitch, velocity * (0.92 if slot < 2 else 1.0), max(0.12, hold), rng)
        lay(guitar, clip, start, 1.0 if slot < 2 else 1.08, (slot - 2.5) * 0.07)
        s.log('guitar', start, hold, pitch, velocity, exact)
    slides = s.blank(1)
    for bar in (4, 7, 12, 17, 20, 23, 28):
        size = frames(0.11)
        clip = band(rng.standard_normal(size), 1700, 3600, 2) * np.hanning(size) * float(rng.uniform(.5, 1))
        lay(slides, fade(clip, .01, .03), bar * 4 * step - 0.13)
    wood = steel_body(np.random.default_rng(12))
    guitar[0] = convolve(guitar[0], wood[0])
    guitar[1] = convolve(guitar[1], wood[1])
    s.mix('guitar', circular(lambda x: tone(high(x, 60, 2), ('low', 120, -1.5), ('peak', 320, -2.0, 0.9), ('peak', 3800, 1.0, 0.8), ('high', 6500, 2.5)), guitar), -19.5, -12)
    s.mix('slides', slides, -52.0, -8)
    del guitar, slides

    def sing(part, voice, text, origin, base):
        notes = []
        for beat, length, name in tune(text, origin):
            start = s.human(beat * step, 0.008, 0.012)
            v = s.touch(base + 0.10 * np.sin(np.pi * ((beat - origin) % 8) / 8) + 0.05 * (length >= 1.5), .02)
            notes.append((start, length * step * (0.985 if length < 3 else 0.94), name, v))
            s.log(part, start, length * step, name, v, beat * step)
        return notes

    wind = sing('flute', flute, FLUTE, 32, .56) + sing('flute', flute, FLUTE_ANSWER, 80, .46) + sing('flute', flute, FLUTE_LAST, 96, .66)
    voice = phrases(flute, wind, s.count, rng, gap=0.25)
    s.mix('flute', np.stack([voice * 0.94, np.roll(voice, 17) * 1.06]), -21.5, -7)
    bow = sing('cello', cello, CELLO, 64, .64) + sing('cello', cello, CELLO_LAST, 96, .50)
    voice = phrases(cello, bow, s.count, rng, gap=0.25, tail=1.0)
    s.mix('cello', circular(lambda x: tone(x, ('low', 150, -1.5), ('high', 5000, -3.0)), convolve(voice, cello_body(np.random.default_rng(4)))), -23.0, -7)
    del voice

    voicings = lead([name for _, _, name in changes], [('A2', 'A3'), ('D3', 'D4'), ('A3', 'F#4'), ('D4', 'B4')], gap=(3, 9))
    pad = s.blank()
    level = {0: 0.0, 1: .40, 2: .52, 3: .62}
    for voice, beat, length, pitch in held(voicings, changes, (32, 64, 96), 9):
        size = length * step
        strength = level[int(beat // 32)]
        if beat < 32:
            strength = 0.20 if beat >= 16 else 0
        if not strength:
            continue
        clip = section(pitch, size + 0.15, strength, rng, 5, 430, 1250, 0.7, 1.0, 9, 0.35, 6, (0.5, 0.2, -0.2, -0.5)[voice], 1.05)
        lay(pad, clip, beat * step - 0.14)
        s.log('pad', beat * step, size, pitch, strength)
    pad = circular(lambda x: high(low(x, 4200, 1), 110, 1), convolve(pad, violin_body(np.random.default_rng(6))))
    pad *= curve([(0, .5), (32 * step, .8), (64 * step, 1.0), (96 * step, 1.15), (112 * step, 1.3), (122 * step, .8), (SECONDS, .3)], s.count, 0.8)
    s.mix('pad', pad, -29.5, -5)
    del pad
    ir = room(np.random.default_rng(4), ring=2.3, bass=0.95, air=0.42, predelay=0.02, early=0.32, dark=6800)
    return s, s.finish(ir, tilt=lambda x: tone(x, ('peak', 260, -1.5, 0.8), ('high', 6000, 2.0)))
