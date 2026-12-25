import numpy as np

from audio_dsp import convolve, frames, high, lay, low, note, room, tone
from audio_score import Score, chord, harmony, held, lead, tune
from audio_voices import pluck, section, shakes, struck, triangle, upright_body, violin_body, vowel

SECONDS = 103.0
TREE, NIGHT, SLEIGH, END = 0, 48, 120, 184

TREE_TUNE = '''C5:.5@-.5 | F5:.75 F5:.25 F5:1.5 G5:.5 | A5:.75 A5:.25 A5:1.5 A5:.5 | G5:.5 A5:.5 Bb5:1 E5:1 | G5:1 F5:1 r:.5 C5:.5
| F5:.75 F5:.25 F5:1.5 G5:.5 | A5:.75 A5:.25 A5:1.5 A5:.5 | G5:.5 A5:.5 Bb5:1 E5:1 | G5:1 F5:1 r:.5 C6:.5
| C6:.5 A5:.5 D6:1.5 C6:.5 | C6:.5 Bb5:.5 Bb5:1.5 Bb5:.5 | Bb5:.5 G5:.5 C6:1.5 Bb5:.5 | Bb5:.5 A5:.5 A5:1 r:.5 C5:.5
| F5:.75 F5:.25 F5:1.5 G5:.5 | A5:.75 A5:.25 A5:1.5 A5:.5 | G5:.5 A5:.5 Bb5:1 E5:1 | G5:1 F5:2'''
NIGHT_TUNE = '''F5:1.5 G5:.5 F5:1 | D5:3 | F5:1.5 G5:.5 F5:1 | D5:3 | C6:2 C6:1 | A5:3 | Bb5:2 Bb5:1 | F5:3
| G5:2 G5:1 | Bb5:1.5 A5:.5 G5:1 | F5:1.5 G5:.5 F5:1 | D5:3 | G5:2 G5:1 | Bb5:1.5 A5:.5 G5:1 | F5:1.5 G5:.5 F5:1 | D5:3
| C6:2 C6:1 | Eb6:1.5 C6:.5 A5:1 | Bb5:3 | D6:3 | Bb5:1 F5:1 D5:1 | F5:1.5 Eb5:.5 C5:1 | Bb4:3 | r:3'''
SLEIGH_TUNE = '''A5:1 A5:1 A5:2 | A5:1 A5:1 A5:2 | A5:1 C6:1 F5:1.5 G5:.5 | A5:4 | Bb5:1 Bb5:1 Bb5:1.5 Bb5:.5 | Bb5:1 A5:1 A5:1 A5:.5 A5:.5 | A5:1 G5:1 G5:1 A5:1 | G5:2 C6:2
| A5:1 A5:1 A5:2 | A5:1 A5:1 A5:2 | A5:1 C6:1 F5:1.5 G5:.5 | A5:4 | Bb5:1 Bb5:1 Bb5:1 Bb5:1 | Bb5:1 A5:1 A5:1 A5:.5 A5:.5 | C6:1 C6:1 Bb5:1 G5:1 | F5:3.5'''
TREE_CHORDS = '''F:3 | F/A:2 D7/F#:1 | Gm7:1 Gm7/Bb:1 C7:1 | C7:1 F:2 | Dm7:2 F/C:1 | Am7:2 D7/F#:1 | Gm7:1 Gm7/Bb:1 C7:1 | C7/E:1 F:1 F7/Eb:1
| F/C:1 D7:2 | Gm:2 Gm7/F:1 | C7/E:2 C7:1 | Fsus4:.5 F:1.5 C7/G:1 | F:2 F/A:1 | F/A:2 D7/F#:1 | Gm7:1 Gm7/Bb:1 C7:1 | C7:1 F:1 F7/Eb:1'''
NIGHT_CHORDS = '''Bb:3 | Bb/D:3 | Gm7:3 | Bb/F:3 | F7/A:3 | F7/C:3 | Bb:3 | Bb7/D:3 | Eb:3 | Cm7:3 | Bb/F:3 | Gm7:3 | Eb:3 | Cm7:3 | Bb/F:3 | Gm7:3
| Cm7:2 F7/C:1 | F7/A:3 | Bb:3 | Gm7:3 | Bb/F:3 | F7:3 | Bb:3 | Gm7/D:1.5 C7:1.5'''
SLEIGH_CHORDS = '''F:4 | F/A:4 | F/C:2 Dm7:2 | F:2 F7/Eb:2 | Bb/D:4 | F/C:4 | G7/B:4 | C7:4 | F:4 | F/A:4 | F/C:2 Dm7:2 | F:2 F7/Eb:2 | Bb/D:3 Bdim7:1 | F/C:4 | C7:4 | F:2 C7:2'''


def other(name, bass):
    options = [p for p in range(note('E2'), note('E3') + 1) if p % 12 in chord(name)['tones'] and p % 12 != bass % 12]
    return min(options, key=lambda p: min(abs(p - bass - 7), abs(p - bass + 5)))


def build():
    s = Score('natal', SECONDS, 24)
    s.tempo([(44, 106, 106), (4, 104, 82), (64, 93, 93), (8, 92, 70), (59, 142, 142), (5, 140, 108)])
    rng, when = s.rng, s.when
    s.bars = [when(b) for b in [*range(0, 120, 3), *range(120, 184, 4)]]
    span = lambda beat, length: when(beat + length) - when(beat)
    changes = harmony(TREE_CHORDS, TREE) + harmony(NIGHT_CHORDS, NIGHT) + harmony(SLEIGH_CHORDS, SLEIGH)
    s.chords = [(when(beat), name) for beat, _, name in changes]
    melodies = tune(TREE_TUNE, TREE), tune(NIGHT_TUNE, NIGHT), tune(SLEIGH_TUNE, SLEIGH)

    box, celesta = s.blank(), s.blank()

    def ring(kind, target, part, beat, pitch, velocity, where, spread=0.004, trim=9000):
        start = s.human(when(beat), spread)
        v = s.touch(velocity, 0.03)
        lay(target, low(struck(kind, pitch, v, rng), trim, 1), start, 1, where)
        s.log(part, start, 0.6, pitch, v, when(beat))

    for beat, length, name in melodies[0]:
        accent = 0.62 if (beat % 3) < 0.01 else 0.5
        ring('celesta', celesta, 'celesta', beat, name, accent, -0.12)
        if beat >= 24 or beat < 0:
            ring('box', box, 'box', beat, note(name) + 12, accent * 0.55, 0.25)
    for beat, length, name in melodies[1]:
        accent = 0.66 if (beat % 3) < 0.01 else 0.52
        local = beat - NIGHT
        ring('box', box, 'box', beat, note(name) + (12 if local < 24 else 0), accent, 0.1)
        if local >= 24:
            ring('box', box, 'box', beat, note(name) + 12, accent * 0.6, 0.3)
            ring('celesta', celesta, 'celesta', beat, name, accent * 0.75, -0.15)
    for beat, length, name in melodies[2]:
        accent = 0.66 if (beat % 2) < 0.01 else 0.54
        ring('celesta', celesta, 'celesta', beat, name, accent, -0.1)
        ring('box', box, 'box', beat, note(name) + 12, accent * 0.6, 0.25)

    names = [name for _, _, name in changes]
    ceiling = []
    for beat, length, _ in changes:
        sounding = [note(name) for part in melodies for at, size, name in part if at < beat + length and at + size > beat]
        ceiling.append(min(sounding) - 3 if sounding else 72)
    voicings = lead(names, [('F3', 'C4'), ('A3', 'F4'), ('C4', 'A4')], ceiling=[max(c, 62) for c in ceiling], gap=(3, 9))
    basses = []
    last = 41
    for name in names:
        options = [p for p in range(note('E2'), note('E3') + 1) if p % 12 == chord(name)['bass']]
        last = min(options, key=lambda p: abs(p - last) + 0.15 * abs(p - 44))
        basses.append(last)
    full = [(b, *v) for b, v in zip(basses, voicings)]

    strings, choir = s.blank(), s.blank()
    seats = (0.45, 0.3, -0.15, -0.5)
    for voice, beat, length, pitch in held(full, changes, (NIGHT, SLEIGH)):
        local = 0 if beat < NIGHT else 1 if beat < SLEIGH else 2
        soft = {0: 0.52, 1: 0.46 if beat < NIGHT + 24 else 0.60 if beat < NIGHT + 48 else 0.70, 2: 0.42}[local]
        start = s.human(when(beat), 0.012, -0.04)
        size = span(beat, length)
        rise = min(0.34, 0.12 + size * 0.12)
        clip = section(pitch, size + 0.06, soft, rng, 6 if voice else 4, 520, 1650, rise, 0.42, 11, 0.28, 5, seats[voice], 1.05)
        lay(strings, clip, start, 0.85 if voice else 0.95)
        s.log('strings', when(beat), size, pitch, soft, when(beat))
        if voice and NIGHT + 24 <= beat < NIGHT + 71:
            sing = 0.45 if beat < NIGHT + 48 else 0.8
            lay(choir, section(pitch + (12 if voice == 1 else 0), size + 0.1, sing, rng, 5, 800, 1700, 0.42, 0.6, 24, 0.5, 9, 0.2 - 0.3 * (voice - 1), 0.75), start - 0.05)
            s.log('choir', when(beat), size, pitch, sing, when(beat))
    wood = violin_body(np.random.default_rng(6))
    s.mix('strings', convolve(strings, wood), -24.5, -6)
    del strings
    sung = slice(frames(when(NIGHT + 23)), frames(when(NIGHT + 72)) + frames(2))
    choir[:, sung] = high(vowel(choir[:, sung], 'oo') + 0.35 * vowel(choir[:, sung], 'oh'), 160, 1)
    s.mix('choir', choir, -27.0, -3)
    del choir

    for index, ((beat, length, name), voicing) in enumerate(zip(changes, voicings)):
        if NIGHT + 24 <= beat < NIGHT + 69:
            tones = sorted({*voicing, voicing[0] + 12, voicing[1] + 12})
            order = [0, 1, 2, 3, 2, 1]
            for step in range(int(length * 2)):
                at = beat + step / 2
                pitch = tones[order[int((at - NIGHT) * 2) % 6] % len(tones)]
                if at % 1 == 0 and any(abs(at - b) < 0.01 for b, _, _ in melodies[1]) and step % 2 == 0 and rng.random() < 0.3:
                    continue
                ring('celesta', celesta, 'harp', at, pitch, 0.24, 0.35, 0.006, 5200)
        if beat < NIGHT and beat >= 24:
            for step, pitch in enumerate(voicing[:int(length * 2)] if length >= 1.5 else voicing[-1:]):
                ring('celesta', celesta, 'harp', beat + step / 2 + 0.5, pitch + (12 if pitch < 62 else 0), 0.17, 0.35, 0.006, 5200)

    s.mix('box', box, -23.0, -7)
    s.mix('celesta', celesta, -21.5, -8)
    del box, celesta

    pizz, low_pizz = s.blank(1), s.blank(1)
    for (beat, length, name), voicing, bass in zip(changes, voicings, basses):
        if beat >= SLEIGH:
            for step in range(int(length)):
                at = beat + step
                start = s.human(when(at), 0.005)
                if step % 2 == 0:
                    pitch = bass if step % 4 == 0 or length < 4 else other(name, bass)
                    v = s.touch(.62, .04)
                    lay(low_pizz, pluck('upright', pitch, v, 0.32, rng), start)
                    s.log('pizz', start, 0.3, pitch, v, when(at))
                else:
                    for pitch in voicing:
                        v = s.touch(.46, .05)
                        lay(pizz, pluck('nylon', pitch, v, 0.13, rng, 0.12), start + float(abs(rng.normal(0, 0.004))))
                        s.log('pizz', start, 0.15, pitch, v, when(at))
        elif beat < NIGHT and beat % 3 == 0:
            v = s.touch(.5, .04)
            start = s.human(when(beat), 0.006)
            lay(low_pizz, pluck('upright', bass, v, 0.9, rng), start)
            s.log('pizz', start, 0.9, bass, v, when(beat))
    s.mix('pizz', convolve(pizz, wood), -28.0, -9)
    s.mix('low_pizz', convolve(low_pizz, upright_body(np.random.default_rng(13))), -27.0, -12)
    del pizz, low_pizz

    bells, shine = s.blank(), s.blank()
    near, slow, brisk = shakes(rng, bells=16, spill=0.05, bright=0.8), shakes(rng, 3, bells=20, spill=0.12, bright=0.7), shakes(rng, bells=22, spill=0.045)
    for bar in range(16):
        for step, velocity in ((0, .34), (1, .16), (2, .22)):
            start = s.human(when(bar * 3 + step), 0.006)
            lay(bells, near(s.touch(velocity, .03)), start)
            s.log('sleigh', start, 0.1, 90, velocity, when(bar * 3 + step))
    for beat in (NIGHT, NIGHT + 24, NIGHT + 48):
        lay(bells, slow(.22), when(beat))
    for step in range((END - SLEIGH) * 2 - 1):
        at = SLEIGH + step / 2
        velocity = .52 if step % 4 == 0 else .42 if step % 4 == 2 else .20
        start = s.human(when(at), 0.004)
        lay(bells, brisk(s.touch(velocity, .04)), start)
        s.log('sleigh', start, 0.1, 90, velocity, when(at))
    for beat, velocity in ((0, .4), (24, .3), (NIGHT + 48, .45), (NIGHT + 57, .3), (SLEIGH, .55), (SLEIGH + 32, .45), (SLEIGH + 60, .35)):
        lay(shine, triangle(rng, velocity), when(beat), 1, 0.4)
    s.mix('sleigh', bells, -35.0, -9)
    s.mix('triangle', shine, -40.0, -6)
    ir = room(np.random.default_rng(2), ring=2.7, bass=1.05, air=0.42, predelay=0.024, early=0.3, dark=6400)
    return s, s.finish(ir, tilt=lambda x: tone(x, ('low', 130, 1.5), ('peak', 850, -1.0, 0.7), ('high', 2600, 3.0)))
