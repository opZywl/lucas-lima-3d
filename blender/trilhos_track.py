from trilhos_form import *

GAUGE = 0.78
CROSS = 539.8
BERTH = 548.94
DECK = 27.72
WHISTLES = (150.0, 506.0, 578.0, 672.0)


def bed(c, s0, s1, air, step=3.0):
    n = max(1, int(round((s1 - s0) / step)))
    s = np.linspace(s0, s1, n + 1)
    shape = [(-1.98, -0.24), (-1.3, -0.17), (1.3, -0.17), (1.98, -0.24)] if air else [(-2.7, -0.5), (-1.75, -0.18), (1.75, -0.18), (2.7, -0.5)]
    grid = np.stack([LINE.at(s, u, y) for u, y in shape])
    cloth(c, grid, STONES, (0, 1, 0), uv=np.stack(np.meshgrid(s, [u for u, _ in shape]), 2))


def rails(c, s0, s1, step=2.4):
    n = max(1, int(round((s1 - s0) / step)))
    s = np.linspace(s0, s1, n + 1)
    for side in (-1, 1):
        for shape, out in (([(0.0, -0.16), (0.02, -0.02), (0.05, 0.0)], -1), ([(0.05, 0.0), (0.13, 0.0)], 0), ([(0.13, 0.0), (0.16, -0.02), (0.18, -0.16)], 1)):
            grid = np.stack([LINE.at(s, side * (GAUGE - 0.09 + u), y) for u, y in shape])
            way = LINE.side(s) * side * out + np.array([0, 1.0 if out == 0 else 0.3, 0])
            cloth(c, grid, IRON, np.stack([way] * len(shape)))


def sleepers(c, s0, s1, gap=0.94, skip=()):
    r = random.Random(int(s0) + 7)
    n = int(round((s1 - s0) / gap))
    for i in range(n):
        s = s0 + (i + 0.5) * (s1 - s0) / n
        if any(a < s < b for a, b in skip):
            continue
        long, wide = 1.28 + r.uniform(-0.05, 0.05), 0.21 + r.uniform(-0.02, 0.02)
        turn = r.uniform(-0.03, 0.03)
        box = [(-long, -wide), (long, -wide), (long, wide), (-long, wide)]
        top = np.array([LINE.at(s + a + u * turn, u, -0.12) for u, a in box])
        low = np.array([LINE.at(s + a * 1.15 + u * turn, u * 1.03, -0.27) for u, a in box])
        m = SLEEPER if r.random() < 0.8 else 'planks_brown'
        cloth(c, [top[[0, 1]], top[[3, 2]]], m, (0, 1, 0))
        middle = top.mean(0)
        for k in range(4):
            q = (k + 1) % 4
            cloth(c, [[low[k], low[q]], [top[k], top[q]]], m, low[k] + low[q] - 2 * middle)


def crossing(c, b, half=2.9):
    for u0, u1 in ((-3.9, -1.78), (1.78, 3.9)):
        near, far = (u1, u0) if u0 < 0 else (u0, u1)
        n = 6
        for i in range(n):
            a, z = lerp(near, far, i / n), lerp(near, far, (i + 0.94) / n)
            ya, yz = lerp(-0.005, -0.24, max(0, i - 1) / (n - 1)), lerp(-0.005, -0.24, max(0, i - 0.06) / (n - 1))
            grid = [[LINE.at(CROSS - half, a, ya), LINE.at(CROSS + half, a, ya)], [LINE.at(CROSS - half, z, yz), LINE.at(CROSS + half, z, yz)]]
            cloth(c, grid, 'planks_deck' if i % 3 else 'planks_weathered', (0, 1, 0))
    for u0, u1 in ((-1.76, -0.98), (-0.56, 0.56), (0.98, 1.76)):
        n = max(1, int(round((u1 - u0) / 0.38)))
        for i in range(n):
            a, z = lerp(u0, u1, i / n), lerp(u0, u1, (i + 0.94) / n)
            cloth(c, [[LINE.at(CROSS - half, a, -0.005), LINE.at(CROSS + half, a, -0.005)], [LINE.at(CROSS - half, z, -0.005), LINE.at(CROSS + half, z, -0.005)]], 'planks_deck' if i % 2 else 'planks_weathered', (0, 1, 0))
    yaw = LINE.yaw(CROSS)
    b.collider('box', LINE.at(CROSS, 0, -0.155), half=(1.95, 0.15, half), yaw=yaw, surface='wood')
    for side in (-1, 1):
        tilt = math.atan2(0.235, 2.0)
        b.collider('box', LINE.at(CROSS, side * 2.9, -0.27), half=(1.05, 0.15, half), yaw=yaw, roll=-side * tilt, surface='wood')


def build(b):
    long = LINE.long
    stone, iron, wood = Clay('leito', 1), Clay('trilho', 2), Clay('dormentes', 3)
    air = [(-44.0, 178.6), (256.6, 453.4)]
    land = [(178.6, 256.6), (453.4, long - 44.0)]
    for s0, s1 in air:
        bed(stone, s0, s1, True)
    for s0, s1 in land:
        bed(stone, s0, s1, False)
    rails(iron, -44.0, long - 44.0)
    sleepers(wood, -44.0, long - 44.0, skip=((CROSS - 3, CROSS + 3),))
    planks = Clay('travessia', 4)
    crossing(planks, b)
    for c in (stone, iron, wood):
        b.add(c.object(), slice=0)
        print(c.name, c.triangles(), 'triangulos', flush=True)
    b.add(planks.object(), slice=2.0, floor=True)
    p = LINE.at(CROSS, 0, 0)
    b.point('cross', p, LINE.yaw(CROSS), road='grove', width=4.6)
    for side in (-1, 1):
        s = CROSS + side * 4.1
        at = LINE.at(s, side * 5.0)
        y = b.terrain.height(at[0], at[2])
        way = LINE.way(CROSS) * -side
        yaw = heading(way[0], way[2])
        face = heading(*(LINE.side(CROSS) * side)[[0, 2]])
        b.place('guarda', (at[0], y, at[2]), face + math.pi)
        b.place('braco', (at[0], y, at[2]), yaw)
        b.point('gate', (at[0], y, at[2]), yaw, side=side, face=round(face, 4))
    berth = LINE.at(BERTH, -4.9, 0)
    b.point('stop', (berth[0], DECK, berth[2]), LINE.yaw(BERTH), radius=2.3)
    for s in WHISTLES:
        b.point('whistle', LINE.at(s, 2.4), LINE.yaw(s), s=s)
