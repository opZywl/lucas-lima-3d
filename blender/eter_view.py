import math

import cv2
import numpy as np


def view(meshes, yaw, pitch=4.0, size=(560, 620), fov=30.0, look=(0, 21, -2), far=95.0, light=(-0.5, 0.7, -0.4), sky=(70, 44, 26), ground=True):
    w, h = size
    s = 2
    W, H = w * s, h * s
    a, b = math.radians(yaw), math.radians(pitch)
    look = np.asarray(look, float)
    out = np.array((math.sin(a) * math.cos(b), math.sin(b), -math.cos(a) * math.cos(b)))
    eye = look + out * far
    ahead = -out
    right = np.cross(ahead, (0, 1, 0))
    right /= np.linalg.norm(right)
    up = np.cross(right, ahead)
    f = H / 2 / math.tan(math.radians(fov) / 2)
    img = np.zeros((H, W, 3), np.uint8)
    img[:] = sky
    if ground:
        for y in range(H):
            v = (H / 2 - y) / f
            d = ahead + up * v
            if d[1] < 0:
                img[y] = (96, 70, 38)
    lit = np.asarray(light, float)
    lit = right * lit[0] + up * lit[1] - ahead * -lit[2]
    lit /= np.linalg.norm(lit)
    rows = []
    for points, faces, tone, mode in meshes:
        q = points - eye
        depth = q @ ahead
        x = W / 2 + (q @ right) / depth * f
        y = H / 2 - (q @ up) / depth * f
        tri = points[faces]
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        mid = tri.mean(1)
        v = eye - mid
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        facing = (n * v).sum(1)
        keep = facing > 0 if mode != 'both' else np.ones(len(faces), bool)
        shade = np.clip(n @ lit, 0, 1) * 0.75 + 0.3
        rim = np.clip(1 - np.abs(facing), 0, 1) ** 3
        base = np.asarray(tone, float)
        col = base[None] * shade[:, None]
        if mode == 'night':
            col = base[None] * (0.55 + 0.7 * shade[:, None]) + np.array((190, 235, 255.0))[None] * rim[:, None] * 0.8
        if mode == 'dark':
            col = np.tile(base, (len(faces), 1))
        z = depth[faces].mean(1)
        pts = np.stack([x[faces], y[faces]], 2)
        for i in np.nonzero(keep)[0]:
            rows.append((z[i], pts[i], col[i]))
    rows.sort(key=lambda r: -r[0])
    for _, p, c in rows:
        cv2.fillConvexPoly(img, np.round(p * 16).astype(np.int32), np.clip(c, 0, 255).tolist(), cv2.LINE_8, 4)
    return cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)


def sheet(meshes, views, path, columns=3, **more):
    tiles = [view(meshes, *v, **more) for v in views]
    while len(tiles) % columns:
        tiles.append(np.zeros_like(tiles[0]))
    rows = [np.hstack(tiles[i:i + columns]) for i in range(0, len(tiles), columns)]
    cv2.imwrite(path, np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])
