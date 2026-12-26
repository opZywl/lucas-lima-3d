import os
import numpy as np
from PIL import Image

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'assets', 'terrain')
INK = np.array([17, 15, 16], np.float32)
DEEP = np.array([0.24, 0.36, 0.4], np.float32)


def ink():
    picture = np.asarray(Image.open(os.path.join(DATA, 'map.webp')).convert('RGB'), np.float32)
    size = len(picture)
    r, g, b = np.moveaxis(picture, -1, 0)
    water = np.clip((np.minimum(g, b) - r - 14) / 26, 0, 1)[..., None]
    gray = (r * 0.3 + g * 0.59 + b * 0.11)[..., None]
    depth = np.maximum(0, (g + b) / 2 - 104)[..., None]
    z, x = np.mgrid[:size, :size] - size / 2
    edge = np.clip((np.hypot(x, z) / size - 0.455) / 0.06, 0, 1)
    kept = (1 - edge * edge * (3 - 2 * edge))[..., None]
    land = (gray + (picture - gray) * 0.62) * 0.8 * (1 - water) + (INK + depth * DEEP) * water
    Image.fromarray(np.clip(INK + (land - INK) * kept, 0, 255).round().astype(np.uint8)).save(os.path.join(DATA, 'map_ink.webp'), quality=88, method=6)


if __name__ == '__main__':
    ink()
