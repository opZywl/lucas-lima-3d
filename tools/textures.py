import os
import sys

from textures_common import PUBLIC
from textures_extras import MAKERS, run

if __name__ == '__main__':
    names = sys.argv[1:]
    if any(name not in MAKERS for name in names):
        print(f'python tools/textures.py [{" | ".join(MAKERS)}]')
        sys.exit(2)
    run(names or None)
    for name in MAKERS:
        print(f'{name:16s} {os.path.getsize(os.path.join(PUBLIC, "tex", name)) / 1024:7.0f} KB')
