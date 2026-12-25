import math, os
import cv2
import numpy as np
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets-src', 'vegetation')
LEAVES = os.path.join(SRC, 'leaves')

TO_LINEAR = np.array([c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in np.arange(256) / 255], np.float32)


def linear(rgb8):
    return TO_LINEAR[rgb8]


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - 0.055)


def tone(hex_color):
    h = hex_color.lstrip('#')
    return TO_LINEAR[[int(h[i:i + 2], 16) for i in (0, 2, 4)]]


def read_color(path):
    return linear(cv2.cvtColor(cv2.imread(path, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB))


def read_gray(path):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im.ndim == 3:
        im = im[..., 0]
    return im.astype(np.float32) / np.iinfo(im.dtype).max


def read_normal(path):
    n = cv2.cvtColor(cv2.imread(path, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB).astype(np.float32) / 127.5 - 1
    return unit(n)


def unit(n):
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)


def fill_edges(rgb, a, solid=0.85):
    known = a > solid
    if not known.any():
        return rgb
    index = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True)
    return rgb[index[0], index[1]]


def spread(rgb, a, levels=11):
    acc = np.dstack([rgb * a[..., None], a]).astype(np.float32)
    pyramid = [acc]
    for _ in range(levels):
        h, w = pyramid[-1].shape[:2]
        if min(h, w) < 2:
            break
        pyramid.append(cv2.resize(pyramid[-1], (max(1, w // 2), max(1, h // 2)), interpolation=cv2.INTER_AREA))
    out = pyramid[-1]
    out = np.dstack([out[..., :3] / np.maximum(out[..., 3:], 1e-6), np.ones(out.shape[:2], np.float32)])
    for level in reversed(pyramid[:-1]):
        up = cv2.resize(out, (level.shape[1], level.shape[0]), interpolation=cv2.INTER_LINEAR)
        w = np.clip(level[..., 3:] * 4, 0, 1)
        out = np.dstack([level[..., :3] / np.maximum(level[..., 3:], 1e-6) * w + up[..., :3] * (1 - w), np.ones(level.shape[:2], np.float32)])
    return out[..., :3]


def shrink(data, size):
    parts = [cv2.resize(data[..., i:i + 4], size, interpolation=cv2.INTER_AREA) for i in range(0, data.shape[2], 4)]
    return np.dstack(parts)


class Sprite:
    def __init__(self, rgb, a, n, base, tip):
        self.base = np.array(base, np.float32)
        self.tip = np.array(tip, np.float32)
        self.length = float(np.linalg.norm(self.tip - self.base))
        self.along = (self.tip - self.base) / self.length
        self.levels = [np.dstack([rgb * a[..., None], a, n * a[..., None]]).astype(np.float32)]
        while min(self.levels[-1].shape[:2]) > 8 and len(self.levels) < 8:
            h, w = self.levels[-1].shape[:2]
            self.levels.append(shrink(self.levels[-1], (w // 2, h // 2)))

    @property
    def size(self):
        return self.levels[0].shape[1], self.levels[0].shape[0]


class Sheet:
    def __init__(self, color, alpha, normal=None):
        self.rgb = read_color(os.path.join(LEAVES, color))
        self.a = read_gray(os.path.join(LEAVES, alpha)) if alpha else np.ones(self.rgb.shape[:2], np.float32)
        h, w = self.rgb.shape[:2]
        if self.a.shape != (h, w):
            self.a = cv2.resize(self.a, (w, h), interpolation=cv2.INTER_AREA)
        self.n = None
        if normal:
            self.n = read_normal(os.path.join(LEAVES, normal))
            if self.n.shape[:2] != (h, w):
                self.n = unit(cv2.resize(self.n, (w, h), interpolation=cv2.INTER_AREA))

    def sprite(self, box, base, tip, clean=0, grade=None, saturation=1.0, polygon=None):
        h, w = self.rgb.shape[:2]
        x0, y0, x1, y1 = [int(round(v * h)) for v in box]
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
        rgb, a = self.rgb[y0:y1, x0:x1].copy(), self.a[y0:y1, x0:x1].copy()
        n = self.n[y0:y1, x0:x1].copy() if self.n is not None else np.dstack([np.zeros_like(a), np.zeros_like(a), np.ones_like(a)])
        if polygon:
            mask = np.zeros(a.shape, np.uint8)
            cv2.fillPoly(mask, [np.array([(px * h - x0, py * h - y0) for px, py in polygon], np.int32)], 1)
            a *= mask
        solid = (a > 0.5).astype(np.uint8)
        if clean:
            solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (clean, clean)))
        count, label, stats, _ = cv2.connectedComponentsWithStats(solid, connectivity=8)
        if count > 1:
            keep = (label == 1 + int(np.argmax(stats[1:, 4]))).astype(np.uint8)
            a *= cv2.dilate(keep, np.ones((5, 5), np.uint8))
        rgb = fill_edges(rgb, a)
        if saturation != 1:
            luma = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            rgb = np.clip(luma[..., None] + (rgb - luma[..., None]) * saturation, 0, 1)
        if grade is not None:
            rgb = rgb * np.array(grade, np.float32)
        point = lambda p: (p[0] * h - x0, p[1] * h - y0)
        return Sprite(rgb, a, n, point(base), point(tip))


class Card:
    def __init__(self, rgb, a, n, width, height, origin=(0.5, 0.0)):
        self.rgb, self.a, self.n = rgb, a, n
        self.width, self.height, self.origin = width, height, origin


class Canvas:
    def __init__(self, width, height, ppm, ss=2, origin=(0.5, 0.0)):
        self.w, self.h, self.ppm, self.ss = width, height, ppm, ss
        self.scale = ppm * ss
        self.W, self.H = width * ss, height * ss
        self.origin = (origin[0] * self.W, (1 - origin[1]) * self.H)
        self.rgb = np.zeros((self.H, self.W, 3), np.float32)
        self.a = np.zeros((self.H, self.W), np.float32)
        self.n = np.zeros((self.H, self.W, 3), np.float32)

    def pixel(self, p):
        return self.origin[0] + p[0] * self.scale, self.origin[1] - p[1] * self.scale

    def stamp(self, sprite, at, angle, length, width=1.0, pitch=0.0, roll=0.0, mirror=False, gain=1.0, tint=(1, 1, 1), shadow=0.45, blur=0.012, flat=0.5):
        s = length * self.scale / sprite.length
        level = int(np.clip(math.floor(math.log2(max(1 / max(s, 1e-6), 1))), 0, len(sprite.levels) - 1))
        data = sprite.levels[level]
        k = data.shape[1] / sprite.levels[0].shape[1]
        s /= k
        d = np.array([math.cos(angle), math.sin(angle)])
        c = np.array([d[1], -d[0]]) * (-1 if mirror else 1)
        along = sprite.along
        across = np.array([-along[1], along[0]])
        sa, sc = s * math.cos(pitch), s * width * math.cos(roll)
        flip = np.array([1, -1])
        M = np.outer(d * flip, along) * sa + np.outer(c * flip, across) * sc
        px, py = self.pixel(at)
        t = np.array([px, py]) - M @ (sprite.base * k)
        h, w = data.shape[:2]
        corners = (M @ np.array([[0, w, 0, w], [0, 0, h, h]], np.float32)) + t[:, None]
        pad = int(3 * blur * self.scale) + 3
        x0, y0 = np.floor(corners.min(1)).astype(int) - pad
        x1, y1 = np.ceil(corners.max(1)).astype(int) + pad
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(self.W, x1), min(self.H, y1)
        if x1 - x0 < 2 or y1 - y0 < 2:
            return
        A = np.hstack([M, (t - np.array([x0, y0]))[:, None]]).astype(np.float32)
        size = (x1 - x0, y1 - y0)
        layer = np.dstack([cv2.warpAffine(data[..., :4], A, size, flags=cv2.INTER_LINEAR), cv2.warpAffine(data[..., 4:], A, size, flags=cv2.INTER_LINEAR)])
        a = np.clip(layer[..., 3], 0, 1)
        na = layer[..., 4] * along[0] - layer[..., 5] * along[1]
        nc = layer[..., 4] * across[0] - layer[..., 5] * across[1]
        nz = layer[..., 6]
        na, nz = na * math.cos(pitch) - nz * math.sin(pitch) * flat, nz * math.cos(pitch) + na * math.sin(pitch)
        nc, nz = nc * math.cos(roll) - nz * math.sin(roll) * flat, nz * math.cos(roll) + nc * math.sin(roll)
        n = np.dstack([na * d[0] + nc * c[0], na * d[1] + nc * c[1], np.maximum(nz, 0.05 * a)])
        roi = np.s_[y0:y1, x0:x1]
        if shadow > 0:
            sigma = blur * self.scale
            dark = cv2.GaussianBlur(a, (0, 0), sigma) if sigma > 0.5 else a
            self.rgb[roi] *= 1 - shadow * dark[..., None]
        keep = (1 - a)[..., None]
        self.rgb[roi] = self.rgb[roi] * keep + layer[..., :3] * gain * np.array(tint, np.float32)
        self.n[roi] = self.n[roi] * keep + n
        self.a[roi] = self.a[roi] * (1 - a) + a

    def stem(self, points, r0, r1, color, color2=None, shadow=0.4, noise=0.15, seed=0):
        pts = np.array([self.pixel(p) for p in points], np.float32)
        seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
        dist = np.concatenate([[0], np.cumsum(seg)])
        total = dist[-1]
        if total < 1:
            return
        rad = max(r0, r1) * self.scale + 3
        x0, y0 = np.maximum(np.floor(pts.min(0) - rad).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(pts.max(0) + rad).astype(int), [self.W, self.H])
        if x1 - x0 < 2 or y1 - y0 < 2:
            return
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32) + 0.5
        best = np.full(xx.shape, 1e9, np.float32)
        side = np.zeros_like(best)
        t = np.zeros_like(best)
        dirx, diry = np.zeros_like(best), np.zeros_like(best)
        for i in range(len(pts) - 1):
            v = pts[i + 1] - pts[i]
            ll = max(float(v @ v), 1e-6)
            u = np.clip(((xx - pts[i][0]) * v[0] + (yy - pts[i][1]) * v[1]) / ll, 0, 1)
            dx, dy = xx - (pts[i][0] + u * v[0]), yy - (pts[i][1] + u * v[1])
            dd = np.sqrt(dx * dx + dy * dy)
            near = dd < best
            best = np.where(near, dd, best)
            nl = math.sqrt(ll)
            side = np.where(near, (dx * -v[1] + dy * v[0]) / nl, side)
            t = np.where(near, (dist[i] + u * seg[i]) / total, t)
            dirx, diry = np.where(near, -v[1] / nl, dirx), np.where(near, v[0] / nl, diry)
        r = (r0 + (r1 - r0) * t) * self.scale
        a = np.clip(r - best + 0.5, 0, 1) * np.clip(r * 2, 0, 1)
        q = np.clip(side / np.maximum(r, 0.5), -1, 1)
        nx, ny, nz = dirx * q, -diry * q, np.sqrt(np.maximum(1 - q * q, 0.02))
        c0 = np.array(color, np.float32)
        c1 = np.array(color2 if color2 is not None else color, np.float32)
        rng = np.random.default_rng(seed)
        grain = cv2.resize(rng.random((max(2, (y1 - y0) // 5), max(2, (x1 - x0) // 5)), np.float32), (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR)
        col = (c0 + (c1 - c0) * t[..., None]) * (1 + noise * (grain - 0.5) * 2)[..., None] * (0.62 + 0.38 * nz)[..., None]
        roi = np.s_[y0:y1, x0:x1]
        if shadow > 0:
            self.rgb[roi] *= 1 - shadow * cv2.GaussianBlur(a, (0, 0), max(1.0, 0.006 * self.scale))[..., None]
        keep = (1 - a)[..., None]
        self.rgb[roi] = self.rgb[roi] * keep + col * a[..., None]
        self.n[roi] = self.n[roi] * keep + np.dstack([nx, ny, nz]) * a[..., None]
        self.a[roi] = self.a[roi] * (1 - a) + a

    def dome(self, strength):
        yy, xx = np.mgrid[0:self.H, 0:self.W].astype(np.float32)
        x = (xx / self.W * 2 - 1) * strength
        y = (1 - yy / self.H * 2) * strength
        self.n[..., 0] += x * self.a
        self.n[..., 1] += y * self.a

    def volume(self, radius, strength):
        h = cv2.GaussianBlur(self.a, (0, 0), radius * self.scale)
        gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) * self.scale * radius * 0.25
        gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) * self.scale * radius * 0.25
        self.n[..., 0] -= gx * strength * self.a
        self.n[..., 1] += gy * strength * self.a

    def fit(self, margin=0.985):
        ys, xs = np.nonzero(self.a > 0.04)
        ox, oy = self.origin
        limits = [(ox, ox - xs.min()), (self.W - ox, xs.max() - ox), (oy, oy - ys.min()), (self.H - oy, ys.max() - oy)]
        k = min([1.0] + [room * margin / extent for room, extent in limits if extent > room * margin and room > 0.03 * self.H])
        if k < 1:
            M = np.array([[k, 0, ox * (1 - k)], [0, k, oy * (1 - k)]], np.float32)
            warp = lambda im: cv2.warpAffine(cv2.GaussianBlur(im, (0, 0), 0.45 / k), M, (self.W, self.H), flags=cv2.INTER_LINEAR)
            self.rgb, self.a, self.n = warp(self.rgb), warp(self.a), warp(self.n)
        return k

    def finish(self):
        k = self.fit()
        size = (self.w, self.h)
        rgb = cv2.resize(self.rgb, size, interpolation=cv2.INTER_AREA)
        a = cv2.resize(self.a, size, interpolation=cv2.INTER_AREA)
        n = cv2.resize(self.n, size, interpolation=cv2.INTER_AREA)
        rgb = rgb / np.maximum(a, 1e-4)[..., None]
        n = unit(n / np.maximum(a, 1e-4)[..., None] + np.array([0, 0, 1e-3], np.float32))
        return Card(rgb, np.clip(a, 0, 1), n, self.w / (self.ppm * k), self.h / (self.ppm * k), (self.origin[0] / self.W, 1 - self.origin[1] / self.H))


def splat(points, normals, colors, size, ppm, ss=2, center=(0, 0), fill=2):
    W = H = size * ss
    x = (points[:, 0] - center[0]) * ppm * ss + W / 2
    y = H / 2 - (points[:, 1] - center[1]) * ppm * ss
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    ok = (xi >= 0) & (yi >= 0) & (xi < W) & (yi < H)
    xi, yi, z = xi[ok], yi[ok], points[ok, 2]
    n, c = normals[ok], colors[ok]
    n = np.where(n[:, 2:3] < 0, -n, n)
    order = np.argsort(z, kind='stable')
    cell = (yi * W + xi)[order]
    depth = np.full(W * H, -1e9, np.float32)
    rgb = np.zeros((W * H, 3), np.float32)
    nor = np.zeros((W * H, 3), np.float32)
    depth[cell], rgb[cell], nor[cell] = z[order], c[order], n[order]
    depth, rgb, nor = depth.reshape(H, W), rgb.reshape(H, W, 3), nor.reshape(H, W, 3)
    for _ in range(fill):
        hole = depth < -1e8
        near = cv2.dilate(depth, np.ones((3, 3), np.uint8))
        count = cv2.boxFilter((~hole).astype(np.float32), -1, (3, 3), normalize=False)
        want = hole & (count >= 5)
        w = np.maximum(count, 1)[..., None]
        rgb = np.where(want[..., None], cv2.boxFilter(rgb * ~hole[..., None], -1, (3, 3), normalize=False) / w, rgb)
        nor = np.where(want[..., None], cv2.boxFilter(nor * ~hole[..., None], -1, (3, 3), normalize=False) / w, nor)
        depth = np.where(want, near, depth)
    a = (depth > -1e8).astype(np.float32)
    top = np.where(a > 0, depth, 0)
    occ = np.zeros_like(a)
    for radius in (3, 7, 15):
        occ += np.clip(cv2.GaussianBlur(top * a, (0, 0), radius) / np.maximum(cv2.GaussianBlur(a, (0, 0), radius), 1e-3) - top, 0, None) * ppm / radius
    shade = 1 / (1 + 0.55 * occ)
    rgb = rgb * shade[..., None]
    small = lambda im: cv2.resize(im, (size, size), interpolation=cv2.INTER_AREA)
    sa = small(a)
    srgb_ = small(rgb * a[..., None]) / np.maximum(sa, 1e-4)[..., None]
    sn = unit(small(nor * a[..., None]) / np.maximum(sa, 1e-4)[..., None] + np.array([0, 0, 1e-3], np.float32))
    return fill_edges(srgb_, sa, 0.6), sa, sn


def preview(path, cards, bg=(0.55, 0.62, 0.7), height=1024, normals=False, scale=1.0):
    tiles = []
    for card in cards:
        if normals:
            im = (card.n * 0.5 + 0.5) * (card.a[..., None] > 0.3)
        else:
            im = srgb(card.rgb * card.a[..., None] + np.array(bg, np.float32) * (1 - card.a[..., None]))
        im = (im * 255).astype(np.uint8)
        tiles.append(np.vstack([im, np.full((max(0, height - im.shape[0]), im.shape[1], 3), 40, np.uint8)])[:height])
    im = np.hstack(tiles)
    if scale != 1:
        im = cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    cv2.imwrite(path, cv2.cvtColor(im, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])
