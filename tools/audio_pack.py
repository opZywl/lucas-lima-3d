import json
import subprocess

import numpy as np
from scipy import signal

from audio_dsp import SR, db, fade, frames, high, limit, load, loudness, save, to_db, true_peak
from audio_effects import FOLDER, trim
from audio_score import ROOT, STEMS

OUT = ROOT / 'public' / 'assets' / 'audio'
BOOK = ROOT / 'src' / 'audio' / 'bank.json'
MUSIC = {'lucas': 91.43, 'natal': 103.0, 'praia': 90.0, 'serra': 83.48, 'mistico': 90.0}
AIR = {'lucas': 26, 'natal': 28, 'praia': 30, 'serra': 28, 'mistico': 30, 'tunnel': 20}
LEAD, MARK, FIRST, GAP = 0.35, 0.05, 0.35, 0.06
BUDGET = 7_800_000


def encoders():
    text = subprocess.run(['ffmpeg', '-hide_banner', '-encoders'], capture_output=True, text=True).stdout
    return {line.split()[1] for line in text.splitlines() if line.startswith(' A') and len(line.split()) > 1}


RECIPES = {
    'music': ['-c:a', 'aac', '-b:a', '104k', '-cutoff', '16000'],
    'air': ['-c:a', 'aac', '-b:a', '48k', '-ar', '32000', '-cutoff', '14500'],
    'world': ['-c:a', 'aac', '-b:a', '64k', '-cutoff', '17000'],
    'signal': ['-c:a', 'aac', '-b:a', '88k', '-cutoff', '17000']
}


def encode(source, target, kind):
    codec = ['-c:a', 'aac_mf', '-b:a', '96k'] if kind in ('music', 'signal') and 'aac_mf' in encoders() else RECIPES[kind]
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(source), '-map_metadata', '-1', '-fflags', '+bitexact', *codec, '-movflags', '+faststart', str(target)], check=True)


def decode(path, channels):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-f', 'f32le', '-ar', str(SR), '-ac', str(channels), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels).T


def weld(decoded, seconds, blend=0.08):
    start = frames(LEAD * 0.5)
    end, span = start + frames(seconds), frames(blend)
    ramp = np.arange(span) / span
    out = np.array(decoded)
    out[:, end - span:end] = out[:, end - span:end] * (1 - ramp) + out[:, start - span:start] * ramp
    return out


def seam(decoded, seconds):
    start = frames(LEAD * 0.5)
    end = start + frames(seconds)
    span = frames(0.05)
    before, after = decoded[:, end - span:end], decoded[:, start:start + span]
    truth = decoded[:, end:end + span]
    error = float(to_db(np.sqrt(np.mean((after - truth) ** 2)) / (np.sqrt(np.mean(truth ** 2)) + 1e-9)))
    jump = float(np.abs(after[:, 0] - before[:, -1]).max())
    usual = np.abs(np.diff(decoded[:, start:end], axis=1)).max(axis=0)
    return error, float((usual < jump).mean() * 100)


def loop(name, seconds, kind):
    x = load(STEMS / f'{name}.wav')
    assert x.shape[1] == frames(seconds), name
    lead = frames(LEAD)
    save(STEMS / '_loop.wav', np.concatenate([x[:, -lead:], x, x[:, :lead]], axis=1))
    encode(STEMS / '_loop.wav', OUT / f'{name}.m4a', kind)
    back = decode(OUT / f'{name}.m4a', 2)
    error, raw = seam(back, seconds)
    _, rank = seam(weld(back, seconds), seconds)
    print(f'{name:10s} {(OUT / f"{name}.m4a").stat().st_size / 1000:7.1f} kB  {loudness(back):6.1f} LUFS  pico {true_peak(back):5.1f}  emenda: erro {error:6.1f} dB, salto no percentil {raw:4.1f} cru, {rank:4.1f} soldado')
    return dict(file=f'{name}.m4a', seconds=seconds)


def sprite(group, book, channels):
    pieces, at, clips = [np.zeros((channels, frames(FIRST)))], FIRST, {}
    pulse = np.sinc((np.arange(-48, 49)) * 14000 / SR) * np.hanning(97) * 0.8
    pieces[0][:, frames(MARK) - 48:frames(MARK) + 49] += pulse
    for name, entry in book.items():
        if entry['group'] != group:
            continue
        spots = []
        for index in range(len(entry['lengths'])):
            clip = load(FOLDER / f'{name}-{index}.wav')
            clip = clip if clip.shape[0] == channels else np.repeat(clip.mean(axis=0, keepdims=True), channels, axis=0)
            pieces += [clip, np.zeros((channels, frames(GAP)))]
            spots.append([round(at, 5), round(clip.shape[1] / SR, 5)])
            at += clip.shape[1] / SR + frames(GAP) / SR
        clips[name] = spots
    sheet = np.concatenate(pieces, axis=1)
    save(STEMS / '_sheet.wav', sheet)
    target = OUT / f'{group}.m4a'
    encode(STEMS / '_sheet.wav', target, group)
    back = decode(target, channels)
    found = int(np.abs(back[0, :frames(FIRST) - 480]).argmax())
    late = found - frames(MARK)
    size = min(back.shape[1] - late, sheet.shape[1])
    drift = to_db(np.sqrt(np.mean((back[:, late:late + size] - sheet[:, :size]) ** 2)) / np.sqrt(np.mean(sheet ** 2)))
    print(f'{group:10s} {target.stat().st_size / 1000:7.1f} kB  {at:5.1f}s  marca em {found / SR * 1000:.2f} ms (atraso {late} amostras)  erro {float(drift):.1f} dB')
    return dict(file=f'{group}.m4a', mark=MARK, clips=clips)


def bundle(name, voice, book, recipe, folder='sky', chosen=(), **more):
    global OUT
    FOLDER.mkdir(parents=True, exist_ok=True)
    lengths = {}
    for clip, (make, count, level) in voice.items():
        lengths[clip] = []
        for index in range(count):
            path = FOLDER / f'{clip}-{index}.wav'
            if chosen and clip not in chosen and path.exists():
                lengths[clip].append(0)
                continue
            x = high(np.asarray(make(np.random.default_rng(sum(map(ord, clip)) * 131 + index), index), dtype=float), 30, 2)
            x = fade(trim(x, -52), 0.0003, 0.02)
            x *= db(level - loudness(x, gated=False))
            x = limit(np.atleast_2d(np.pad(x, (0, 480))), -1.6, 0.0015, 0.04)
            save(path, x)
            lengths[clip].append(round(x.shape[1] / SR, 3))
            print(f'{clip}-{index}: {x.shape[1] / SR:.2f}s  max {loudness(x, gated=False):.1f} LUFS  pico {true_peak(x):.1f}')
    OUT = ROOT / 'public' / 'assets' / folder
    RECIPES[name] = recipe
    sheet = sprite(name, {clip: dict(group=name, lengths=spots) for clip, spots in lengths.items()}, 1)
    book.write_text(json.dumps({**sheet, **more}, separators=(',', ':')) + '\n', encoding='utf8', newline='\n')


def main(names):
    OUT.mkdir(parents=True, exist_ok=True)
    BOOK.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(BOOK.read_text()) if BOOK.exists() else {}
    data = {'lead': LEAD, 'music': data.get('music', {}), 'air': data.get('air', {}), 'clips': data.get('clips', {})}
    for name, seconds in MUSIC.items():
        if not names or name in names or 'music' in names:
            data['music'][name] = loop(name, seconds, 'music')
    for name, seconds in AIR.items():
        if not names or f'air-{name}' in names or 'air' in names:
            data['air'][name] = loop(f'air-{name}', seconds, 'air')
    book = json.loads((FOLDER / 'book.json').read_text())
    for group, channels in (('world', 1), ('signal', 2)):
        if not names or group in names or 'effects' in names:
            data['clips'][group] = sprite(group, book, channels)
    BOOK.write_text(json.dumps(data, indent=2) + '\n', encoding='utf8', newline='\n')
    total = sum(f.stat().st_size for f in OUT.glob('*.m4a'))
    print(f'total {total / 1e6:.2f} MB de {BUDGET / 1e6:.0f} MB')
    if total > BUDGET:
        raise SystemExit('orcamento estourado')
