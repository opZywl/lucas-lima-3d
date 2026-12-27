import os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blast_clay import *

DEST = os.path.join(kit.OUT, 'progress')
os.makedirs(DEST, exist_ok=True)
CREAM = '#fff1dc'
PLUM = '#4a3f8c'
random.seed(12)


def spun(bm):
    layer = bm.verts.layers.float.get('wick') or bm.verts.layers.float.new('wick')
    for v in bm.verts:
        v[layer] = 1.0
    return bm




def lump(clay, size, color, at, turn=(0, 0, 0), lats=(-90, -60, -32, -6, 20, 46, 70, 90), seg=16, turning=False):
    bm = globe(1.0, list(lats), seg)
    if turning:
        spun(bm)
    clay.add(bm, color, at=at, turn=turn, scale=size, angle=80)


def cone():
    c = Clay('cone')
    c.add(rbox((1.16, 0.12, 1.16), 0.045, 2), '#ff6f2b', at=(0, 0.06, 0), angle=40)
    rows = [(0.47, 0.1), (0.425, 0.15), (0.35, 0.4), (0.365, 0.41), (0.295, 0.62), (0.28, 0.63), (0.225, 0.82), (0.24, 0.83), (0.2, 0.96), (0.185, 0.97), (0.13, 1.14), (0.1, 1.18), (0.045, 1.19), (0.035, 1.13), (0, 1.13)]
    c.add(lathe(rows, 26, paint=lambda j, i: 1 if j in (2, 3, 4, 6, 7, 8) else 0), ['#ff6f2b', '#fff8ee'], angle=34)
    return c


def propeller():
    c = Clay('propeller')
    tones = ['#ff4d57', '#ffd338', '#39a7ff', '#49d982']
    c.add(globe((0.67, 0.55), [0, 11, 24, 38, 52, 66, 79, 90], 32, paint=lambda j, i: (i // 4) % 4), tones, at=(0, 0.06, 0), angle=70)
    for k in range(8):
        a = TAU * k / 8
        seam = [(math.sin(a) * math.cos(t) * 0.675, 0.06 + math.sin(t) * 0.555, math.cos(a) * math.cos(t) * 0.675) for t in np.linspace(0.02, 1.45, 8)]
        c.add(tube(seam, 0.016, 5), CREAM, angle=80)
    c.add(lathe([(0.62, 0.0), (0.69, 0.01), (0.7, 0.07), (0.68, 0.12), (0.63, 0.12)], 32), PLUM, angle=50)
    arc = np.linspace(-1.12, 1.12, 13)
    inner = [(math.sin(a) * 0.6, math.cos(a) * 0.6) for a in arc]
    outer = [(math.sin(a) * 0.78, math.cos(a) * 1.17 + 0.0) for a in arc[::-1]]
    c.add(slab(inner + outer, 0.07, 0.028, 2, side=0), '#ff4d57', at=(0, 0.075, 0), turn=(math.pi / 2 + 0.16, 0, 0), angle=40)
    c.add(lathe([(0.1, 0.58), (0.09, 0.63), (0.04, 0.65), (0.04, 0.8), (0, 0.8)], 12), PLUM, angle=40)
    for side, tone in ((1, '#ffd338'), (-1, '#ff4d57')):
        lump(c, (0.34, 0.032, 0.13), tone, (0.34 * side, 0.83, 0), turn=(0.42 * side, 0, 0), seg=14, turning=True)
    lump(c, (0.085, 0.075, 0.085), '#39a7ff', (0, 0.84, 0), seg=12, turning=True)
    return c


def pot():
    c = Clay('pot')
    rows = [(0, 0.66), (0.4, 0.66), (0.42, 0.635), (0.5, 0.635), (0.575, 0.585), (0.6, 0.48), (0.61, 0.3), (0.615, 0.14), (0.66, 0.12), (0.69, 0.08), (0.68, 0.03), (0.62, 0.0), (0.56, 0.02), (0.55, 0.12), (0, 0.14)]
    c.add(lathe(rows, 32, paint=lambda j, i: 1 if 7 <= j <= 11 else 2 if j > 11 else 0), ['#ff5247', CREAM, '#5a4a92'], angle=36)
    for s in (1, -1):
        loop = [(0.58 * s, 0.38, -0.2), (0.74 * s, 0.4, -0.19), (0.84 * s, 0.41, 0), (0.74 * s, 0.4, 0.19), (0.58 * s, 0.38, 0.2)]
        c.add(tube(curve(loop, 13), 0.052, 9, flat=0.8), CREAM, angle=70)
    noodle = [(-0.28, 0.695, 0.05), (-0.12, 0.695, 0.26), (0.08, 0.7, 0.12), (0.2, 0.7, 0.33), (0.36, 0.66, 0.42), (0.43, 0.5, 0.5), (0.39, 0.33, 0.54), (0.47, 0.2, 0.5), (0.5, 0.06, 0.56)]
    c.add(tube(curve(noodle, 30), 0.036, 7), '#ffdf7e', angle=80)
    other = [(-0.1, 0.7, -0.3), (0.06, 0.7, -0.12), (-0.18, 0.705, -0.02), (-0.36, 0.69, -0.2), (-0.5, 0.6, -0.28), (-0.56, 0.42, -0.3), (-0.53, 0.28, -0.36)]
    c.add(tube(curve(other, 26), 0.036, 7), '#ffdf7e', angle=80)
    c.add(lathe([(0, 0.045), (0.1, 0.045), (0.125, 0.02), (0.125, -0.02), (0.1, -0.045), (0, -0.045)], 14), '#ff9a2e', at=(0.18, 0.7, -0.24), turn=(0.12, 0, 0.1), angle=40)
    for x, z in ((-0.3, 0.3), (0.34, 0.06), (0.02, -0.42)):
        lump(c, (0.058, 0.055, 0.058), '#6fd35c', (x, 0.7, z), seg=10, lats=(-90, -45, 0, 45, 90))
    return c


def scholar():
    c = Clay('scholar')
    c.add(lathe([(0.5, 0.0), (0.56, 0.02), (0.575, 0.12), (0.55, 0.32), (0.42, 0.39), (0, 0.39)], 28, lift=lambda j, i: 0.0), '#3f3580', angle=40)
    c.add(lathe([(0.545, 0.0), (0.585, 0.005), (0.59, 0.075), (0.56, 0.09)], 28), '#ffc83a', angle=50)
    c.add(rbox((1.42, 0.08, 1.42), 0.035, 2), PLUM, at=(0, 0.44, 0), turn=(0, math.pi / 4, 0), angle=40)
    c.add(rbox((1.2, 0.03, 1.2), 0.012, 1), '#5b4ea6', at=(0, 0.478, 0), turn=(0, math.pi / 4, 0), angle=40)
    lump(c, (0.075, 0.05, 0.075), '#ffc83a', (0, 0.5, 0), seg=12)
    rope = [(0, 0.52, 0), (-0.3, 0.515, 0.06), (-0.62, 0.515, -0.03), (-0.93, 0.5, 0.0), (-1.03, 0.42, 0.0), (-1.04, 0.26, 0.0)]
    c.add(tube(curve(rope, 18), 0.026, 7), '#ffc83a', angle=80)
    tail = [(0, 0.12), (0.055, 0.11), (0.07, 0.07), (0.05, 0.03), (0.06, 0.0), (0.095, -0.12), (0.1, -0.2), (0, -0.19)]
    c.add(lathe(tail, 14, swell=lambda j, i: 0.012 * (i % 2) if j >= 4 else 0, paint=lambda j, i: 1 if j == 2 else 0), ['#ffc83a', '#ff5247'], at=(-1.04, 0.2, 0), angle=50)
    return c


def beanie():
    c = Clay('beanie')
    tones = ['#ff5c6c', CREAM, '#2fb9a8']
    rings = [0, 0, 1, 2, 2, 1, 0, 0, 0]

    def knit(j, i):
        if j == 2:
            return 1 if i % 4 < 2 else 0
        if j == 5:
            return 1 if i % 4 < 2 else 2
        return rings[j]

    c.add(globe((0.66, 0.66), [0, 9, 19, 29, 40, 51, 62, 73, 82, 90], 40, paint=knit), tones, at=(0, 0.2, 0), angle=75)
    band = [(0.6, 0.0), (0.68, 0.015), (0.715, 0.07), (0.72, 0.17), (0.7, 0.25), (0.65, 0.27)]
    c.add(lathe(band, 48, swell=lambda j, i: 0.03 * (i % 2)), CREAM, angle=30)
    ball = globe(0.23, [-90, -66, -44, -22, 0, 22, 44, 66, 90], 14)
    for v in ball.verts:
        v.co *= 1 + random.uniform(-0.1, 0.15)
    c.add(ball, CREAM, at=(0.02, 0.98, 0), angle=18)
    return c


def straw():
    c = Clay('straw')
    tones = ['#ffd66b', '#f0b244']
    weave = lambda j, i: (i // 2 + j) % 2
    brim = [(0.5, 0.1), (0.6, 0.085), (0.7, 0.075), (0.8, 0.07), (0.9, 0.075), (1.0, 0.085), (1.07, 0.09), (1.075, 0.05), (1.0, 0.035), (0.9, 0.025), (0.8, 0.02), (0.7, 0.025), (0.6, 0.035), (0.5, 0.04)]

    def wave(j, i):
        a = TAU * i / 44
        far = max(0.0, (brim[j][0] - 0.55) / 0.52)
        return far * (0.075 * math.sin(3 * a + 0.6) + 0.12 * math.cos(2 * a))

    c.add(lathe(brim, 44, paint=weave, lift=wave), tones, angle=60)
    crown = [(0.56, 0.06), (0.575, 0.15), (0.57, 0.25), (0.55, 0.35), (0.5, 0.44), (0.4, 0.51), (0.27, 0.54), (0.12, 0.525), (0, 0.51)]
    c.add(lathe(crown, 32, paint=weave), tones, angle=60)
    c.add(lathe([(0.56, 0.08), (0.6, 0.09), (0.602, 0.2), (0.565, 0.215)], 32), '#ff4d57', angle=50)
    bow = [(0, 0), (0.1, 0.07), (0.26, 0.12), (0.3, 0.0), (0.26, -0.12), (0.1, -0.07)]
    for turn in (0.35, math.pi - 0.35):
        c.add(slab(bow, 0.05, 0.016, 1, side=0), '#ff4d57', at=(0, 0.15, -0.62), turn=(0, 0, turn), angle=40)
    lump(c, (0.06, 0.06, 0.05), '#ff4d57', (0, 0.15, -0.635), seg=10)
    rise = lambda a: 0.075 * math.sin(-3 * a + 0.6) + 0.12 * math.cos(2 * a)
    for k, a in enumerate((0.4, 1.5, 2.9, 3.7, 5.2)):
        x, z = math.sin(a), math.cos(a)
        c.add(tube([(x * 1.0, 0.07 + rise(a), z * 1.0), (x * 1.13, 0.12 + rise(a), z * 1.1), (x * 1.24, 0.1 + rise(a) + 0.03 * (k % 2), z * 1.24)], [0.018, 0.015, 0.008], 5), tones[k % 2], angle=80)
    return c


def egg():
    c = Clay('egg')
    seg = 48
    edge = lambda a: 1 + 0.13 * math.sin(2 * a + 0.7) + 0.11 * math.sin(3 * a + 2.1) + 0.06 * math.sin(5 * a + 0.3)
    shape = [(0.0, 0.1), (0.24, 0.105), (0.46, 0.1), (0.64, 0.085), (0.75, 0.075), (0.82, 0.045), (0.835, 0.005), (0.79, -0.02), (0.5, -0.02), (0, -0.02)]
    rows = []
    for j, (r, y) in enumerate(shape):
        row = []
        for i in range(seg):
            a = -TAU * i / seg
            k = r * (1 + (edge(a) - 1) * min(1, r / 0.6))
            x, z = math.sin(a) * k * 1.02, math.cos(a) * k * 1.16
            sag = max(0.0, abs(x) - 0.6) ** 1.3 * 0.95
            row.append((x, y - sag, z))
        rows.append(row)
    c.add(grid(rows, paint=lambda j, i: 1 if j == 5 and (i * 7) % 11 < 6 or j == 6 else 0), ['#fffaf0', '#f3bd72'], angle=50)
    c.add(globe((0.33, 0.27), [0, 10, 22, 36, 50, 65, 79, 90], 26), '#ffae1f', at=(0.05, 0.085, -0.03), angle=80)
    c.add(patch(oval(0.11, 0.055, 12), (0.33, 0.27), (-0.45, 0.8, 0.4), 0.006), '#fff0bd', at=(0.05, 0.085, -0.03), angle=80)
    for x, z in ((-0.42, 0.28), (0.44, 0.42), (0.36, -0.42), (-0.35, -0.38), (-0.12, 0.62)):
        lump(c, (0.035, 0.012, 0.035), '#6a5a8c', (x, 0.108, z), seg=7, lats=(-90, 0, 90))
    return c


def duck():
    c = Clay('duck')
    yellow = '#ffd32c'
    body = globe(1.0, [-90, -52, -34, -16, 2, 20, 38, 56, 73, 90], 24)
    for v in body.verts:
        v.co.y = max(v.co.y, -0.72)
        if v.co.z < 0:
            v.co.y += 0.34 * v.co.z * v.co.z
            v.co.x *= 1 - 0.3 * v.co.z * v.co.z
    c.add(body, yellow, at=(0, 0.36, 0), scale=(0.58, 0.5, 0.78), angle=60)
    lump(c, (0.2, 0.1, 0.24), yellow, (0, 0.72, -0.76), turn=(0.75, 0, 0))
    lump(c, (0.4, 0.385, 0.4), yellow, (0, 1.12, 0.3), seg=22, lats=(-90, -66, -42, -18, 6, 30, 52, 72, 90))
    lump(c, (0.2, 0.055, 0.2), '#ff7f2a', (0, 1.07, 0.7), turn=(-0.12, 0, 0))
    lump(c, (0.165, 0.045, 0.16), '#f0641c', (0, 0.99, 0.66), turn=(0.2, 0, 0))
    for s in (1, -1):
        lump(c, (0.1, 0.235, 0.4), '#ffbe14', (0.56 * s, 0.46, -0.1), turn=(-0.35, 0.16 * s, 0.16 * s))
        lump(c, (0.085, 0.11, 0.06), '#fffaf2', (0.2 * s, 1.21, 0.62), turn=(-0.15, 0.42 * s, 0), seg=14)
        lump(c, (0.05, 0.066, 0.04), '#352a55', (0.215 * s, 1.21, 0.668), turn=(-0.15, 0.42 * s, 0), seg=12)
        lump(c, (0.018, 0.02, 0.014), '#ffffff', (0.2 * s + 0.018, 1.238, 0.704), seg=7, lats=(-90, -30, 30, 90))
    for k, (x, h) in enumerate(((0, 0.17), (0.07, 0.13), (-0.07, 0.12))):
        c.add(tube([(x * 0.4, 1.47, 0.26), (x, 1.5 + h * 0.6, 0.22), (x * 1.6, 1.5 + h, 0.3)], [0.045, 0.035, 0.012], 6), yellow, angle=80)
    return c


def cub():
    c = Clay('cub')
    skin, belly, wing, horn, ink = '#ff6aa8', '#ffe0b4', '#ffb02e', '#fff0d8', '#3b2a5c'
    plump = (-90, -62, -38, -16, 4, 24, 44, 66, 90)
    lump(c, (0.47, 0.37, 0.58), skin, (0.1, 0.35, -0.12), turn=(0.06, 0.5, 0), lats=plump, seg=22)
    turn = np.linspace(math.radians(-72), math.radians(150), 18)
    path = [(0.04 + math.cos(a) * 0.66, 0.15 - 0.02 * k / 17, -0.02 + math.sin(a) * 0.62) for k, a in enumerate(turn)]
    root = [(-0.2, 0.3, -0.24), (-0.13, 0.23, -0.44), (0.03, 0.17, -0.575)]
    c.add(tube(root + path, [0.17, 0.2, 0.205] + list(np.linspace(0.2, 0.05, 18)), 12), skin, angle=80)
    x, y, z = path[-1]
    leaf = [(0, -0.05), (0.13, 0.05), (0.15, 0.17), (0, 0.36), (-0.15, 0.17), (-0.13, 0.05)]
    c.add(slab(leaf, 0.05, 0.02, 2, side=0), wing, at=(x + 0.02, y + 0.01, z - 0.06), turn=(-math.pi / 2, 2.5, 0), angle=50)
    lump(c, (0.34, 0.28, 0.33), skin, (-0.14, 0.44, 0.5), turn=(0.12, -0.35, 0.05), lats=plump, seg=20)
    lump(c, (0.21, 0.15, 0.2), skin, (-0.25, 0.36, 0.76), turn=(0.1, -0.35, 0), lats=plump, seg=16)
    lump(c, (0.17, 0.08, 0.17), belly, (-0.25, 0.29, 0.75), turn=(0.06, -0.35, 0), seg=14)
    for s in (1, -1):
        at = lambda u, v, w: (-0.14 + u * math.cos(0.35) - w * math.sin(0.35), 0.44 + v, 0.5 + w * math.cos(0.35) + u * math.sin(0.35))
        lid = [at(s * (0.17 + 0.075 * math.cos(q)), 0.055 + 0.05 * math.sin(q), 0.285 - 0.05 * abs(math.cos(q))) for q in np.linspace(math.pi * 1.08, math.pi * 1.92, 7)]
        c.add(tube(lid, 0.017, 6), ink, angle=80)
        lump(c, (0.022, 0.018, 0.016), ink, at(s * 0.065, -0.05, 0.46), seg=7, lats=(-90, 0, 90))
        curl = [at(s * (0.13 + 0.16 * math.sin(q * 1.2)), 0.2 + 0.34 * q, -0.04 - 0.16 * q * q) for q in np.linspace(0, 1, 9)]
        c.add(tube(curl, [0.062, 0.05, 0.058, 0.044, 0.05, 0.036, 0.04, 0.026, 0.014], 9), horn, angle=60)
        lump(c, (0.15, 0.045, 0.08), wing, at(s * 0.36, 0.1, -0.04), turn=(0.3, -0.35 - s * 0.35, s * 0.5), seg=12)
        hub = Vector((0.1, 0.35, -0.12))
        lie = spin(0, 0.5, 0)
        flank = lambda u, v, lift=1.06: tuple(hub + lie @ Vector((s * 0.47 * math.cos(v) * math.cos(u) * lift, 0.37 * math.sin(v) * lift, -0.58 * math.cos(v) * math.sin(u) * lift)))
        rows = []
        for j in range(9):
            q = j / 8
            hem = 0.02 + 0.17 * abs(math.sin(q * math.pi * 3)) if q < 1 else 0.3
            rows.append([flank(-0.62 + 1.55 * q, 0.92 - 0.25 * q - (0.92 - 0.25 * q - hem) * i / 5, 1.08 - 0.03 * abs(i - 2) / 2) for i in range(6)])
        sheet = grid(rows, loop=False)
        sheet.normal_update()
        if sum(f.normal.dot(f.calc_center_median() - hub) for f in sheet.faces) < 0:
            bmesh.ops.reverse_faces(sheet, faces=sheet.faces)
        c.add(sheet, wing, angle=50)
        for q in (0.0, 1 / 3, 2 / 3, 1.0):
            c.add(tube([flank(-0.62 + 1.55 * q * k, 0.94 - (0.94 - 0.06 - 0.16 * q) * k, 1.12) for k in np.linspace(0, 1, 7)], [0.034, 0.032, 0.03, 0.027, 0.023, 0.018, 0.012], 7), '#ff8a1f', angle=80)
    for k in range(5):
        q = k / 4
        lump(c, (0.045, 0.1 - 0.012 * k, 0.07), wing, (0.02 + 0.2 * q, 0.7 - 0.05 * q * q * 2, 0.18 - 0.62 * q), turn=(-0.4, 0.4, 0), seg=8, lats=(-90, -20, 40, 90))
    return c


HATS = [cone, propeller, pot, scholar, beanie, straw, egg, duck, cub]


def build():
    made = [make().bake(reach=0.7, rays=40, power=0.8, floor=-0.02) for make in HATS]
    write(os.path.join(DEST, 'hats.glb'), made)
    return made


def pictures(made, path, wide=420, tall=315):
    spots = [((k - 1.5) * 3.2, 0, 0) for k in range(4)]
    for part in range(math.ceil(len(made) / 4)):
        show(made[part * 4:part * 4 + 4], os.path.join(DEST, f'row{part}.jpg'), spots, (0, 3.6, 13.0), (0, 0.42, 0), lens=36, size=(wide * 4, tall), samples=36, floor='#8a6fd0', turns=[0.5] * len(made[part * 4:part * 4 + 4]))
        ground = bpy.data.objects.get('box')
        if ground:
            ground.is_shadow_catcher = False
            ground.hide_render = True
        scene = bpy.context.scene
        scene.render.film_transparent = True
        scene.render.image_settings.file_format = 'PNG'
        scene.render.image_settings.color_mode = 'RGBA'
        scene.view_settings.view_transform = 'Standard'
        scene.render.filepath = os.path.join(DEST, f'row{part}.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    made = build()
    if 'shot' in kit.args():
        pictures(made, DEST)
