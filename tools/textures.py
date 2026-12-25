import importlib
import os
import sys
import time

from textures_common import CLOCK, PUBLIC, Paused

STEPS = ('fetch', 'process', 'special', 'table', 'encode', 'extras', 'ground', 'sky')
HELP = f'''python tools/textures.py [step] [names...] [--seconds 60]
steps, in order: {' '.join(STEPS)}
no step, or "all": every step; finished work is cached and skipped
report: sizes against the budgets
preview: extras | ground <side> <tiled> <layers...> | sky <biomes...>
--seconds: stop starting new jobs after this time and exit with code 3; run again to go on'''


def folder(path, keep=lambda file: True):
    base = os.path.join(PUBLIC, path)
    return {file: os.path.getsize(os.path.join(base, file)) for file in sorted(os.listdir(base)) if keep(file)} if os.path.isdir(base) else {}


def report():
    sets, ground, skies = folder('tex'), folder('terrain', lambda file: file.startswith('ground_')), folder('sky')
    rows = [(f'tex, {len(sets)} files', sum(sets.values()), 16e6), (' + '.join(ground), sum(ground.values()), 9e6), *((f'sky/{file}', size, 900e3) for file, size in skies.items())]
    for name, size, limit in rows:
        print(f'{name:34s} {size / 1e6:7.3f} MB of {limit / 1e6:.1f} {"ok" if size <= limit else "OVER"}')
    return all(size <= limit for _, size, limit in rows)


def main(words):
    if '--seconds' in words:
        place = words.index('--seconds')
        CLOCK['end'] = time.time() + float(words[place + 1])
        words = words[:place] + words[place + 2:]
    step, names = (words or ['all'])[0], words[1:]
    if step == 'report':
        return 0 if report() else 1
    if step == 'preview':
        getattr(importlib.import_module('textures_preview'), names[0])(*names[1:])
        return 0
    if step != 'all' and step not in STEPS:
        print(HELP)
        return 0 if step in ('help', '--help', '-h') else 2
    for name in STEPS if step == 'all' else (step,):
        start = time.time()
        print(f'[{name}]', flush=True)
        try:
            importlib.import_module(f'textures_{name}').run(*([names] if names else []))
        except Paused as pause:
            print(f'[{name}] paused, {pause}: run the same command again', flush=True)
            return 3
        print(f'[{name}] {time.time() - start:.1f} s', flush=True)
    return 0 if report() else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
