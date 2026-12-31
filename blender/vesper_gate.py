from vesper_walls import *


def gate_arch(half, spring, top, n=8):
    r = half * 1.5
    x = np.linspace(-half, 0, n)
    y = np.sqrt(np.maximum(0, r * r - (r - (x + half)) ** 2))
    y = spring + y / y[-1] * (top - spring)
    return np.vstack([np.stack([x, y], 1), np.stack([-x[-2::-1], y[-2::-1]], 1)])


def gatehouse(k):
    c = Clay(31)
    gx, gz = GATE_AT
    y0 = 30.5
    half, spring, top = 3.45, 4.1, 7.9
    wide, tall, deep = 8.2, 13.4, 3.9
    arch_ = gate_arch(half, spring, top)
    with c.at(gx, y0, gz, GATE_YAW):
        for z, out in ((deep, 1), (-deep, -1)):
            up = lambda pts, zz: np.c_[pts, np.full(len(pts), zz)]
            grid = np.stack([up(arch_, z), up(np.c_[arch_[:, 0], lerp(arch_[:, 1], tall, 0.5)], z), up(np.c_[arch_[:, 0], np.full(len(arch_), tall)], z)])
            c.sheet(grid, CREAMY, (0, 0, out))
            for s in (-1, 1):
                xs = np.array([half, (half + wide) / 2, wide]) * s
                c.sheet(np.stack([np.stack([xs, np.full(3, y), np.full(3, z)], 1) for y in (-1.5, 1.2, spring)]), RUBBLE, (0, 0, out))
                c.sheet(np.stack([np.stack([xs, np.full(3, y), np.full(3, z)], 1) for y in (spring, 6.6, 9.8, tall)]), CREAMY, (0, 0, out))
            path = np.vstack([[(-half, -0.6)], arch_, [(half, -0.6)]])
            c.rail(np.c_[path + unit(np.gradient(path, axis=0)) @ np.array([[0, 1], [-1, 0]]) * 0.3, np.full(len(path), z + out * 0.12)], 0.95, 0.5, TRIM, (0, 0, 1), 0.12, caps=(False, False))
            c.rail([(-wide, 9.0, z + out * 0.1), (0, 9.0, z + out * 0.1), (wide, 9.0, z + out * 0.1)], 0.5, 0.42, TRIM, (0, 0, 1), 0.1)
            solid_star(c, (0, top + 0.55, z + out * 0.42), 1.0, STAR, 0.34)
        z = np.linspace(-deep, deep, 5)
        line = np.vstack([[(-half, -0.6)], [(-half, 2.0)], arch_, [(half, 2.0)], [(half, -0.6)]])
        c.sheet(np.stack([np.c_[line, np.full(len(line), v)] for v in z]), BLOCK, (1, 0, 0))
        for q in range(9):
            x = lerp(-half + 0.35, half - 0.35, q / 8)
            level = np.interp(x, arch_[:, 0], arch_[:, 1])
            c.tube([(x, level + 0.3, 2.3), (x, min(level - 0.25, 6.6), 2.3)], [0.11, 0.11], TIMBER, 5, caps=(False, False))
            with c.at(x, min(level - 0.25, 6.6) - 0.62, 2.3):
                c.lathe([(0.001, 0.0), (0.2, 0.5), (0.1, 0.66)], BRASS, 5)
        for s in (-1, 1):
            c.rail([(s * wide * 0.98, tall - 0.1, -deep), (s * wide * 0.98, tall - 0.1, deep)], 0.4, 0.4, TRIM, (0, 1, 0), 0.1)
        slope, drop = roof(c, 13.6, -deep - 0.2, deep + 0.2, tall - 0.4, 8.6)
        for z in (-1.6, 1.9):
            k.point('perch', tuple(c.world((0, float(slope.p[0][1]) + float(drop(z)) + 0.5, z))), GATE_YAW + (math.pi if z < 0 else 0.0), kind='owl')
        clock(c, (0, 10.9, deep + 0.05))
        dial = c.world((0, 10.9, deep + 0.32))
    k.clay(c, 'porta:corpo')
    c = Clay(32)
    a = towards(*GATE_AT)
    made = []
    for (x, z), top_, r, rise, way, m, seed in ((GATE_WEST, 46.0, 3.9, 13.0, a - 1.5, TEAL, 35), (GATE_EAST, 49.0, 4.2, 15.5, a + 1.4, SEA, 36)):
        rows = [(15.0, r * 1.5, CLIFF), (22.0, r * 1.26, FOOT), (31.0, r * 1.06, RUBBLE), (36.5, r * 0.97, BLOCK), (top_ - 5.2, r * 0.94, TRIM), (top_ - 4.0, r * 1.1, CREAMY), (top_, r * 1.1, None)]
        t = Tower(x, z, rows, (-0.25, -0.35), 18, 2.4, seed, 1)
        t.body(c)
        for y, tall_, out in ((30.9, 0.55, 0.3), (36.4, 0.45, 0.24), (top_ - 4.1, 0.45, 0.24), (top_ - 0.55, 0.55, 0.28)):
            t.course(c, y, tall_, out)
        t.brackets(c, top_ - 4.1, 11, 1.5, 0.95, 0.55)
        t.stones(c, 16, 22.0, 40.0, BLOCK)
        ringed(c, t, top_ - 3.2, 7, 'arch', 1.0, a, 0.0)
        climb(c, t, 32.6, top_ - 8, a - 0.7, 3.2, 0.7, ('arch', 'round', 'slit'), 0.95)
        climb(c, t, 25.0, 30.0, a + 0.3, 3.6, 0.8, ('arch',), 0.9)
        cx, cz = t.middle(top_)
        h = Hat((cx, top_, cz), r * 1.12, rise, way, LOP if seed == 36 else HOOK, 0.8, 0.42, 1.0, 0.24, ((0.4, 0.05, 0.11),), 18, 16, m, 0.28, seed, 0.13)
        h.build(c)
        h.band(c, 0.15, 0.06)
        h.sky(c, 11, (0.75, 1.25), (0.22, 0.72))
        solid(k, t, (11.5, 27.0), (27.0, 47.0))
        made.append((t, h))
    k.clay(c, 'porta:torres')
    cy, sy = math.cos(GATE_YAW), math.sin(GATE_YAW)
    spot = lambda x, z: (gx + x * cy + z * sy, gz - x * sy + z * cy)
    for s in (-1, 1):
        px, pz = spot(s * 5.1, 0)
        k.collider('box', (px, 36.0, pz), half=(1.6, 8.0, 3.9), yaw=GATE_YAW)
        lx, lz = spot(s * 4.3, 5.2)
        k.lamp((lx, 34.2, lz), LAMPLIGHT, 260, 0.4)
        lx, lz = spot(s * 2.6, 0)
        k.lamp((lx, 36.2, lz), LAMPLIGHT, 120, 0.4)
    px, pz = spot(0, 0)
    k.collider('box', (px, 41.6, pz), half=(3.6, 2.6, 3.9), yaw=GATE_YAW)
    hands(k)
    for name, seconds in (('hora', 43200), ('minuto', 3600)):
        k.mover(f'relogio_{name}', [f'ponteiro_{name}'], 'turn', at=rounded(dial), yaw=round(GATE_YAW, 4), axis='z', seconds=seconds, clock=True)
    for s in (-1, 1):
        at = np.array((gx, y0, gz)) + turn(GATE_YAW) @ np.array((s * 5.55, 8.5, 4.6))
        k.point('flag', at, GATE_YAW, width=1.5, height=5.4, color='#1f7d8c' if s < 0 else '#f6e7c8', style='banner', emblem='dot')
    return made


def hands(k):
    for name, reach, wide, z in (('hora', 1.12, 0.3, 0.03), ('minuto', 1.72, 0.2, 0.12)):
        c = Clay(33)
        c.rail([(0, -0.36, z), (0, 0.1, z), (0, reach * 0.62, z), (0, reach * 0.76, z), (0, reach, z)], [wide * 1.1, wide, wide * 0.8, wide * 2.0, 0.05], 0.07, NIGHT, (0, 0, 1), 0.02)
        c.disc(0.24, (0, 0, z + 0.06), BRASS, 10)
        k.proto(f'ponteiro_{name}', c, shadow=False)


def clock(c, at, r=2.15):
    with c.at(*at):
        c.disc(r, (0, 0, 0.12), 'window_white', 28)
        torus(c, (0, 0, 0.12), r + 0.12, 0.3, BRASS, 28, 7)
        for q in range(12):
            a = q * TAU / 12
            long = 0.52 if q % 3 == 0 else 0.3
            u = np.array((math.sin(a), math.cos(a), 0))
            v = np.array((u[1], -u[0], 0)) * (0.11 if q % 3 == 0 else 0.07)
            p, q_ = u * (r - 0.16) + (0, 0, 0.17), u * (r - 0.16 - long) + (0, 0, 0.17)
            c.face([p - v, p + v, q_ + v, q_ - v], NIGHT, (0, 0, 1))
