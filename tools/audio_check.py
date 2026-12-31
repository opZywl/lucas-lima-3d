import base64
import json
import subprocess

import numpy as np
from scipy import signal

import audio_voices as voices
from audio_dsp import SR, frames, high, load, loudness, note, to_db, true_peak
from audio_ambience import LEVEL, STILL
from audio_pack import AIR, BUDGET, LEAD, MUSIC, OUT, decode, weld
from audio_score import ROOT, STEMS, chord
from audio_view import partials, sheet, spectrum

NOTES = ROOT / 'notes' / 'audio'
PITCHED = {'bells', 'clarinet', 'glass', 'lead', 'celesta', 'box', 'whistle', 'vibes', 'flute', 'cello', 'rhodes', 'guitar', 'strings', 'pad', 'choir', 'bass', 'harp', 'pizz', 'thumb'}
faults = []


def judge(fine, text):
    if not fine:
        faults.append(text)
    return 'ok' if fine else 'FALHA'


def windows(x, size):
    count = x.shape[-1] // size
    return (np.atleast_2d(x)[:, :count * size].reshape(-1, count, size) ** 2).mean(axis=(0, 2))


def seam_noise(played, master, seam, slack):
    span = frames(1.4)
    want = np.take(master, np.arange(-frames(LEAD * 0.5) - span, -frames(LEAD * 0.5) + span), axis=1, mode='wrap')
    best = None
    for lag in range(-slack, slack + 1):
        gap = played[:, seam - span + lag:seam + span + lag] - want
        size = float(np.mean(gap ** 2))
        if best is None or size < best[0]:
            best = (size, lag, gap)
    _, lag, gap = best
    loud = to_db(np.sqrt(best[0]) / (np.sqrt(np.mean(want ** 2)) + 1e-12))
    sizes = windows(high(gap, 1500, 2), frames(0.004))
    middle = len(sizes) // 2
    near = sizes[middle - 3:middle + 3].max()
    return lag, float(loud), float((sizes < near).mean() * 100), float(10 * np.log10(near / np.median(sizes)))


def files(names):
    print('arquivo        tamanho   LUFS   pico   DC        emenda: erro do codec, pior janela junto a emenda')
    total = 0
    for name, seconds in [*MUSIC.items(), *((f'air-{k}', v) for k, v in AIR.items())]:
        path = OUT / f'{name}.m4a'
        total += path.stat().st_size
        if names and name not in names:
            continue
        master = load(STEMS / f'{name}.wav')
        back = weld(decode(path, 2), seconds)
        start = frames(LEAD * 0.5)
        body = back[:, start:start + frames(seconds)]
        played = np.concatenate([body[:, -SR * 2:], body[:, :SR * 2]], axis=1)
        _, noise, rank, over = seam_noise(played, master, SR * 2, 0)
        level, peak, dc = loudness(body), true_peak(body), float(np.abs(body.mean(axis=1)).max())
        target = -16 if name in MUSIC else STILL if name == 'air-mistico' else LEVEL
        verdict = judge(abs(level - target) < 1 and peak < -0.3 and dc < 1e-3 and over < 14, name)
        print(f'{name:12s} {path.stat().st_size / 1000:8.1f}  {level:5.1f}  {peak:5.1f}  {dc:.0e}   {noise:5.1f} dB  +{over:.1f} dB sobre a mediana (percentil {rank:.0f})  {verdict}')
    total += sum((OUT / f'{name}.m4a').stat().st_size for name in ('world', 'signal', 'magic'))
    print(f'total {total / 1e6:.2f} MB de {BUDGET / 1e6:.1f}  {judge(total <= BUDGET, "orcamento")}')


def scores(names):
    for name in names or MUSIC:
        book = json.loads((STEMS / f'{name}.json').read_text())
        until = [*[c[0] for c in book['chords'][1:]], book['seconds']]
        beat = book['beat'] or 0.6
        for part, notes in book['parts'].items():
            late = np.array([(note[0] - note[4]) * 1000 for note in notes])
            line = f'{name:6s} {part:9s} {len(notes):4d} notas  desvio da grade {late.mean():+5.1f} +- {late.std():4.1f} ms'
            if part in PITCHED:
                odd = 0
                for _, length, pitch, _, exact in notes:
                    at = exact % book['seconds']
                    index = max(k for k, c in enumerate(book['chords']) if c[0] <= at + 0.02)
                    following = book['chords'][(index + 1) % len(book['chords'])][1]
                    here = chord(book['chords'][index][1])['tones']
                    ahead = chord(following)['tones'] if until[index] - at < beat * 1.05 else []
                    odd += length / beat >= 1.2 and pitch % 12 not in here and pitch % 12 not in ahead
                share = odd / len(notes)
                line += f'  longas fora do acorde {odd} ({share:.0%})'
            print(line, judge(np.abs(late).max() < 45, f'{name}/{part} grade'))


def tuning():
    rng = np.random.default_rng(3)
    plucked = lambda kind: lambda pitch: voices.pluck(kind, pitch, 0.6, 1.2, rng)
    struck = lambda kind: lambda pitch: voices.struck(kind, pitch, 0.6, rng)
    benches = {'nylon': ('E2 A2 G3 E4', plucked('nylon')), 'steel': ('D2 A2 G3 E4', plucked('steel')), 'upright': ('A1 D2 A2', plucked('upright')), 'rhodes': ('C3 G4 G5', lambda pitch: voices.rhodes(pitch, 0.6, 1.2, rng)), 'box': ('C5 C6 G6', struck('box')), 'celesta': ('C4 C5 G5', struck('celesta')), 'vibes': ('F3 C4 A5', struck('vibes')), 'clarinet': ('E3 G4 C#5 G5', lambda pitch: voices.clarinet([(0.1, 1.2, note(pitch), 0.6)], frames(1.6), rng))}
    for name, (pitches, make) in benches.items():
        cents = [partials(make(pitch), note(pitch), 1)[0][0] for pitch in pitches.split()]
        print(f'{name:8s} {pitches:12s} desvio da afinacao', ' '.join(f'{c:+.2f}' for c in cents), 'cents ', judge(max(map(abs, cents)) < 5, name))


def ask(expression):
    run = subprocess.run(['node', 'tools/shot.mjs', 'dev/audio.html', str(NOTES / 'check.jpg'), '--eval', expression, '--settle', '50'], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', timeout=560)
    for line in run.stdout.splitlines():
        if line.startswith('[eval] '):
            return json.loads(line[7:])
    raise SystemExit(run.stdout[-800:] + run.stderr[-800:])


def ask_all(calls):
    return [sound(answer) for answer in ask('(async () => { const all = []; for (const call of [' + ','.join(f'() => window.__checks.{call}' for call in calls) + ']) all.push(await call()); return all })()')]


def sound(answer):
    data = np.frombuffer(base64.b64decode(answer['pcm']), dtype=np.int16).astype(np.float64) / 32767
    return data.reshape(-1, answer['channels']).T / answer['scale']


def harmonics(x, base):
    freqs, power = signal.welch(np.atleast_2d(x).mean(axis=0), SR, 'hann', 1 << 16, scaling='spectrum')
    found, held = [], 0.0
    for k in range(1, 9):
        zone = (freqs > base * k * 0.97) & (freqs < base * k * 1.03)
        spot = np.flatnonzero(zone)[np.argmax(power[zone])]
        found.append(freqs[spot - 3:spot + 4] @ power[spot - 3:spot + 4] / power[spot - 3:spot + 4].sum())
        held += power[zone].sum()
    return np.array(found), held / power[(freqs > 20) & (freqs < 4000)].sum()


def chrome(names):
    found = ask('window.__checks.files()')
    print(f"Chrome abriu {found['clips']} sons; atraso do decodificador {found['lateMs']} ms a {found['rate']} Hz")
    loops = {**MUSIC, **{f'air-{k}': v for k, v in AIR.items()}}
    chosen = [name for name in loops if not names or name in names]
    for name, played in zip(chosen, ask_all([f"seam('{name}.m4a',{loops[name]})" for name in chosen])):
        lag, noise, rank, over = seam_noise(played, load(STEMS / f'{name}.wav'), SR * 3, 80)
        print(f'{name:12s} laco no Chrome: atraso {lag} amostras, erro {noise:5.1f} dB, junto a emenda +{over:.1f} dB sobre a mediana (percentil {rank:.0f})  {judge(over < 14, f"laco {name}")}')


def engine(_):
    rows, marks = [], []
    tests = (('marcha lenta', 780, 0), ('3000 rpm', 3000, 0.7), ('6000 rpm', 6000, 1))
    for (label, rpm, _), x in zip(tests, ask_all([f'engine({rpm},{work},6)' for _, rpm, work in tests])):
        x = x[:, SR * 2:]
        want = rpm / 30
        found, share = harmonics(x[0], want)
        off = np.abs(found / (want * np.arange(1, 9)) - 1).max()
        print(f'{label:13s} explosoes a {want:6.2f} Hz, linhas medidas em', ' '.join(f'{f:.1f}' for f in found[:5]), f'Hz (maior desvio {off * 100:.1f}%), {share:.0%} da energia nos multiplos | escape {to_db(np.sqrt(np.mean(x[0] ** 2))):.1f} dB, admissao {to_db(np.sqrt(np.mean(x[1] ** 2))):.1f} dB  {judge(off < 0.03 and share > 0.6, label)}')
        rows.append((f'{label}: escape, linhas nos multiplos de {want:.1f} Hz', x[0]))
        marks.append([want * k for k in range(1, 9)])
    for (title, x), lines in zip(rows, marks):
        spectrum(NOTES / f'engine-{title.split(":")[0].replace(" ", "-")}.png', [(title, x)], height=360, floor=-90, targets=lines)


def ring(x, low, high_hz):
    power = signal.sosfiltfilt(signal.butter(2, [low, high_hz], 'band', fs=SR, output='sos'), x).astype(float) ** 2
    slope = 10 * np.log10(np.cumsum(power[::-1])[::-1] / power.sum() + 1e-15)
    first, last = int(np.argmax(slope < -5)), int(np.argmax(slope < -30))
    return (last - first) / SR * 60 / 25


def hall(_):
    x = sound(ask('window.__checks.hall()'))
    energy = float((x ** 2).sum())
    times = {f'{low}-{top} Hz': ring(x[0], low, top) for low, top in ((90, 250), (250, 1000), (1000, 4000), (4000, 12000))}
    likeness = float(np.corrcoef(x[0], x[1])[0, 1])
    body = np.abs(np.fft.rfft(x[0], 1 << 18)) ** 2
    hertz = np.fft.rfftfreq(1 << 18, 1 / SR)
    span = (hertz > 100) & (hertz < 4000)
    worst = 10 * np.log10(body[span].max() / body[span].mean())
    print('tunel: ' + ', '.join(f'{name} {seconds:.2f} s' for name, seconds in times.items()) + f' ate -60 dB; energia {10 * np.log10(energy):.1f} dB; semelhanca entre os lados {likeness:.2f}; pico de ressonancia +{worst:.1f} dB  {judge(0.5 < min(times.values()) and max(times.values()) < 2.6 and abs(likeness) < 0.3 and abs(10 * np.log10(energy)) < 3 and worst < 15, "tunel")}')
    sheet(NOTES / 'tunnel.png', [('eco do tunel', x[:, :SR * 3])], height=300, size=1024)


def mix(_):
    x = sound(ask("window.__checks.drive(['lucas'],['asphalt'],30)"))
    level, peak = loudness(x), true_peak(x)
    print(f'mistura do jogo, 30 s de volta: {level:.1f} LUFS, pico {peak:.1f} dBTP  {judge(-21 < level < -15 and peak < -0.5, "mistura")}')
    sheet(NOTES / 'mix.png', [('0 a 15 s', x[:, :SR * 15]), ('15 a 30 s', x[:, SR * 15:])], height=360, size=8192)


STEPS = {'files': files, 'scores': scores, 'tuning': lambda _: tuning(), 'chrome': chrome, 'engine': engine, 'hall': hall, 'mix': mix}


def main(names):
    chosen = [name for name in names if name in STEPS] or list(STEPS)
    rest = [name for name in names if name not in STEPS]
    for name in chosen:
        print(f'-- {name}')
        STEPS[name](rest)
    if faults:
        raise SystemExit('falhou: ' + ', '.join(faults))
    print('tudo certo')
