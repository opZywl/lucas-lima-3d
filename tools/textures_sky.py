import inspect
import io
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator

from textures_common import PUBLIC, ROOT, digest, fresh, pool, remember
from textures_field import fbm, luminance, mix, rng, smoothstep
from textures_skyfetch import grab, radiance

WIDTH, HEIGHT = 4096, 2048
LIMIT = 880 * 1024
TARGET = os.path.join(PUBLIC, 'sky')
TABLE = os.path.join(ROOT, 'shared', 'skies.json')
ELEVATION = 90 - (np.arange(HEIGHT, dtype=np.float32) + 0.5) * 180 / HEIGHT
AZIMUTH = ((np.arange(WIDTH, dtype=np.float32) + 0.5) / WIDTH - 0.25) * 360


def turned(image, column, azimuth):
    return np.roll(image, round((azimuth / 360 + 0.25) * WIDTH - column), 1)


def bent(image, knots):
    curve = PchipInterpolator(*zip(*knots))
    rows = (90 - curve(np.clip(ELEVATION, knots[0][0], 90))) * HEIGHT / 180 - 0.5
    x, y = np.meshgrid(np.arange(WIDTH, dtype=np.float32), rows.astype(np.float32))
    return cv2.remap(image, x, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, None)


def ring_blur(ring, sigma):
    spectrum = np.fft.rfft(ring, axis=0)
    f = np.arange(len(spectrum)) / len(ring)
    return np.fft.irfft(spectrum * np.exp(-2 * (np.pi * sigma * f) ** 2)[:, None], len(ring), 0).astype(np.float32)


def grounded(image, start, soft, dim=0.5, spread=2.4):
    band = (ELEVATION > start) & (ELEVATION < start + soft)
    ring = image[band].mean(0)
    sigmas = np.geomspace(5, WIDTH / 6, 11)
    rings = np.stack([ring_blur(ring, sigma) for sigma in sigmas])
    out = image.copy()
    for row in np.where(ELEVATION < start + soft)[0]:
        below = max(start - ELEVATION[row], 0)
        drop = below / (start + 90)
        wanted = np.clip(below * spread * WIDTH / 360, sigmas[0], sigmas[-1])
        place = np.log(wanted / sigmas[0]) / np.log(sigmas[-1] / sigmas[0]) * (len(sigmas) - 1)
        low = min(int(place), len(sigmas) - 2)
        fill = mix(rings[low], rings[low + 1], place - low) * (1 - dim * drop ** 0.7)
        out[row] = mix(image[row], fill, float(smoothstep(start + soft, start, ELEVATION[row])))
    return out


def healed(image, azimuth, elevation, radius, away=(-52, 6)):
    x, y = round(((azimuth / 360 + 0.25) % 1) * WIDTH), round((90 - elevation) * HEIGHT / 180)
    size, reach = round(radius * WIDTH / 360), round(radius * WIDTH / 360 * 1.7)
    window = np.s_[y - reach:y + reach, x - reach:x + reach]
    v, u = np.mgrid[-reach:reach, -reach:reach]
    far = np.hypot(u, v)
    inside = (far < size)[..., None]
    fill = image[window].copy()
    fill = np.where(inside, np.median(fill[(far > size) & (far < size * 1.3)], 0), fill)
    for _ in range(1500):
        fill = np.where(inside, cv2.blur(fill, (3, 3), borderType=cv2.BORDER_REPLICATE), fill)
    spare = image[y - reach + away[1]:y + reach + away[1], x - reach + away[0]:x + reach + away[0]]
    grain = spare - cv2.GaussianBlur(spare, (0, 0), 4)
    out = image.copy()
    out[window] = mix(image[window], fill + grain, smoothstep(size, size * 0.8, far.astype(np.float32))[..., None])
    return out


def soft_limit(image, knee, limit, weights_of=None):
    light = luminance(image) if weights_of is None else image @ weights_of
    over = np.maximum(light - knee, 0)
    kept = np.where(light > knee, knee + (limit - knee) * (1 - np.exp(-over / (limit - knee))), light)
    return image * (kept / np.maximum(light, 1e-6))[..., None]


def saturated(image, amount):
    grey = luminance(image)[..., None]
    return np.clip(grey + (image - grey) * amount, 0, None)


def angle_to(azimuth, elevation):
    a, e = np.radians(AZIMUTH - azimuth)[None], np.radians(ELEVATION)[:, None]
    s = np.radians(elevation)
    return np.degrees(np.arccos(np.clip(np.sin(e) * np.sin(s) + np.cos(e) * np.cos(s) * np.cos(a), -1, 1))).astype(np.float32)


def overhead(field, size, turn=0.0, stretch=1.0):
    a, e = np.radians(AZIMUTH + turn)[None], np.radians(np.clip(ELEVATION, 3, 90))[:, None]
    reach = np.cos(e) / np.sin(e)
    side = field.shape[0]
    u = (np.sin(a) * reach * side / size) % side
    v = (-np.cos(a) * reach * side / size * stretch) % side
    padded = np.pad(field, 2, mode='wrap')
    return cv2.remap(padded, (u + 2).astype(np.float32), (v + 2).astype(np.float32), cv2.INTER_LINEAR)


def lucas():
    image = radiance('aarfontein_night') @ np.array([0.30, 0.45, 0.25], np.float32)
    image = turned(image, 0.60 * WIDTH, 345)
    image = bent(image[..., None], ((0, 2.6), (12, 13), (90, 90)))
    image = image[..., 0] if image.ndim == 3 else image
    quiet = image
    for _ in range(3):
        local = cv2.GaussianBlur(quiet, (0, 0), 7, borderType=cv2.BORDER_REPLICATE)
        quiet = np.minimum(quiet, local * 1.12)
    wide = np.concatenate([quiet[:, -64:], quiet, quiet[:, :64]], 1)
    haze = cv2.GaussianBlur(wide, (0, 0), 6, borderType=cv2.BORDER_REPLICATE)[:, 64:-64]
    broad = cv2.GaussianBlur(np.concatenate([haze[:, -900:], haze, haze[:, :900]], 1), (0, 0), 220, borderType=cv2.BORDER_REPLICATE)[:, 900:-900]
    river = np.clip(haze / broad - 0.94, 0, 0.9) * smoothstep(2, 16, ELEVATION)[:, None]
    river *= (1 - np.exp(-(angle_to(1.2, 50.3) / 6.5) ** 2)) * (1 - np.exp(-(angle_to(30.6, 47) / 4) ** 2))
    points = image - haze
    grain = np.median(np.abs(points[200:900])) * 1.48
    stars = np.clip(points - grain * 2.4, 0, None) * smoothstep(1.5, 9, ELEVATION)[:, None]
    zenith = np.median(haze[ELEVATION > 60])
    height = np.clip(ELEVATION, 0, 90)[:, None]
    veil = 0.0068 + 0.0052 * np.exp(-height / 7) + 0.0026 * np.exp(-height / 26) + 0.028 * river ** 1.2
    moon = angle_to(140, 38)
    glow = 0.030 * np.exp(-(moon / 3.4) ** 2) + 0.017 * np.exp(-moon / 8) + 0.0042 * np.exp(-moon / 30)
    warp = fbm(1024, 3, 4, 911)
    y, x = np.mgrid[0:1024, 0:1024].astype(np.float32)
    swirl = lambda field, amount: cv2.remap(np.pad(field, 192, mode='wrap'), x + 192 + warp * amount, y + 192 + np.roll(warp, 333, 0) * amount, cv2.INTER_LINEAR)
    body = overhead(swirl(fbm(1024, 4, 7, 921, 0.52), 170), 6.4, 70, 1.15)
    fibre = overhead(swirl(fbm(1024, 22, 5, 922, 0.55), 120), 5.0, 62, 1.6)
    cover = smoothstep(-0.12, 0.62, body + fibre * 0.22) * smoothstep(4, 20, ELEVATION)[:, None]
    lit = 0.0022 + 0.034 * np.exp(-moon / 8.5) + 0.0085 * np.exp(-moon / 30)
    sky = veil * (1 - 0.25 * cover) + glow * (1 - 0.35 * cover) + cover ** 1.3 * lit
    shine = stars * (0.0072 / zenith) * 2.6 * (1 - 0.75 * cover) * (1 - 0.8 * np.exp(-moon / 10))
    sky = sky + soft_limit(shine[..., None], 0.35, 1.8, np.ones(1, np.float32))[..., 0]
    return grounded(np.repeat(sky[..., None], 3, 2), 0.0, 1.2, 0.35)


def natal():
    image = radiance('qwantani_dusk_2_puresky')
    image = turned(image, 2470, 250)
    image = bent(image, ((0, 5.4), (4, 11.0), (14, 21), (45, 50), (90, 90)))
    high = smoothstep(4, 58, ELEVATION)[:, None, None]
    glow = np.exp(-angle_to(250, 4) / 34)[..., None]
    cold = np.array([0.52, 0.80, 1.16], np.float32)
    rosy = np.array([1.08, 0.86, 1.14], np.float32)
    grade = mix(mix(np.array([0.86, 0.88, 1.08], np.float32), rosy, np.clip(glow * 1.5, 0, 1)), cold, np.clip(high - glow * 0.35, 0, 1))
    image = saturated(image * grade, 1.12) * 0.15
    fade = mix(1.0, 0.7, smoothstep(10, 80, ELEVATION))[:, None, None]
    belt = np.exp(-((ELEVATION - 10) / 6.5) ** 2)[:, None, None] * np.array([0.150, 0.064, 0.092], np.float32) * (1 - np.clip(glow * 1.4, 0, 1))
    shadow = 1 - 0.16 * np.exp(-(np.clip(ELEVATION - 1.5, -40, 90) / 4.5) ** 2)[:, None, None] * (1 - np.clip(glow * 1.6, 0, 1))
    blush = 1 + (np.array([0.92, 0.94, 1.34], np.float32) - 1) * np.exp(-np.clip(ELEVATION, 0, 90) / 5)[:, None, None] * np.clip(glow * 1.3, 0, 1)
    return grounded(soft_limit((image * fade + belt) * shadow * blush, 0.32, 0.86), 0.0, 1.4, 0.5)


def praia():
    image = radiance('kloofendal_48d_partly_cloudy_puresky')
    image = turned(image, 2437, 215)
    image = healed(bent(image, ((0, 4.3), (10, 11.6), (50, 47.9), (90, 90))), 232.6, 25.2, 2.7)
    blue = smoothstep(1.12, 1.75, image[..., 2] / np.maximum(image[..., 0], 1e-4))[..., None]
    deep = image * np.array([0.66, 1.06, 1.14], np.float32)
    white = image * np.array([1.05, 1.09, 1.08], np.float32)
    image = mix(white, saturated(deep, 1.18), blue) * 1.12
    haze = np.exp(-np.clip(ELEVATION, 0, 90) / 3.4)[:, None, None]
    image = mix(image, np.array([0.74, 0.96, 1.12], np.float32), haze * 0.66)
    return grounded(soft_limit(image, 1.9, 5.0), 0.0, 0.5, 0.45)


def serra():
    image = radiance('evening_road_01_puresky')
    image = turned(image, 2590, 95)
    image = bent(image, ((0, 4.2), (16, 14.6), (45, 42), (90, 90)))
    sun = angle_to(95, 16)
    warm = np.exp(-sun / 42)[..., None]
    grey = 1 - smoothstep(1.1, 1.8, image[..., 2] / np.maximum(image[..., 0], 1e-4))[..., None]
    gold = np.array([1.36, 0.90, 0.46], np.float32)
    soft = np.array([1.15, 0.97, 0.76], np.float32)
    graded = image * mix(np.array([0.94, 0.97, 0.97], np.float32), mix(soft, gold, np.clip(warm * 1.5, 0, 1)), np.clip(grey * 0.85 + warm * 0.5, 0, 1))
    image = saturated(graded, 1.08) * 0.46
    light = luminance(image)
    middle = float(np.median(light[ELEVATION > 5]))
    image = image * ((np.maximum(light, 1e-4) / middle) ** 0.3)[..., None]
    haze = np.exp(-np.clip(ELEVATION, 0, 90) / 4.2)[:, None, None]
    veil = mix(np.array([0.50, 0.46, 0.42], np.float32), np.array([1.62, 0.96, 0.46], np.float32), np.clip(warm * 1.25, 0, 1))
    image = mix(image, veil, haze * 0.55)
    return grounded(soft_limit(image, 1.0, 3.0), 0.0, 0.8, 0.5)


SKIES = {
    'lucas': dict(make=lucas, scale=8.0, sun=(140, 38, (0.72, 0.80, 1.0), 0.34)),
    'natal': dict(make=natal, scale=2.2, sun=(250, 4, (1.0, 0.52, 0.34), 0.62)),
    'praia': dict(make=praia, scale=0.9, sun=(215, 50, (1.0, 0.93, 0.80), 4.3)),
    'serra': dict(make=serra, scale=0.9, sun=(95, 16, (1.0, 0.66, 0.36), 3.5))
}
SOURCES = {'lucas': 'aarfontein_night', 'natal': 'qwantani_dusk_2_puresky', 'praia': 'kloofendal_48d_partly_cloudy_puresky', 'serra': 'evening_road_01_puresky'}
SHARED = (turned, bent, ring_blur, grounded, healed, soft_limit, saturated, angle_to, overhead)


def encoded(image, scale, seed):
    level = image * scale
    value = (level / (1 + level)) ** (1 / 2.2) * 255
    random = rng(seed)
    value += (random.random(value.shape[:2], np.float32) - random.random(value.shape[:2], np.float32))[..., None] * 0.5
    return np.clip(np.round(value), 0, 255).astype(np.uint8)


def compressed(pixels):
    picture = Image.fromarray(pixels)
    low, high, best = 40, 100, None
    while low <= high:
        quality = (low + high) // 2
        buffer = io.BytesIO()
        picture.save(buffer, 'WEBP', quality=quality, method=5)
        if buffer.tell() <= LIMIT:
            best, low = (quality, buffer.getvalue()), quality + 1
        else:
            high = quality - 1
    return best


def weights():
    return np.cos(np.radians(ELEVATION))


def summary(image):
    area = weights()
    up = ELEVATION > 0
    average = lambda rows, extra=1.0: ((image[rows].mean(1) * (area[rows] * extra)[:, None]).sum(0) / (area[rows] * extra).sum())
    rounded = lambda color: [round(float(v), 5) for v in color]
    return dict(
        zenith=rounded(average(ELEVATION > 60)),
        horizon=rounded(average((ELEVATION > 0) & (ELEVATION < 8))),
        ambient=rounded(average(up, np.sin(np.radians(ELEVATION[up]))))
    )


def build(name):
    spec = SKIES[name]
    output, note = os.path.join(TARGET, f'{name}.webp'), os.path.join(ROOT, 'assets-src', 'sky', f'{name}.json')
    stamp = digest(name, spec['scale'], spec['sun'], *[inspect.getsource(part) for part in (spec['make'], encoded, compressed, summary, *SHARED)])
    if fresh(output, stamp) and os.path.exists(note):
        return name, False
    image = spec['make']().astype(np.float32)
    quality, data = compressed(encoded(image, spec['scale'], 77))
    os.makedirs(TARGET, exist_ok=True)
    partial = f'{output}.{os.getpid()}.part'
    with open(partial, 'wb') as out:
        out.write(data)
    os.replace(partial, output)
    azimuth, elevation, color, intensity = spec['sun']
    row = dict(scale=spec['scale'], sun=dict(azimuth=azimuth, elevation=elevation, color=list(color), intensity=intensity), **summary(image))
    with open(note, 'w', encoding='utf8') as out:
        json.dump(row, out)
    remember(output, stamp)
    print(f'{name}: quality {quality}, {len(data) / 1024:.0f} KB', flush=True)
    return name, True


def describe():
    rows = []
    for name in SKIES:
        with open(os.path.join(ROOT, 'assets-src', 'sky', f'{name}.json'), encoding='utf8') as source:
            row = json.load(source)
        body = ',\n'.join(f'    {json.dumps(key)}: {json.dumps(value)}' for key, value in row.items())
        rows.append(f'  {json.dumps(name)}: {{\n{body}\n  }}')
    text = '{\n' + ',\n'.join(rows) + '\n}\n'
    json.loads(text)
    partial = f'{TABLE}.part'
    with open(partial, 'w', encoding='utf8', newline='\n') as out:
        out.write(text)
    os.replace(partial, TABLE)


def run(names=None):
    chosen = [name for name in SKIES if not names or name in names]
    pool(grab, [SOURCES[name] for name in chosen], 4, threads=True)
    done = [name for name, changed in pool(build, chosen, 2) if changed]
    if all(os.path.exists(os.path.join(ROOT, 'assets-src', 'sky', f'{name}.json')) for name in SKIES):
        describe()
    print(f'skies {len(done)}: {" ".join(done)}', flush=True)


if __name__ == '__main__':
    run(sys.argv[1:])
