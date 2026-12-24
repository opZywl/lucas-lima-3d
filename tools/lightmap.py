import os
import sys

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

for name in sys.argv[1:]:
    source = os.path.join(ROOT, 'blender', 'out', 'biomes', f'light_{name}.npy')
    if not os.path.exists(source):
        continue
    light = np.load(source).astype(np.float32)
    clean = cv2.bilateralFilter(light, 7, 0.05, 2.2)
    clean = clean * 0.8 + cv2.GaussianBlur(light, (0, 0), 1.2) * 0.2
    noise = (np.random.default_rng(3).random(clean.shape) - 0.5) / 255
    image = np.clip(np.round((clean + noise) * 255), 0, 255).astype(np.uint8)[:, :, ::-1]
    target = os.path.join(ROOT, 'public', 'assets', 'biomes', f'light_{name}.webp')
    os.makedirs(os.path.dirname(target), exist_ok=True)
    cv2.imwrite(target, image, [cv2.IMWRITE_WEBP_QUALITY, 90])
    print(f'[luz] {os.path.relpath(target, ROOT)} {os.path.getsize(target) // 1024} KB, media {light.mean():.3f}, maximo {light.max():.2f}')
