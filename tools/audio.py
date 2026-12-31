import importlib
import os
import sys
import time

sys.dont_write_bytecode = True
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')

MUSIC = ('lucas', 'natal', 'praia', 'serra', 'mistico')


def render(name):
    start = time.time()
    score, out = importlib.import_module(f'audio_{name}').build()
    score.write(out)
    print(f'[audio] {name} em {time.time() - start:.1f}s')


def main():
    job, *names = sys.argv[1:] or ['help']
    if job == 'music':
        for name in names or MUSIC:
            render(name)
    elif job in ('ambience', 'effects', 'pack', 'check'):
        importlib.import_module(f'audio_{job}').main(names)
    else:
        print('uso: python tools/audio.py music [lucas natal praia serra mistico] | ambience [nomes] | effects [nomes] | pack | check [nomes]')


main()
