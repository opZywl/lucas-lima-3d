import math

import numpy as np
from PIL import Image

F = np.float32


def linear(hexes):
    s = hexes.lstrip('#')
    c = np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


MOODS = {
    'lucas': dict(sun=('#ffa872', 3.3), low=('#4a2fc4', 0.62), high=('#8f7bff', 0.62), crease='#6a35d8', rim=('#ff9ed8', 0.4), ground='#7a66c0', sky=('#5b35b0', '#ff8f98'), aim=(0.62, 0.5, 0.45), vivid=1.22, lift=0.8),
    'natal': dict(sun=('#a9cbff', 2.3), low=('#2743c0', 0.6), high=('#6f9bff', 0.62), crease='#3f4fd0', rim=('#a6ffe6', 0.35), ground='#e8f2ff', sky=('#1f4aa6', '#6cc4e6'), aim=(-0.6, 0.6, 0.4), vivid=1.2, lift=0.82),
    'praia': dict(sun=('#fff0cc', 3.3), low=('#5a7be0', 0.5), high=('#8fc4ff', 0.6), crease='#6f62e0', rim=('#fff6d8', 0.25), ground='#ffe49c', sky=('#46b4fa', '#c4f0ff'), aim=(0.5, 0.8, 0.35), vivid=1.26, lift=0.84),
    'serra': dict(sun=('#ffc27a', 3.4), low=('#7a4ac0', 0.5), high=('#c49bff', 0.55), crease='#7a3fc0', rim=('#ffe0a0', 0.35), ground='#c8c84a', sky=('#ff9fb0', '#ffd9a0'), aim=(-0.55, 0.5, 0.55), vivid=1.26, lift=0.84),
}


def look(eye, to, up=(0, 1, 0)):
    eye, to = np.array(eye, float), np.array(to, float)
    f = to - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, up)
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    return eye, r, u, f


def raster(xy, z, tris, w, h, single=False):
    xy = xy.astype(F)
    tri = xy[tris]
    lo = np.maximum(np.floor(tri.min(1)), 0).astype(np.int32)
    hi = np.minimum(np.ceil(tri.max(1)), [w - 1, h - 1]).astype(np.int32)
    depth = z[tris]
    area = (tri[:, 1, 0] - tri[:, 0, 0]) * (tri[:, 2, 1] - tri[:, 0, 1]) - (tri[:, 2, 0] - tri[:, 0, 0]) * (tri[:, 1, 1] - tri[:, 0, 1])
    ok = (hi >= lo).all(1) & (depth.min(1) > 0.02) & (np.abs(area) > 1e-7)
    if single:
        ok &= area < 0
    span = hi - lo + 1
    cost = span[:, 0].astype(np.int64) * span[:, 1]
    pick = np.nonzero(ok)[0]
    pick = pick[np.argsort(cost[pick])]
    best = np.full(w * h, np.inf, F)
    who = np.full(w * h, -1, np.int32)
    wa = np.zeros((w * h, 2), F)
    s = 0
    while s < len(pick):
        e = min(s + 60000, len(pick))
        while e > s + 1:
            top = span[pick[s:e]].max(0)
            if int(top[0]) * int(top[1]) * (e - s) <= 1500000:
                break
            e = s + max(1, (e - s) // 2)
        q = pick[s:e]
        s = e
        top = span[q].max(0)
        gy, gx = np.mgrid[0:top[1], 0:top[0]]
        gx, gy = gx.ravel().astype(np.int32), gy.ravel().astype(np.int32)
        px = lo[q, 0][:, None] + gx
        py = lo[q, 1][:, None] + gy
        a, b, c = tri[q, 0], tri[q, 1], tri[q, 2]
        x = px + F(0.5) - a[:, 0][:, None]
        y = py + F(0.5) - a[:, 1][:, None]
        inv = (1 / area[q]).astype(F)[:, None]
        u = (x * (c[:, 1] - a[:, 1])[:, None] - (c[:, 0] - a[:, 0])[:, None] * y) * inv
        v = ((b[:, 0] - a[:, 0])[:, None] * y - x * (b[:, 1] - a[:, 1])[:, None]) * inv
        row, col = np.nonzero((u >= -1e-4) & (v >= -1e-4) & (u + v <= 1.0001) & (px < w) & (py < h))
        if not len(row):
            continue
        uu, vv = u[row, col], v[row, col]
        d = depth[q[row]]
        inv = (1 - uu - vv) / d[:, 0] + uu / d[:, 1] + vv / d[:, 2]
        zz = (1 / inv).astype(F)
        cell = py[row, col] * w + px[row, col]
        near = zz < best[cell]
        cell, zz, face, uu, vv, d, inv = cell[near], zz[near], q[row][near], uu[near], vv[near], d[near], inv[near]
        order = np.argsort(-zz, kind='stable')
        cell, zz, face, uu, vv, d, inv = cell[order], zz[order], face[order], uu[order], vv[order], d[order], inv[order]
        best[cell] = zz
        who[cell] = face
        wa[cell, 0] = uu / d[:, 1] / inv
        wa[cell, 1] = vv / d[:, 2] / inv
    return best, who, wa


def project(v, cam, fov, w, h):
    eye, r, u, f = cam
    d = v - eye
    z = d @ f
    k = (h / 2) / math.tan(math.radians(fov) / 2)
    zz = np.maximum(z, 0.02)
    return np.stack([w / 2 + (d @ r) / zz * k, h / 2 - (d @ u) / zz * k], 1), z.astype(F)


class Scene:
    def __init__(self):
        self.v, self.t, self.n, self.c, self.a, self.g, self.r, self.o = [], [], [], [], [], [], [], []
        self.count = 0

    def add(self, v, t, n, colour, ao=None, glow=None, rough=0.85, alpha=1.0):
        k = len(v)
        self.v.append(np.asarray(v, F))
        self.t.append(np.asarray(t) + self.count)
        self.n.append(np.asarray(n, F))
        self.c.append(np.broadcast_to(np.asarray(colour, F), (k, 3)))
        self.a.append(np.ones(k, F) if ao is None else np.asarray(ao, F))
        self.g.append(np.broadcast_to(np.asarray((0, 0, 0) if glow is None else glow, F), (k, 3)))
        self.r.append(np.broadcast_to(np.asarray(rough, F), (k,)))
        self.o.append(np.full(len(t), alpha, F))
        self.count += k
        return self

    def close(self):
        for name in 'vtncagro':
            setattr(self, name, np.concatenate(getattr(self, name)))
        return self


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


LUMA = np.array([0.2126, 0.7152, 0.0722], F)


def render(scene, mood, eye, to, fov=30, size=(640, 400), scale=2, floor=True):
    m = MOODS[mood]
    w, h = int(size[0] * scale), int(size[1] * scale)
    cam = look(eye, to)
    aim = np.array(m['aim'], float)
    aim /= np.linalg.norm(aim)
    solid = scene.o >= 0.99
    sun_cam = look(aim * 20 + np.array([0, 1, 0]), (0, 1, 0))
    span = 900
    d = scene.v - sun_cam[0]
    k = span / 7.0
    flat = np.stack([span / 2 + (d @ sun_cam[1]) * k, span / 2 - (d @ sun_cam[2]) * k], 1)
    far = (d @ sun_cam[3]).astype(F)
    shade_map, _, _ = raster(flat, far, scene.t[solid], span, span)
    shade_map = shade_map.reshape(span, span)

    def shadow(p):
        q = p - sun_cam[0]
        x = span / 2 + (q @ sun_cam[1]) * k
        y = span / 2 - (q @ sun_cam[2]) * k
        z = q @ sun_cam[3] - 0.03
        total = 0
        for ox, oy in ((-1, -1), (1, -1), (-1, 1), (1, 1), (0, 0)):
            ix = np.clip((x + ox * 1.6).astype(int), 0, span - 1)
            iy = np.clip((y + oy * 1.6).astype(int), 0, span - 1)
            total = total + (shade_map[iy, ix] > z)
        return total / 5

    def paint(albedo, n, ao, p, rough, glow):
        grey = np.maximum(albedo @ LUMA, 0.0004)[:, None]
        lifted = grey ** m['lift']
        tone = np.clip(lifted + (albedo * lifted / grey - lifted) * m['vivid'], 0, 0.96)
        sun = linear(m['sun'][0]) * m['sun'][1]
        lit = smoothstep(-0.06, 0.42, n @ aim)[:, None] * shadow(p + n * 0.02)[:, None]
        up = (n[:, 1] * 0.5 + 0.5)[:, None]
        low, high = linear(m['low'][0]) * m['low'][1], linear(m['high'][0]) * m['high'][1]
        shade = low + (high - low) * up * up
        crease = linear(m['crease'])
        crease = crease + (1 - crease) * ao[:, None]
        view = cam[0] - p
        view /= np.linalg.norm(view, axis=1)[:, None]
        edge = 1 - np.clip((n * view).sum(1), 0, 1)
        rim = smoothstep(0.5, 0.95, edge) * smoothstep(0.97, 0.6, n[:, 1]) * up[:, 0]
        light = shade * crease + linear(m['rim'][0]) * m['rim'][1] * (rim * ao)[:, None]
        half = view + aim
        half /= np.linalg.norm(half, axis=1)[:, None]
        gloss = smoothstep(0.66, 0.22, rough)
        spec = np.maximum((n * half).sum(1), 0) ** (2 / np.maximum(rough, 0.05) ** 4 * 0.5 + 1) * gloss * 0.9
        return tone * sun * lit / math.pi + tone * light + spec[:, None] * sun * lit * 0.35 + glow

    ys, xs = np.mgrid[0:h, 0:w]
    kk = (h / 2) / math.tan(math.radians(fov) / 2)
    rays = ((xs.ravel() + 0.5 - w / 2) / kk)[:, None] * cam[1] - ((ys.ravel() + 0.5 - h / 2) / kk)[:, None] * cam[2] + cam[3]
    rise = rays[:, 1] / np.linalg.norm(rays, axis=1)
    top, line = linear(m['sky'][0]), linear(m['sky'][1])
    image = (line + (top - line) * smoothstep(-0.02, 0.5, rise)[:, None]).astype(F)
    best = np.full(w * h, np.inf, F)
    if floor:
        t = np.where(rays[:, 1] < -1e-4, -cam[0][1] / np.minimum(rays[:, 1], -1e-4), np.inf)
        spot = np.nonzero(t < 60)[0]
        p = cam[0] + rays[spot] * t[spot][:, None]
        near = np.clip(1 - np.hypot(np.maximum(np.abs(p[:, 0]) - 0.75, 0), np.maximum(np.abs(p[:, 2]) - 1.5, 0)) / 0.5, 0, 1)
        n = np.tile(np.array([0, 1, 0], F), (len(spot), 1))
        image[spot] = paint(np.tile(linear(m['ground']), (len(spot), 1)), n, 1 - 0.75 * near ** 1.5, p, np.full(len(spot), 0.9), 0)
        best[spot] = t[spot]
    xy, z = project(scene.v, cam, fov, w, h)

    def layer(which, best):
        ids = np.nonzero(which)[0]
        if not len(ids):
            return
        zz, who, uv = raster(xy, z, scene.t[ids], w, h, which is solid)
        hit = np.nonzero((who >= 0) & (zz < best))[0]
        tri = scene.t[ids[who[hit]]]
        b1, b2 = uv[hit, 0][:, None], uv[hit, 1][:, None]
        b0 = 1 - b1 - b2
        mix = lambda s: s[tri[:, 0]] * b0 + s[tri[:, 1]] * b1 + s[tri[:, 2]] * b2
        n = mix(scene.n)
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-5)[:, None]
        p = mix(scene.v)
        back = (n * (cam[0] - p)).sum(1) < -0.15
        n[back] *= -1
        flat1 = lambda s: (s[tri[:, 0]] * b0[:, 0] + s[tri[:, 1]] * b1[:, 0] + s[tri[:, 2]] * b2[:, 0])
        out = paint(mix(scene.c), n, flat1(scene.a), p, flat1(scene.r), mix(scene.g))
        alpha = scene.o[ids[who[hit]]][:, None]
        image[hit] = image[hit] * (1 - alpha) + out * alpha
        best[hit] = np.where(alpha[:, 0] >= 0.99, zz[hit], best[hit])

    layer(solid, best)
    layer(~solid, best)
    peak = image.max(1)
    over = np.maximum(peak - 0.78, 0)
    held = np.minimum(peak, 0.78) + over / (over / 0.22 + 1)
    image = image * (held / np.maximum(peak, 1e-4))[:, None]
    fade = (over / (over + 2.2) * 0.8)[:, None]
    image = image * (1 - fade) + held[:, None] * fade
    s = np.where(image <= 0.0031308, image * 12.92, 1.055 * np.maximum(image, 0) ** (1 / 2.4) - 0.055)
    pic = Image.fromarray((np.clip(s, 0, 1).reshape(h, w, 3) * 255).astype(np.uint8))
    return pic.resize(size, Image.LANCZOS)


def sheet(pictures, columns, path):
    w, h = pictures[0].size
    rows = math.ceil(len(pictures) / columns)
    out = Image.new('RGB', (w * columns, h * rows))
    for i, pic in enumerate(pictures):
        out.paste(pic, (i % columns * w, i // columns * h))
    out.save(path, quality=90)


def shot(job):
    return render(*job)
