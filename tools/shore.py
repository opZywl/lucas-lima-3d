import os
import time

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 512
REACH = 120.0
start = time.time()

height = np.load(os.path.join(ROOT, 'blender', 'out', 'height.npy')).astype(np.float32)
span = 2 * REACH
pad = int(REACH)
wide = np.pad(height, pad, mode='edge')
rows, columns = np.indices(wide.shape)
outside = np.maximum(np.maximum(pad - rows, rows - (pad + 1024)), np.maximum(pad - columns, columns - (pad + 1024))).clip(0)
wide = wide - outside * 0.4

land = wide > 0.0
count, labels, stats, _ = cv2.connectedComponentsWithStats((~land).astype(np.uint8), connectivity=4)
sea = labels == labels[0, 0]
away = distance_transform_edt(sea).astype(np.float32)
away = gaussian_filter(away, 3.0)

shelf = gaussian_filter(np.where(sea, np.clip(-wide, 0, 12), 0).astype(np.float32), 5)
part = gaussian_filter(sea.astype(np.float32), 5)
depth = shelf / np.maximum(part, 0.02)
gentle = np.clip(1 - (depth / np.maximum(away, 2) - 0.05) / 0.16, 0, 1)
near = np.exp(-(away / 26) ** 2)
beach = gaussian_filter(gentle * near * sea, 9) / np.maximum(gaussian_filter(near * sea, 9), 0.02)
beach = np.clip(beach * 1.25, 0, 1)

lift = np.clip(cv2.dilate(wide, np.ones((41, 41), np.uint8)) - np.maximum(wide, 0), 0, 60) / 60
cliff = gaussian_filter(lift.astype(np.float32), 6)

crop = lambda field: field[pad:pad + 1025, pad:pad + 1025]
grid = ((np.arange(SIZE) + 0.5) / SIZE * 1024).astype(np.float32)
gx, gz = np.meshgrid(grid, grid)
take = lambda field: cv2.remap(crop(field).astype(np.float32), gx, gz, cv2.INTER_LINEAR)
packed = np.dstack([np.sqrt(np.clip(take(away) / REACH, 0, 1)), np.clip(take(beach), 0, 1), np.clip(take(cliff), 0, 1)])
picture = np.round(packed * 255).astype(np.uint8)
target = os.path.join(ROOT, 'public', 'assets', 'terrain', 'shore.webp')
Image.fromarray(picture).save(target, 'WEBP', lossless=True, quality=90, method=6)
Image.fromarray(picture).save(os.path.join(ROOT, 'notes', 'terrain', 'shore.jpg'), quality=85)
line = crop(wide)
print(f'{time.time() - start:.1f}s {os.path.getsize(target) // 1024} KB')
for x in (-100, 0, 100):
    column = line[:, x + 512]
    first = int(np.argmax((column < 0) & (np.arange(1025) > 780)))
    print('x', x, 'agua em z', first - 512, 'fundo a 5/10/20/40/80 m:', [round(float(column[min(first + d, 1024)]), 2) for d in (5, 10, 20, 40, 80)])
