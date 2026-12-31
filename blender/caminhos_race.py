from caminhos_stops import *

START = 382.0


def rings(b, net, c):
    coast, nw = net['coast'], net['ring_nw']
    order_ = [('coast', START + d) for d in (150, 300, 450, 600, 750, 900, 1040)] + [('ring_nw', s) for s in (64, 262, 392)] + [('coast', s) for s in (84, 262)]
    for i, (name, s) in enumerate(order_):
        road = net[name]
        while road.bridge(s, 6) or any(b.pavement.cut(name, s + d, side) for d in (-7, 0, 7) for side in (-1, 1)) or any(math.hypot(road.xz(s)[0] - x, road.xz(s)[1] - z) < r + road.half(s) + 1.5 for x, z, r in b.busy):
            s += 3
        reach = max(4.5, road.half(s) + 0.8)
        yaw = road.yaw(s)
        o = road.at(s)
        b.point('ring', o, yaw, index=i, width=round(reach * 2, 2), height=4.6)
        for side in (-1, 1):
            p = road.ground(s, side * reach)
            turn = yaw + side * math.pi / 2
            b.place('checkpoint', p, turn)
            q = p + spin(turn, (0, 4.6 - 0.9, -0.62))
            b.place('lantern_road', q, turn, 0.8)
            b.glow(q - np.array([0, 0.5, 0]), '#ffb066', 34)
            b.data['clear'].append(rounded((p[0], p[2], 1.8)))
            b.busy.append((p[0], p[2], 1.0))


def start_arch(b, net, c):
    road = net['coast']
    s = START
    h = road.half(s)
    base = road.basis(s)
    reach = h + 1.7
    o = road.at(s)
    yaw = road.yaw(s)
    with c.at(o, basis=base):
        for sg in (-1, 1):
            x = sg * reach
            foot = float(road.ground(s, x)[1] - o[1])
            for i in range(3):
                c.block((1.7 - i * 0.22, 0.5, 2.0 - i * 0.24), ROCK if i % 2 else MOSS, 0.1, 0.05, (x, foot - 0.2 + i * 0.46, 0), rotation(0.05 * i), scale=2, bottom=False)
            for z in (-0.55, 0.55):
                c.beam((x, foot + 0.9, z * 1.1), (x - sg * 0.12, 7.6, z * 0.62), 0.42, 0.42, TIMBER, 0.07, segments=4, wobble=0.02)
            for y in (2.2, 3.9, 5.5):
                c.beam((x - sg * 0.02, y, -0.72), (x - sg * 0.02, y, 0.72), 0.24, 0.26, TIMBER, 0.04)
            for a, z in ((2.3, 3.8), (4.0, 5.4)):
                c.beam((x, a, -0.48), (x, z, 0.44), 0.11, 0.2, TIMBER, 0.02)
            brace(c, (x - sg * 0.2, 4.6, 0), (x - sg * 2.3, 6.65, 0), 0.34, -0.55, TIMBER, 5, 0.34, up=(-sg, 0.8, 0))
            horn(c, (sg * (reach + 1.45), 7.05, 0), (sg, 0, 0), size=1.25, w=0.44, h=0.5)
            for z in (-0.95, 0.95):
                band(c, (x, 1.5, z * 0.58), (0, 1, 0), 0.44, 0.44, 0.3, ROPE, ridges=3)
        c.beam((-reach - 1.6, 7.05, 0), (reach + 1.6, 7.05, 0), 0.66, 0.6, TIMBER, 0.08, segments=6, wobble=0.015, bow=0.3)
        for z in (-0.52, 0.52):
            c.beam((-reach - 0.7, 7.75, z), (reach + 0.7, 7.75, z), 0.26, 0.3, TIMBER, 0.04, segments=3, wobble=0.015)
        board_ = [(-3.6, -0.62), (3.6, -0.62), (3.95, -0.2), (3.6, 0.62), (0, 0.86), (-3.6, 0.62), (-3.95, -0.2)]
        c.slab(board_, 0.22, 'planks_brown', 0.05, origin=(0, 6.25, 0))
        for sg in (-1, 1):
            c.path_beam([(x * 0.98, 6.25 + y * 0.93, sg * 0.13) for x, y in board_ + board_[:1]], 0.06, 0.1, TIMBER, 0.01, up=(0, 0, 1))
            for i in range(9):
                c.slab([(0, 0), (0.34, 0), (0.34, 0.34), (0, 0.34)], 0.03, 'paint_white' if i % 2 else IRON, 0.004, origin=(-1.53 + i * 0.34, 5.24, sg * 0.05))
        c.beam((-1.7, 5.41, 0), (1.7, 5.41, 0), 0.06, 0.4, TIMBER, 0.01)
        for x in (-1.5, 1.5):
            c.tube([(x, 5.75, 0), (x, 5.6, 0)], 0.03, IRON, 5)
        roof(c, 1.5, 1.35, 2 * reach + 2.4, 5, 0.46, PALE, TIMBER, PALE, rotation(math.pi / 2), (0, 7.85, 0), 21, 1.25, 0.0, 0.28, ridge=0.28)
        for x in (-reach * 0.72, reach * 0.72):
            c.beam((x, 7.62, -1.3), (x, 7.62, 1.3), 0.22, 0.24, TIMBER, 0.03)
    for sg in (-1, 1):
        face = o + base @ np.array([0, 6.22, sg * 0.125])
        b.text('LAP||VOLTA', face, yaw + (math.pi if sg > 0 else 0), 0.95, CREAM, width=6.4, glow=0.5)
        q = road.ground(s, sg * reach) + np.array([0, 3.6, 0])
        b.data['colliders'].append({'shape': 'box', 'at': rounded(q), 'quat': quaternion(base), 'half': [0.6, 3.8, 0.85], 'surface': 'wood'})
        for z in (-1, 1):
            b.hang.append(('lantern_big', o + base @ np.array([sg * (reach - 1.75), 6.6, z * 0.62]), yaw, 0.8))
            b.point('flag', o + base @ np.array([sg * (reach + 0.95), 6.75, z * 0.45]), yaw + (0 if z < 0 else math.pi), width=0.8, height=2.7, color='#7a1f1c' if sg > 0 else '#eab33c', style='banner')
        x, z = road.flat(s, sg * reach)
        b.busy.append((x, z, 2.6))
        b.data['clear'].append(rounded((x, z, 3.4)))
        for k in range(3):
            p = road.ground(s + 3.2 + k * 1.15, sg * (reach + 0.35))
            b.loose('hay', p + np.array([0, 0.02, 0]), road.yaw(s) + (0 if k % 2 else math.pi / 2), group='largada')
    for i in range(int(2 * h / 0.5)):
        for k in range(2):
            u = -h + 0.1 + i * 0.5
            a, z = road.at(s + k * 0.5, u, 0.032), road.at(s + k * 0.5 + 0.5, u, 0.032)
            q, w = road.at(s + k * 0.5, u + 0.5, 0.032), road.at(s + k * 0.5 + 0.5, u + 0.5, 0.032)
            if (i + k) % 2 == 0:
                b.paint.ribbon([a, z], [q, w], 'paint_white')
    b.point('start', o, yaw, width=round(2 * h, 2), height=5.2)


RAMPS = [('coast', 95 + 648, -1, 'earth'), ('coast', 203 + 648, -1, 'timber'), ('coast', 440 + 648, -1, 'earth'), ('east', 128, -1, 'timber'), ('west', 30, 1, 'timber'), ('coast', 284 + 320, 1, 'earth')]


def ramps(b, net, c):
    for i, (name, s, side, kind) in enumerate(RAMPS):
        road = net[name]
        u = side * (road.half(s) + 4.6)
        way = 1
        low, high = road.ground(s - 3.4, u), road.ground(s + 3.4, u)
        d = high - low
        f = unit(np.array([d[0], 0, d[2]]))
        side_ = np.array([-f[2], 0, f[0]])
        base = np.stack([side_, np.array([0, 1.0, 0]), -f], 1)
        long, tall, half = 6.6, 1.3, 1.85
        start = low
        t = net.terrain

        def surface(k, lift=0.0):
            p = start + f * long * k
            y = t.height(p[0], p[2])
            y = lerp(start[1], y, 0.5) if k > 0 else start[1]
            return np.array([p[0], y + tall * (0.42 * k + 0.58 * k * k) + lift, p[2]])
        cuts = (0.0, 0.52, 1.0)
        for a, z in zip(cuts, cuts[1:]):
            solid_box(b, surface(a) - (0 if a else 0) * f, surface(z), half, 0.5, 'wood' if kind == 'timber' else 'dirt', 0.03)
        if kind == 'timber':
            n = 20
            for j in range(n):
                k = (j + 0.5) / n
                q = surface(k, 0.012)
                g = unit(surface(k + 0.02) - surface(k - 0.02))
                board(c, q - side_ * (half + c.rng.uniform(0.0, 0.14)), q + side_ * (half + c.rng.uniform(0.0, 0.14)), long / n - 0.02, 0.09, g, 'planks_red' if j >= n - 2 else DECK, dark=c.rng.uniform(0, 0.25))
            for sg in (-1, 1):
                line = [surface(k, -0.2) + side_ * sg * (half - 0.12) for k in np.linspace(0.05, 1, 6)]
                c.path_beam(line, 0.2, 0.26, TIMBER, 0.03)
                for k in (0.45, 0.72, 0.97):
                    p = surface(k, -0.22) + side_ * sg * (half - 0.12)
                    g = t.height(p[0], p[2])
                    if p[1] - g > 0.2:
                        c.log((p[0] + side_[0] * sg * 0.12, g - 0.4, p[2] + side_[2] * sg * 0.12), p, 0.13, 0.12, 'log_wall', 7)
                a, z = surface(0.97, -0.28) + side_ * sg * (half - 0.12), surface(0.5, 0) + side_ * sg * (half - 0.12)
                z[1] = t.height(z[0], z[2]) + 0.12
                c.beam(a, z, 0.1, 0.16, TIMBER, 0.015)
            p, q = surface(0.97, -0.3) - side_ * half, surface(0.97, -0.3) + side_ * half
            c.beam(p, q, 0.2, 0.22, TIMBER, 0.03)
        else:
            rows = []
            for k in np.linspace(-0.08, 1.0, 9):
                row = []
                for u_, l in ((-half - 1.35, -9), (-half - 0.55, 0.45), (-half, 0.96), (-half * 0.4, 1), (half * 0.4, 1), (half, 0.96), (half + 0.55, 0.45), (half + 1.35, -9)):
                    p = surface(max(0, k)) + f * (long * min(0, k)) + side_ * u_
                    g = t.height(p[0], p[2])
                    n = fractal(p[0], p[2], 1.3, 71, 3) * (0.07 if abs(u_) > half else 0.008)
                    row.append((p[0], g - 0.12 if l < 0 or k < 0 else lerp(g, p[1] + 0.012, l) + n, p[2]))
                rows.append(row)
            back = [(x + f[0] * 0.5, t.height(x, z) - 0.15, z + f[2] * 0.5) for x, y, z in rows[-1]]
            snowy = t.layer(3, start[0], start[2]) > 0.4
            c.sheet(rows + [back], SNOW if snowy else 'dirt')
            lip = [surface(0.985, 0.02) - side_ * (half + 0.1), surface(0.985, 0.02) + side_ * (half + 0.1)]
            c.log(lip[0], lip[1], 0.13, 0.13, 'log_wall', 8, 2, 0.05)
            for sg in (-1, 1):
                p = surface(0.985, 0.0) + side_ * sg * (half + 0.18)
                c.log((p[0], t.height(p[0], p[2]) - 0.4, p[2]), (p[0], p[1] + 0.35, p[2]), 0.1, 0.09, TIMBER, 7)
        tip = surface(1.0)
        yaw = heading(f[0], f[2])
        b.point('ramp', tip, yaw, length=long, height=tall, width=half * 2, index=i)
        for sg in (-1, 1):
            p = surface(0.0) + side_ * sg * (half + 0.9) + f * 0.3
            p[1] = t.height(p[0], p[2])
            with c.at(p):
                carve(c, (0, -0.4, 0), [(0, 0.2), (2.9, 0.16)] + head(0.16, 2.9, 'spire'), TIMBER, 0.2)
                carve(c, (0, 1.5, 0), [(0, 0.19), (0.2, 0.19)], RED, 0.2, caps=(True, True))
            b.point('flag', p + np.array([0, 2.75, 0]), yaw + math.pi / 2, width=1.0, height=0.6, color='#c02a24', style='pennant')
            b.loose('hay', tuple(surface(1.0) * (1, 0, 1) + side_ * sg * (half + 1.3) + f * 0.6 + np.array([0, t.height(*(surface(1.0) + side_ * sg * (half + 1.3) + f * 0.6)[[0, 2]]) + 0.02, 0])), yaw, group=f'rampa{i}')
        m = surface(0.5)
        b.busy.append((m[0], m[2], 5.4))
        for k in range(-28, 49, 4):
            p = m + f * k
            b.busy.append((p[0], p[2], 2.8 + max(0, k) * 0.06))
        for k in (-14, -7, 0, 7, 14, 21):
            p = m + f * k
            b.data['clear'].append(rounded((p[0], p[2], 3.6)))
        del way


def sparks(b, net):
    t = net.terrain
    west, nw, coast, north, south = net['west'], net['ring_nw'], net['coast'], net['north'], net['south']
    w = west.spans[0]
    p = west.ground((w[0] + w[1]) / 2 - 7.2, 6.4, 0.9)
    b.point('spark', p, 0)
    a, z = north.tunnels[0]
    x, q = north.flat((a + z) / 2, 3)
    uncut = np.load(os.path.join(OUT, 'uncut.npy'), mmap_mode='r')
    b.point('spark', (x, float(t._sample(uncut, x, q)) + 2.6, q), 0)
    p = nw.ground(nw.spans[0][0] + 14, 7.6, 1.0)
    b.point('spark', p, 0)
    a, z = coast.spans[0]
    p = coast.ground((a + z) / 2 + 9.5, -6.2, 0.9)
    b.point('spark', p, 0)
    x, q = net['summit'].flat(net['summit'].length * 0.62, 3.4)
    b.point('spark', (x, t.height(x, q) + 1.0, q), 0)
    a, z = south.tunnels[0]
    b.point('spark', south.at((a + z) / 2, 4.75, 1.1), 0)
    x, q = 419.0, 24.0
    b.point('spark', (x, t.height(x, q) + 1.0, q), 0)


def build(b, net, c):
    start_arch(b, net, c)
    ramps(b, net, c)
    rings(b, net, c)
    sparks(b, net)
