import os

import numpy as np
from PIL import Image


def tile(rows):
    return np.block([[np.round(np.clip(cell, 0, 1) * 255).astype(np.uint8) for cell in row] for row in rows])


def store(path, rows, quality):
    partial = f'{path}.{os.getpid()}.part'
    Image.fromarray(tile(rows), 'L').save(partial, 'WEBP', quality=quality, method=6)
    os.replace(partial, path)
    print(f'{os.path.basename(path)} {os.path.getsize(path) / 1024:.0f} KB', flush=True)
