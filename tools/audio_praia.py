import numpy as np

from audio_dsp import circular, convolve, curve, frames, high, lay, low, note, room, tone
from audio_score import Score, chord, harmony, held, lead, tune
from audio_voices import kick, motor, nylon_body, phrases, pluck, rim, section, shaker, struck, upright_body, violin_body, whistle

BARS = 48
SECONDS = 90.0
GRIPS = {
    'Dmaj9': 'D3 F#3 C#4 E4', 'D69': 'D3 F#3 B3 E4', 'G#m7b5': 'G#2 F#3 B3 D4', 'C#7b9': 'C#3 F3 B3 D4', 'F#m9': 'F#2 E3 A3 C#4 G#4', 'F#m7': 'F#2 E3 A3 C#4', 'B7b9': 'B2 D#3 A3 C4',
    'Em9': 'E2 D3 G3 B3 F#4', 'A13': 'A2 G3 C#4 F#4', 'A13b9': 'A2 G3 Bb3 C#4 F#4', 'Am9': 'A2 G3 C4 E4 B4', 'D13b9': 'D3 F#3 C4 Eb4 B4', 'Gmaj9': 'G2 F#3 B3 D4 A4', 'C9#11': 'C3 E3 Bb3 D4 F#4',
    'Gm9': 'G2 F3 Bb3 D4 A4', 'C13': 'C3 E3 Bb3 D4 A4', 'Fmaj9': 'F2 E3 A3 C4 G4', 'Bbmaj7': 'Bb2 F3 A3 D4', 'Em7b5': 'E2 Bb3 D4 G4', 'A7b9': 'A2 G3 Bb3 C#4 E4', 'A9sus4': 'A2 G3 B3 D4 F#4', 'Bm9': 'B2 D3 A3 C#4 F#4', 'E13': 'E2 D3 G#3 C#4 F#4'
}
CHORDS = '''Dmaj9:8 | D69:8 | G#m7b5:8 | C#7b9:8 | F#m9:8 | B7b9:8 | Em9:8 | A13:8
| Dmaj9:8 | D69:8 | Am9:8 | D13b9:8 | Gmaj9:8 | C9#11:8 | F#m7:4 B7b9:4 | Em9:4 A13b9:4
| Gm9:8 | C13:8 | Fmaj9:8 | Bbmaj7:8 | Em7b5:8 | A7b9:8 | Dmaj9:8 | A9sus4:4 A7b9:4
| Dmaj9:8 | D69:8 | G#m7b5:8 | C#7b9:8 | F#m9:8 | B7b9:8 | Em9:4 A13:4 | D69:8
| Bm9:8 | E13:8 | Em9:8 | A13:8 | F#m7:8 | B7b9:8 | Em9:8 | A13b9:8
| Dmaj9:8 | D69:8 | Am9:8 | D13b9:8 | Gmaj9:8 | C9#11:8 | F#m7:4 B7b9:4 | Em9:4 A13b9:4'''
THEME_ONE = '''r:2 F#5:1 E5:1 C#5:3 E5:1 | r:3 C#5:1 B4:4 | r:1 B4:1 D5:1 F#5:3 E5:1 D5:1 | r:3 C#5:1 B4:2 G#4:1 A4:1
| r:2 C#5:1 E5:1 G#5:3 F#5:1 | r:3 D#5:1 C5:2 A4:1 B4:1 | r:2 D5:1 F#5:1 A5:3 G5:1 | r:3 F#5:1 E5:2 C#5:2'''
THEME_TWO = '''r:2 F#5:1 E5:1 C#5:3 E5:1 | r:3 C#5:1 B4:1 A4:3 | r:1 B4:1 C5:1 E5:3 G5:1 F#5:1 | r:3 Eb5:1 C5:2 B4:1 D5:1
| r:2 F#5:1 A5:1 B5:3 A5:1 | r:3 F#5:1 E5:2 D5:1 C#5:1 | r:2 E5:1 C#5:1 D#5:2 C5:1 B4:1 | r:3 G5:1 F#5:1 E5:1 C#5:2'''
BRIDGE = '''r:1 D5:1 F5:1 A5:4 G5:1 | E5:3 G5:1 D5:4 | r:1 C5:1 E5:1 G5:4 F5:1 | D5:3 F5:1 C5:4
| r:1 Bb4:1 D5:1 G5:4 E5:1 | C#5:3 E5:1 Bb4:4 | r:1 A4:1 C#5:1 E5:5 | r:2 F#5:1 G5:1 F#5:1 E5:3'''
THEME_LAST = '''r:2 F#5:1 E5:1 C#5:3 E5:1 | r:3 C#5:1 B4:4 | r:1 B4:1 D5:1 F#5:3 E5:1 D5:1 | r:3 C#5:1 B4:2 G#4:1 A4:1
| r:2 C#5:1 E5:1 G#5:3 F#5:1 | r:3 D#5:1 C5:2 A4:1 B4:1 | r:2 D5:1 F#5:1 A5:2 G5:1 F#5:1 | r:3 E5:1 D5:4'''
SOLO = '''D5:1 F#5:1 A5:1 C#6:2 B5:1 A5:2 | G#5:3 r:1 B5:1 G#5:1 F#5:2 | G5:1 B5:1 D6:3 B5:1 G5:2 | F#5:3 r:1 E5:1 G5:1 C#5:2
| E5:1 A5:1 C#6:1 E6:2 C#6:1 A5:2 | A5:1 F#5:1 D#5:2 C5:1 D#5:1 F#5:2 | B5:3 A5:1 G5:1 F#5:1 D5:2 | C#5:2 E5:1 G5:1 Bb5:2 A5:2'''
COMP = [[(0, 2.3), (3, 1.7), (6, 1.3)], [(2, 1.7), (5, 1.4), (7, 3.0)], [(3, 1.7), (6, 1.3)], [(1, 1.6), (4, 1.7), (7, 3.0)]]


def ties(notes):
    out = []
    for beat, length, name in notes:
        if beat % 8 == 7 and length == 1:
            follow = [b for b, _, _ in notes if b > beat]
            length = min(3.0, (min(follow) if follow else beat + 3) - beat)
        out.append((beat, length, name))
    return out


def build():
    s = Score('praia', SECONDS, 7, bpm=256, beats=8)
    assert abs(BARS * 8 * s.beat - SECONDS) < 1e-6
    rng, step = s.rng, s.beat
    changes = harmony(CHORDS, 0)
    s.bars = [bar * 8 * step for bar in range(BARS)]
    s.chords = [(beat * step, name) for beat, _, name in changes]
    under = lambda beat: next(c for c in changes if c[0] <= beat % (BARS * 8) < c[0] + c[1])

    guitar, thumb = s.blank(1), s.blank(1)
    pushed = True
    for bar in range(BARS):
        for spot, length in COMP[bar % 4]:
            beat = bar * 8 + spot
            ahead = spot == 7
            name = under(beat + 1 if ahead else beat)[2]
            grip = GRIPS[name].split()[1:]
            stop = min(length, 2.6 if ahead else 9)
            start = s.human(beat * step, 0.004, 0.003)
            strength = (0.60 if ahead else 0.52 if spot in (0, 4) else 0.56) + (0.05 if 16 <= bar < 32 else 0)
            for index, pitch in enumerate(grip):
                v = s.touch(strength - 0.03 * index + (0.07 if index == len(grip) - 1 else 0), 0.035)
                late = 0.0035 * index + float(abs(rng.normal(0, 0.002)))
                lay(guitar, pluck('nylon', pitch, v, stop * step, rng), start + late)
                s.log('guitar', start + late, stop * step, pitch, v, beat * step)
        for spot, velocity in ((0, .5), (4, .44)):
            beat = bar * 8 + spot
            pitch = note(GRIPS[under(beat)[2]].split()[0])
            if spot == 4 and under(beat)[0] != beat:
                pitch = pitch - 5 if pitch - 5 >= note('E2') and (pitch - 5) % 12 in chord(under(beat)[2])['tones'] else pitch
            start = s.human(beat * step, 0.004, 0.002)
            lay(thumb, pluck('nylon', pitch, s.touch(velocity, .03), 3.2 * step, rng, 0.28), start)
            s.log('thumb', start, 3.2 * step, pitch, velocity, beat * step)
    wood = nylon_body(np.random.default_rng(11))
    s.mix('guitar', circular(lambda x: tone(low(high(x, 90, 1), 8500, 1), ('peak', 205, -2.5, 1.2), ('peak', 3000, 3.0, 0.6)), convolve(guitar, wood)), -21.0, -13)
    s.mix('thumb', convolve(low(thumb, 1800, 1), wood), -28.0, -20)
    del guitar, thumb

    bass = s.blank(1)
    for bar in range(BARS):
        for spot, length, velocity in ((0, 2.8, .72), (3, .85, .46), (4, 2.8, .64), (7, .85, .46)):
            beat = bar * 8 + spot
            name = under(beat)[2]
            c = chord(name)
            root = next(p for p in range(note('E1'), note('E1') + 12) if p % 12 == c['bass'])
            fifth = next((p for p in (root + 7, root - 5, root + 6, root - 6) if p % 12 in c['tones'] and note('E1') <= p <= note('D2')), root)
            pitch = root if spot == 0 or under(beat)[0] == beat else fifth
            if spot == 7:
                target = next(p for p in range(note('E1'), note('E1') + 12) if p % 12 == chord(under(beat + 1)[2])['bass'])
                pitch = target if rng.random() < 0.6 else target + (1 if target < note('G1') else -1)
            start = s.human(beat * step, 0.004, 0.005)
            v = s.touch(velocity, .03)
            lay(bass, pluck('upright', pitch, v, length * step, rng), start)
            s.log('bass', start, length * step, pitch, v, beat * step)
    s.mix('bass', circular(lambda x: tone(x, ('low', 70, 1.5), ('peak', 750, 2.5, 0.7)), convolve(bass, upright_body(np.random.default_rng(13)))), -25.0, -22)
    del bass

    airs = [ties(tune(THEME_ONE, 0)), ties(tune(THEME_TWO, 64)), ties(tune(THEME_LAST, 192)), ties(tune(THEME_TWO, 320))]
    lines = []
    for part in airs:
        for beat, length, name in part:
            start = s.human(beat * step, 0.007, 0.012)
            v = s.touch(.62 + 0.12 * (note(name) - 70) / 12 + (0.05 if length >= 3 else 0), .03)
            lines.append((start, length * step * 0.97, note(name) + 12, v))
            s.log('whistle', start, length * step, note(name) + 12, v, beat * step)
    voice = phrases(whistle, lines, s.count, rng, gap=0.5)
    s.mix('whistle', circular(lambda x: low(x, 7500, 1), voice[None])[0], -24.5, -8)
    del voice

    vibes = s.blank()
    replies = [(beat, length, name, .5) for beat, length, name in ties(tune(BRIDGE, 128))] + [(beat, length, name, .5) for beat, length, name in tune(SOLO, 256)]
    replies += [(beat, length, name, .3) for beat, length, name in tune('r:4 A4:1 C#5:1 E5:2 | r:8 | r:8 | r:8 | r:8 | r:8 | r:8 | r:4 G4:1 C#5:1 F#5:2 | r:8', 8) if beat < 70]
    for beat, length, name in ties(tune(THEME_TWO, 320)):
        if length >= 2:
            c = chord(under(beat if beat % 8 < 7 else beat + 1)[2])['tones']
            replies.append((beat, length, next(note(name) - d for d in (3, 4, 5, 6, 7, 8) if (note(name) - d) % 12 in c), .34))
    for beat, length, name, velocity in replies:
        start = s.human(beat * step, 0.006, 0.006)
        v = s.touch(velocity + (0.07 if beat % 8 in (3, 7) else 0), .03)
        clip = struck('vibes', name, v, rng, max(length, 1.6) * step + 0.12)
        lay(vibes, motor(clip, 4.4, 0.34, start), start)
        s.log('vibes', start, length * step, name, v, beat * step)
    s.mix('vibes', vibes, -23.0, -9)
    del vibes

    warm = [c for c in changes if 128 <= c[0] < 192 or c[0] >= 320]
    voicings = lead([name for _, _, name in warm], [('D3', 'C4'), ('G3', 'F4'), ('B3', 'A4')], rootless=True, gap=(3, 9))
    strings = s.blank()
    for voice, beat, length, pitch in held(voicings, warm, (320,), 17):
        clip = section(pitch, length * step + 0.05, .42, rng, 5, 520, 1350, 0.5, 0.6, 10, 0.5, 5, (0.4, -0.05, -0.45)[voice], 1.05)
        lay(strings, clip, beat * step - 0.08)
        s.log('strings', beat * step, length * step, pitch, .4)
    s.mix('strings', convolve(strings, violin_body(np.random.default_rng(6))), -32.5, -7)
    del strings

    shakes, clave, deep_drum = s.blank(), s.blank(), s.blank(1)
    accents = (.52, .27, .36, .44, .50, .27, .36, .42)
    for bar in range(BARS):
        for spot in range(8):
            beat = bar * 8 + spot
            start = s.human(beat * step, 0.003, 0.002 if spot % 2 else 0)
            v = s.touch(accents[spot], .04)
            lay(shakes, shaker(rng, v, 0.075, spot % 2 == 0), start, 1, 0.38)
            s.log('shaker', start, .05, 70, v, beat * step)
        if 8 <= bar < 45:
            for spot in ((0, 3, 6) if bar % 2 == 0 else (2, 5)):
                beat = bar * 8 + spot
                start = s.human(beat * step, 0.003, 0.003)
                v = s.touch(.55, .05)
                lay(clave, rim(rng, v), start, 1, -0.3)
                s.log('rim', start, .05, 37, v, beat * step)
        for spot, velocity in ((0, .34), (3, .16), (4, .52), (7, .18)):
            start = s.human((bar * 8 + spot) * step, 0.003)
            lay(deep_drum, kick(rng, 82, 52, 0.20, 0.02), start, s.touch(velocity, .03))
            s.log('kick', start, .1, 36, velocity, (bar * 8 + spot) * step)
    s.mix('shaker', shakes, -38.0, -14)
    s.mix('rim', clave, -35.0, -10)
    s.mix('surdo', low(deep_drum, 260, 1), -33.0)
    ir = room(np.random.default_rng(3), ring=1.7, bass=0.95, air=0.5, predelay=0.014, early=0.4, dark=7000)
    return s, s.finish(ir, tilt=lambda x: tone(x, ('peak', 240, -1.0, 0.9), ('high', 6500, 1.2)))
