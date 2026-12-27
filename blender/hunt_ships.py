import math
import numpy as np
from hunt_shape import TAU, curve, flow, hashed, smooth, unit, vec

SHIP = ['tar', 'plank', 'iron', 'deck', 'sail', 'patch', 'bone', 'glow', 'rope', 'fresh', 'cage', 'ink']


def hull(kit, spans, beam, sheer, keel, bottom=0.46, strakes=5, stations=13, deck=None, thick=0.16, bone='hull', bulge=1.0):
    z0, z1 = spans
    zs = z0 + (z1 - z0) * np.linspace(0, 1, stations if not kit.level else 7)
    rows = strakes if not kit.level else 2
    for s in (1, -1):
        outer = []
        for z in zs:
            b, top, low = beam(z), sheer(z), keel(z)
            ring = []
            for i in range(rows + 1):
                t = i / rows
                f = bottom + (1 - bottom) * smooth(min(1, t * 1.25)) ** 0.8
                y = low + (top - low) * (t ** 1.15)
                step = 0.0 if kit.level or i == 0 else 0.07
                if i:
                    ring.append((s * (b * f * bulge - step), y - 0.012, z))
                if i < rows:
                    ring.append((s * (b * f * bulge + step), y, z))
            outer.append(ring)
        outer = np.array(outer)
        m, n = outer.shape[:2]
        faces, zones = [], []
        for i in range(m - 1):
            for j in range(n - 1):
                a, b, c, d = i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j
                faces += [(a, b, c), (a, c, d)] if s < 0 else [(a, c, b), (a, d, c)]
                row = j // 2 if not kit.level else j
                pick = hashed(row, s, int(i * 0.5 + hashed(row, s) * 3))
                zones += ['plank' if pick > 0.62 else 'tar'] * 2
        turned(kit.add(outer.reshape(-1, 3), faces, zones, bone, 38), vec(s, -0.2, 0))
    floor = [[(-beam(z) * bottom * bulge, keel(z), z), (beam(z) * bottom * bulge, keel(z), z)] for z in zs]
    p = np.array(floor).reshape(-1, 3)
    f = []
    for i in range(len(zs) - 1):
        f += [(i * 2, i * 2 + 1, i * 2 + 3), (i * 2, i * 2 + 3, i * 2 + 2)]
    turned(kit.add(p, f, 'tar', bone, 30), vec(0, -1, 0))
    for end, way in ((0, -1), (-1, 1)):
        z = zs[end]
        b, top, low = beam(z), sheer(z), keel(z)
        f = [(0, 1, 2), (0, 2, 3)] if way > 0 else [(0, 2, 1), (0, 3, 2)]
        turned(kit.add([(-b * bottom, low, z), (b * bottom, low, z), (b, top, z), (-b, top, z)], f, 'plank', bone, 30), vec(0, 0, way))
    z = zs[-1]
    for s in (1, -1):
        kit.bar((s * beam(z) * bottom, keel(z) - 0.05, z), (s * beam(z) * 1.02, sheer(z) + 0.12, z), 0.2 if beam(z) > 1 else 0.12, 0.2 if beam(z) > 1 else 0.12, 'tar', bone, 0.2, ref=(0, 0, 1))
    inner = []
    for z in zs:
        b, top = beam(z) - thick, sheer(z)
        base = min(top - 0.05, deck(z) - 0.05)
        inner.append([(-b, top, z), (-b * 0.985, base, z), (b * 0.985, base, z), (b, top, z)])
    inner = np.array(inner)
    for pair in ((0, 1), (2, 3)):
        p = inner[:, list(pair)].reshape(-1, 3)
        f = []
        for i in range(len(zs) - 1):
            a, b, c, d = i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2
            f += [(a, c, b), (a, d, c)]
        turned(kit.add(p, f, 'plank', bone, 40), vec(1 if pair[0] == 0 else -1, 0, 0))


def turned(piece, out):
    p, f = piece.points, piece.faces
    total = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]).sum(0)
    if total @ np.asarray(out, float) < 0:
        piece.faces = f[:, ::-1]
    return piece


def rail(kit, zs, beam, sheer, w, h, zone, bone='hull', lift=0.02):
    for s in (1, -1):
        path = [(s * beam(z), sheer(z) + lift + (0.05 * math.sin(z * 2.3 + s) if not kit.level else 0), z) for z in zs]
        kit.tube(path, w, zone, bone, 6, flat=h / w, crease=50)


def planks(kit, y, z0, z1, wide, count, bone='hull', zone=('deck', 'plank'), gap=0.03, seed=1, rows=1):
    if kit.level:
        count, gap = max(2, count // 3), 0
    else:
        steps = max(2, count // 2)
        zs = np.linspace(z0, z1, steps + 1)
        p = np.array([(s * wide(z), y - 0.05, z) for z in zs for s in (-1, 1)])
        f = [t for i in range(steps) for t in ((i * 2, i * 2 + 2, i * 2 + 1), (i * 2 + 1, i * 2 + 2, i * 2 + 3))]
        turned(kit.add(p, f, 'ink', bone, 20), vec(0, 1, 0))
    for i in range(count):
        za, zb = z0 + (z1 - z0) * i / count + gap, z0 + (z1 - z0) * (i + 1) / count - gap
        a, b = wide(za), wide(zb)
        up = y + (0.02 * hashed(i, seed) if not kit.level else 0)
        pick = zone[1] if hashed(i, seed, 7) > 0.78 else zone[0]
        kit.add([(-a, up, za), (a, up, za), (b, up, zb), (-b, up, zb)], [(0, 2, 1), (0, 3, 2)], pick, bone, 20)


def bulkhead(kit, z, y0, y1, wide, bone='hull', way=-1, zone='plank'):
    p = [(-wide, y0, z), (wide, y0, z), (wide, y1, z), (-wide, y1, z)]
    kit.add(p, [(0, 2, 1), (0, 3, 2)] if way < 0 else [(0, 1, 2), (0, 2, 3)], zone, bone, 20)


def plates(kit, spots, bone='hull'):
    for (x, y, z), out, w, h, tilt in spots:
        out = unit(out)
        lat = unit(np.cross((0, 1, 0), out))
        up = np.cross(out, lat)
        c, s = math.cos(tilt), math.sin(tilt)
        a, b = lat * c + up * s, up * c - lat * s
        at = vec(x, y, z)
        ring = [(-w, -h * 0.9), (w * 0.94, -h), (w, h * 0.92), (-w * 0.96, h)]
        front = [at + a * u + b * v + out * 0.09 for u, v in ring]
        back = [at + a * u * 1.03 + b * v * 1.03 - out * 0.05 for u, v in ring]
        kit.loft([back, front], 'iron', bone, (False, True), crease=30)
        kit.rivets([at + a * u * 0.76 + b * v * 0.74 + out * 0.09 for u, v in ring], out, 0.075, 'ink', bone)


def hook_line(k=1.0):
    return flow([(0.5, 1.62), (0.52, 0.6), (0.5, -0.42), (0.2, -1.12), (-0.42, -1.3), (-0.95, -0.9), (-1.04, -0.2)], 17) * k


def sail(kit, corners, belly, bone, zone='sail', nu=10, nv=8, patches=(), hook=None, lead=-1, burn_from=(1.0, 0.0), scallop=0.22, seed=3, tie=None):
    if kit.level:
        nu, nv = 5, 4
    tl, tr, br, bl = (np.asarray(c, float) for c in corners)
    across = unit(np.cross(tr - tl, bl - tl))
    if across[2] * lead < 0:
        across = -across

    def at(u, v):
        top, low = tl + (tr - tl) * u, bl + (br - bl) * u
        p = top + (low - top) * v
        p = p + vec(0, 1, 0) * (scallop * (abs(math.sin(u * math.pi * 3)) - 0.5) * v ** 3 + 0.10 * math.sin(u * math.pi) * (1 - v) ** 2)
        full = (max(0.0, math.sin(math.pi * min(1, max(0, u)))) ** 0.75) * (max(0.0, math.sin(math.pi * (0.08 + min(1, max(0, v)) * 0.8))) ** 0.8)
        return p + across * full * belly * 0.6, full * belly

    def burn(u, v):
        away = math.hypot((u - burn_from[0]) * 1.0, (v - (1 - burn_from[1])) * 1.05) / 1.45
        return min(0.96, max(0.03, away * 0.86 + 0.09 + (hashed(round(u * nu), round(v * nv), seed) - 0.5) * 0.16))

    grid = [[at(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)]
    fire = [burn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    p = np.array([q[0] for row in grid for q in row])
    swell = np.array([q[1] for row in grid for q in row])
    share = np.array([j / nv for j in range(nv + 1) for i in range(nu + 1)])
    tie = tie or (bone, bone, 0)
    ties = (tie[0], tie[1], share) if tie[0] != tie[1] else tie[0]
    faces, zones = [], []
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i
            faces += [(a, b, c), (a, c, d)]
            u, v = (i + 0.5) / nu, (j + 0.5) / nv
            own = zone
            for pu, pv, pw, ph, dye in patches:
                if abs(u - pu) < pw and abs(v - pv) < ph:
                    own = dye
            zones += [own, own]
    faces = np.array(faces)
    n = np.cross(p[faces[0][1]] - p[faces[0][0]], p[faces[0][2]] - p[faces[0][0]])
    if n @ across < 0:
        faces = faces[:, ::-1]
    kit.add(p + across * 0.02, faces, zones, ties, 80, swell, fire)
    kit.add(p - across * 0.02, faces[:, ::-1], zones, ties, 80, -swell, fire)
    if not kit.level:
        for pu, pv, pw, ph, dye in patches[:3]:
            for side in (1, -1):
                for k in range(8):
                    u, v = (pu + (k - 1.5) / 2 * pw * 1.1, pv - ph - 0.02) if k < 4 else (pu + (k - 5.5) / 2 * pw * 1.1, pv + ph + 0.02)
                    if not (0.03 < u < 0.97 and 0.03 < v < 0.95):
                        continue
                    lap(kit, at, burn, across, side, [(u - 0.012, v - 0.028), (u + 0.012, v - 0.028), (u + 0.02, v + 0.028), (u - 0.004, v + 0.028)], 'bone', ties if isinstance(ties, str) else tie, 0.035)
    if hook:
        cu, cv, k, wide = hook
        w, h = np.linalg.norm(tr - tl), np.linalg.norm(bl - tl)
        line = hook_line(k)
        for side in (1, -1):
            ribbon(kit, at, burn, across, side, [(cu + x / w, cv - y / h) for x, y in line], [wide * (1.0 if i < 14 else 1 - (i - 13) * 0.22) for i in range(17)], w, h, tie)
            tip = (cu + line[-1][0] / w, cv - line[-1][1] / h)
            barb = [(tip[0] - 0.01 / 1, tip[1] - 0.012), (tip[0] + k * 0.52 / w, tip[1] + k * 0.34 / h), (tip[0] + k * 0.1 / w, tip[1] + k * 0.42 / h)]
            lap(kit, at, burn, across, side, barb, 'bone', tie, 0.05)
            eye = [(cu + (0.5 + math.cos(a) * 0.27) * k / w, cv - (1.88 + math.sin(a) * 0.27) * k / h) for a in np.linspace(-math.pi / 2, math.pi * 1.5, 10 if not kit.level else 6)]
            ribbon(kit, at, burn, across, side, eye, [wide * 0.62] * len(eye), w, h, tie)
    return at, across


def lap(kit, at, burn, across, side, corners, zone, tie, lift):
    spots = [at(u, v) for u, v in corners]
    p = np.array([q for q, _ in spots]) + across * lift * side
    f = np.array([(0, i, i + 1) for i in range(1, len(corners) - 1)])
    if np.cross(p[1] - p[0], p[2] - p[0]) @ across * side < 0:
        f = f[:, ::-1]
    ties = tie if isinstance(tie, str) else (tie[0], tie[1], np.array([v for _, v in corners])) if tie[0] != tie[1] else tie[0]
    kit.add(p, f, zone, ties, 80, [s * side for _, s in spots], [burn(u, v) for u, v in corners])


def ribbon(kit, at, burn, across, side, line, widths, w, h, tie):
    if kit.level:
        line, widths = line[::3] + ([line[-1]] if (len(line) - 1) % 3 else []), widths[::3] + ([widths[-1]] if (len(line) - 1) % 3 else [])
    flat = np.array([(u * w, v * h) for u, v in line])
    way = unit(np.gradient(flat, axis=0))
    left = np.stack([-way[:, 1], way[:, 0]], 1)
    points, swell, fire, share = [], [], [], []
    for (x, y), (lx, ly), k in zip(flat, left, widths):
        for s in (1, -1):
            u, v = (x + lx * k * s) / w, (y + ly * k * s) / h
            p, b = at(u, v)
            points.append(p + across * 0.05 * side)
            swell.append(b * side)
            fire.append(burn(min(1, max(0, u)), min(1, max(0, v))))
            share.append(v)
    f = []
    for i in range(len(line) - 1):
        f += [(i * 2, i * 2 + 1, i * 2 + 3), (i * 2, i * 2 + 3, i * 2 + 2)]
    f = np.array(f)
    p = np.array(points)
    if np.cross(p[f[0][1]] - p[f[0][0]], p[f[0][2]] - p[f[0][0]]) @ across * side < 0:
        f = f[:, ::-1]
    ties = tie if isinstance(tie, str) else (tie[0], tie[1], np.array(share)) if tie[0] != tie[1] else tie[0]
    kit.add(p, f, 'bone', ties, 80, swell, fire)


def pennant(kit, root, long, tall, bone, zone='patch', way=(0, 0, 1), split=True):
    root, way = vec(*root), unit(way)
    steps = 7 if not kit.level else 3
    side = unit(np.cross((0, 1, 0), way))
    for s in (1, -1):
        p, b = [], []
        for i in range(steps + 1):
            t = i / steps
            h = tall * (1 - t * 0.62)
            mid = root + way * long * t - vec(0, 1, 0) * 0.16 * long * t * t
            p += [mid + vec(0, h / 2, 0), mid - vec(0, h / 2, 0)]
            b += [s * t * 0.8, s * t * 0.8]
        f = []
        for i in range(steps):
            f += [(i * 2, i * 2 + 1, i * 2 + 3), (i * 2, i * 2 + 3, i * 2 + 2)]
        f = np.array(f)
        p = np.array(p)
        if np.cross(p[f[0][1]] - p[f[0][0]], p[f[0][2]] - p[f[0][0]]) @ side * s < 0:
            f = f[:, ::-1]
        kit.add(p + side * 0.015 * s, f, zone, bone, 80, b)


def slingshot(kit, at, turret, pouch, k=1.0):
    kit.push(at, k=k)
    kit.lathe((0, 0, 0), [(1.0, 0.0), (1.0, 0.2), (0.84, 0.32)], 'iron', turret, 12, crease=30)
    kit.lathe((0, 0, 0), [(0.36, 0.3), (0.25, 0.75), (0.22, 1.05)], 'plank', turret, 8)
    for s in (1, -1):
        kit.tube(flow([(0, 0.95, 0), (s * 0.55, 1.22, 0.02), (s * 0.96, 1.72, 0.0), (s * 1.02, 2.4, -0.06)], 7), [0.24, 0.23, 0.2, 0.17, 0.16, 0.17, 0.2], 'plank', turret, 7)
        kit.ring((s * 1.02, 2.2, -0.05), 0.17, 0.055, 'rope', turret, 8, 4)
        path = flow([(s * 1.02, 2.2, -0.05), (s * 0.62, 2.12, 0.16), (s * 0.2, 2.05, 0.34)], 5)
        kit.tube(path, [0.075, 0.06, 0.055, 0.06, 0.075], 'sail', (turret, pouch), 4, share=[0, 0.25, 0.5, 0.76, 1])
    kit.bead((0, 2.04, 0.36), (0.3, 0.27, 0.13), 'rope', pouch, 8, 5)
    kit.tube(flow([(0, 0.6, 0.2), (0.02, 0.75, 0.85), (0.0, 0.5, 1.25)], 4), 0.07, 'iron', turret, 5)
    kit.bead((0, 0.5, 1.28), 0.13, 'sail', turret, 6, 4)
    kit.pop()


def barrel(kit, at, r=0.42, h=1.0, bone=None, yaw=0.0, pitch=0.0, roll=0.0, zone='plank', low=False):
    kit.push(at, yaw, pitch, roll)
    n = 10 if not low else 7
    kit.lathe((0, 0, 0), [(r * 0.8, 0), (r, h * 0.3), (r * 1.02, h * 0.55), (r * 0.82, h)], zone, bone, n, crease=44)
    for y in (0.22, 0.76):
        kit.lathe((0, 0, 0), [(r * 1.0 * (1 - abs(y - 0.45) * 0.22) + 0.025, h * (y - 0.055)), (r * 1.0 * (1 - abs(y - 0.45) * 0.22) + 0.025, h * (y + 0.055))], 'iron', bone, n, caps=(False, False), crease=44)
    kit.pop()


def coil(kit, at, r=0.5, rows=3, bone=None):
    for i in range(rows if not kit.level else 1):
        kit.ring((at[0], at[1] + 0.1 + i * 0.16, at[2]), r * (1 - i * 0.07), 0.1 if not kit.level else 0.2, 'rope', bone, 12, 5)


def patrol(kit):
    beam = curve([(-9, 0.55), (-8.2, 1.45), (-6.4, 2.35), (-3.4, 2.92), (0.5, 3.05), (4.6, 2.9), (7.4, 2.55), (9, 2.2)])
    sheer = curve([(-9, 3.7), (-6.6, 2.75), (-3, 1.95), (1, 1.75), (4.4, 2.35), (9, 3.35)])
    keel = curve([(-9, 0.55), (-7.6, -0.5), (-4.5, -1.15), (2, -1.25), (7, -0.95), (9, -0.35)])
    deck = lambda z: 1.75 if z < -4.4 else 2.1 if z > 4.4 else 0.95
    kit.into('body')
    hull(kit, (-9, 9), beam, sheer, keel, deck=deck, strakes=5, stations=14)
    inside = lambda z: beam(z) - 0.17
    planks(kit, 0.95, -4.4, 4.4, inside, 13, seed=2)
    planks(kit, 1.75, -8.6, -4.35, inside, 7, seed=5)
    planks(kit, 2.1, 4.35, 8.9, inside, 7, seed=8)
    bulkhead(kit, -4.4, 0.9, 1.76, inside(-4.4), way=1)
    bulkhead(kit, 4.4, 0.9, 2.12, inside(4.4), way=-1)
    zs = np.linspace(-9, 9, 13)
    rail(kit, zs, lambda z: beam(z) - 0.02, sheer, 0.17, 0.15, 'deck')
    rail(kit, np.linspace(-8.4, 8.8, 9), lambda z: beam(z) * 0.985 + 0.04, lambda z: keel(z) + (sheer(z) - keel(z)) * 0.6, 0.13, 0.17, 'tar', lift=0)
    stem = flow([(0, -0.7, -8.1), (0, 0.9, -9.35), (0, 3.0, -10.05), (0, 4.9, -10.35), (0, 6.15, -9.75), (0, 6.2, -8.7), (0, 5.35, -8.3)], 15)
    kit.tube(stem, [0.36, 0.38, 0.4, 0.42, 0.42, 0.4, 0.38, 0.35, 0.32, 0.29, 0.26, 0.24, 0.2, 0.15, 0.05], lambda t, a: 'plank' if t < 0.5 else 'iron', 'hull', 8, crease=70)
    kit.tube([(0, 6.08, -8.52), (0, 5.72, -8.78), (0, 5.42, -8.86)], [0.15, 0.09, 0.02], 'iron', 'hull', 5)
    for y, z in ((1.7, -9.7), (3.9, -10.28)):
        kit.ring((0, y, z), 0.42, 0.08, 'rope' if y < 3 else 'iron', 'hull', 9, 4, pitch=-0.2)
    plates(kit, [((s * (beam(z) + 0.1), y, z), (s, -0.12, 0), w, h, t) for s, z, y, w, h, t in ((1, -4.6, 1.35, 0.85, 0.5, 0.12), (1, 2.6, 0.95, 0.95, 0.46, -0.1), (1, 6.3, 1.7, 0.75, 0.6, 0.16), (-1, -5.4, 1.5, 0.8, 0.52, -0.14), (-1, -0.8, 0.8, 1.0, 0.42, 0.08), (-1, 5.4, 1.5, 0.9, 0.55, -0.09))])
    kit.lathe((0, 0.95, 4.33), [(0.52, 0.0), (0.52, 0.06)], 'ink', 'hull', 12, pitch=math.pi / 2)
    kit.box((0, 1.38, 4.36), (0.42, 0.52, 0.05), 'deck', 'hull', 0.2, roll=0.05)
    for s in (1, -1):
        kit.lathe((s * 1.45, 1.55, 4.4), [(0.3, 0.0), (0.3, -0.07), (0.2, -0.07)], 'iron', 'hull', 9, pitch=math.pi / 2, caps=(False, False))
        kit.lathe((s * 1.45, 1.55, 4.36), [(0.22, 0.0), (0.2, -0.03)], 'glow', 'hull', 8, pitch=math.pi / 2, caps=(False, True))
        kit.lamps.append((vec(s * 1.45, 1.6, 4.0), 0.5, 1.6))
    kit.tube(flow([(-1.75, 2.1, 5.1), (-1.8, 3.1, 5.12), (-1.62, 3.7, 5.2), (-1.72, 4.2, 5.24)], 6), [0.2, 0.19, 0.18, 0.18, 0.18, 0.19], 'iron', 'hull', 7)
    kit.lathe((-1.72, 4.32, 5.24), [(0.34, 0.0), (0.05, 0.26)], 'iron', 'hull', 7)
    kit.mark('chimney', (-1.72, 4.45, 5.24))
    barrel(kit, (2.05, 0.95, 0.7), 0.4, 0.95)
    barrel(kit, (2.1, 0.95, 1.65), 0.38, 0.9, yaw=0.5)
    barrel(kit, (-1.95, 1.33, -3.1), 0.38, 0.92, pitch=math.pi / 2, yaw=0.2)
    coil(kit, (-1.7, 0.95, 2.9), 0.52)
    coil(kit, (1.5, 1.75, -6.0), 0.36, 2)
    kit.box((-1.9, 1.3, 0.4), (0.42, 0.36, 0.5), 'deck', 'hull', 0.14, yaw=0.2)
    kit.tube(flow([(1.95, 2.1, 8.3), (2.05, 3.6, 8.45), (1.8, 4.8, 8.7), (1.35, 5.35, 8.95)], 7), [0.13, 0.12, 0.11, 0.1, 0.09, 0.08, 0.06], 'plank', 'hull', 6)
    kit.lathe((0, 2.1, 5.1), [(0.16, 0), (0.13, 0.95)], 'plank', 'hull', 6)
    kit.ring((0, 3.05, 4.95), 0.5, 0.06, 'deck', 'wheel', 12, 4, pitch=math.pi / 2 - 0.2)
    for i in range(3 if not kit.level else 2):
        a = i * math.pi / 3
        kit.bar((math.cos(a) * 0.66, 3.05 + math.sin(a) * 0.65, 4.95 - math.sin(a) * 0.13), (-math.cos(a) * 0.66, 3.05 - math.sin(a) * 0.65, 4.95 + math.sin(a) * 0.13), 0.07, 0.07, 'deck', 'wheel', 0)
    kit.box((0, 0.4, 9.35), (0.09, 1.25, 0.42), 'plank', 'rudder', 0.3)
    slingshot(kit, (0, 1.76, -6.2), 'turret', 'pouch', 1.3)
    kit.tube([(0, 0.9, -0.4), (0.03, 3.0, -0.22), (0.1, 5.15, 0.0)], [0.4, 0.36, 0.33], 'plank', 'mast', 9)
    kit.lathe((0, 0.95, -0.4), [(0.62, 0), (0.6, 0.18), (0.44, 0.3)], 'iron', 'hull', 9)
    kit.tube(flow([(0.1, 5.0, 0.0), (0.22, 7.6, 0.2), (0.42, 11.6, 0.75)], 6), [0.33, 0.31, 0.27, 0.23, 0.19, 0.12], 'plank', 'top', 8)
    kit.ring((0.1, 5.15, 0.0), 0.37, 0.09, 'iron', 'mast', 9, 4)
    kit.tube([(0.1, 5.18, 0.0), (0.12, 5.6, 0.02)], [0.3, 0.02], 'fresh', 'mast', 5)
    kit.lathe((0.36, 9.35, 0.52), [(0.55, 0.0), (0.78, 0.5), (0.8, 1.1), (0.72, 1.1), (0.68, 0.5), (0.5, 0.12)], 'plank', 'top', 10, caps=(True, True))
    for y, r in ((0.3, 0.71), (0.86, 0.82)):
        kit.lathe((0.36, 9.35, 0.52), [(r + 0.02, y - 0.06), (r + 0.03, y + 0.06)], 'iron', 'top', 10, caps=(False, False))
    kit.mark('nest', (0.36, 9.5, 0.52))
    kit.tube([(-3.75, 9.05, -0.25), (0.2, 8.72, -0.18), (3.95, 8.15, -0.4)], [0.11, 0.19, 0.12], 'deck', 'yard', 7)
    kit.ring((0.26, 8.7, 0.05), 0.42, 0.07, 'rope', 'yard', 9, 4, pitch=0.3)
    at, across = sail(kit, ((-3.45, 8.95, -0.34), (3.6, 8.12, -0.5), (3.05, 2.75, -0.7), (-3.0, 3.15, -0.6)), 1.75, 'yard', nu=11, nv=9, tie=('yard', 'foot'), patches=((0.2, 0.7, 0.1, 0.13, 'patch'), (0.84, 0.24, 0.11, 0.13, 'patch'), (0.9, 0.82, 0.08, 0.1, 'plank'), (0.09, 0.2, 0.06, 0.09, 'patch')), hook=(0.5, 0.52, 1.18, 0.21))
    for x, y, s in ((-3.0, 3.15, -1), (3.05, 2.75, 1)):
        kit.tube([(x, y, -0.65), (s * 2.7, 1.95, 1.2)], 0.035, 'rope', ('foot', 'hull'), 3, share=[0, 1], caps=(False, False))
    for x, z in ((2.75, 1.9), (-2.75, 1.9), (2.75, -2.7), (-2.72, -2.7)):
        kit.tube([(x, 1.9, z), (0.3, 8.9, 0.45)], 0.04, 'rope', ('hull', 'top'), 3, share=[0, 1], caps=(False, False))
    kit.tube([(0, 6.0, -9.3), (0.25, 8.9, 0.3)], 0.04, 'rope', ('hull', 'top'), 3, share=[0, 1], caps=(False, False))
    pennant(kit, (0.42, 11.35, 0.78), 2.6, 0.62, 'flag')
    kit.lantern((0, 5.32, -8.42), 1.35, 'lampA', 1.0, 3.6)
    kit.lantern((1.32, 5.3, 8.98), 1.2, 'lampB', 1.0, 3.4)
    kit.lantern((0.95, 9.35, 0.15), 0.8, 'top', 0.7, 2.6)
    kit.mark('lampA', (0, 4.65, -8.42))
    kit.mark('lampB', (1.32, 4.7, 8.98))
    kit.mark('lampC', (0.95, 8.95, 0.15))
    kit.mark('thrower', (0, 1.76, -6.2))
    kit.mark('shooter', (0, 1.77, -4.95))
    kit.mark('helm', (0, 2.12, 5.85))
    kit.mark('handA', (-1.1, 0.97, 1.7))
    kit.mark('handB', (1.05, 0.97, -2.3))
    kit.mark('cage', (0.1, 2.12, 7.5))
    kit.mark('sailTop', (0, 8.6, -0.4))
    kit.mark('sailLow', (0, 2.95, -0.7))
    ring = [(s * beam(z) * f, y, z) for z in (-8.6, -5.5, 0, 5.5, 8.9) for s in (1, -1) for f, y in ((0.5, keel(z)), (1.0, sheer(z)))]
    kit.solid_hull([p for p in ring if p[2] < 0.1])
    kit.solid_hull([p for p in ring if p[2] > -0.1])
    kit.solid_box((0, 3.4, -9.7), (0.35, 2.4, 0.6))
    return {'reach': 1.5, 'detail': 170}


PATROL = [('hull', None, 0, 0, 0), ('mast', 'hull', 0, 0.95, -0.4), ('top', 'mast', 0.1, 5.15, 0), ('yard', 'top', 0.24, 8.7, -0.1), ('foot', 'yard', 0, 2.95, -0.65), ('flag', 'top', 0.42, 11.35, 0.78), ('turret', 'hull', 0, 1.76, -6.2), ('pouch', 'turret', 0, 4.41, -5.73), ('lampA', 'hull', 0, 5.4, -8.42), ('lampB', 'hull', 1.32, 5.38, 8.98), ('wheel', 'hull', 0, 3.05, 4.95), ('rudder', 'hull', 0, 0.8, 9.0)]


def chaser(kit):
    beam = curve([(-4.5, 0.25), (-3.8, 0.8), (-2, 1.25), (0.6, 1.38), (3, 1.16), (4.5, 0.75)])
    sheer = curve([(-4.5, 1.9), (-2.8, 1.2), (0.5, 0.82), (3, 1.1), (4.5, 1.85)])
    keel = curve([(-4.5, 0.3), (-3, -0.35), (0.5, -0.55), (3.4, -0.35), (4.5, 0.25)])
    kit.into('body')
    hull(kit, (-4.5, 4.5), beam, sheer, keel, deck=lambda z: 0.24, strakes=4, stations=11, thick=0.1, bottom=0.42)
    planks(kit, 0.24, -3.4, 3.5, lambda z: max(0.1, beam(z) * 0.86 - 0.1), 9, seed=12)
    rail(kit, np.linspace(-4.5, 4.5, 11), lambda z: beam(z) - 0.01, sheer, 0.1, 0.1, 'deck')
    kit.tube(flow([(0, -0.2, -4.1), (0, 1.3, -4.85), (0, 2.6, -5.1), (0, 3.3, -4.75), (0, 3.2, -4.2), (0, 2.75, -4.1)], 11), [0.17, 0.19, 0.2, 0.2, 0.19, 0.18, 0.16, 0.14, 0.12, 0.09, 0.03], lambda t, a: 'plank' if t < 0.5 else 'iron', 'hull', 7)
    kit.tube([(0, 3.1, -4.28), (0, 2.86, -4.46)], [0.08, 0.01], 'iron', 'hull', 4)
    for z in (-0.9, 1.3):
        kit.box((0, 0.66, z), (beam(z) - 0.08, 0.07, 0.22), 'deck', 'hull', 0.3)
    plates(kit, [((s * (beam(z) + 0.0), y, z), (s, 0.1, 0), 0.5, 0.26, t) for s, z, y, t in ((1, -1.9, 0.7, 0.12), (-1, 1.7, 0.6, -0.1), (1, 2.4, 0.62, -0.08), (-1, -2.3, 0.8, 0.1))])
    coil(kit, (0.4, 0.24, 2.7), 0.3, 2)
    kit.tube([(0, 0.24, 0.2), (0.05, 2.6, 0.3), (0.16, 5.2, 0.55)], [0.14, 0.12, 0.07], 'plank', 'top', 7)
    kit.tube([(-1.65, 4.45, 0.0), (1.75, 4.95, 0.05)], [0.07, 0.06], 'deck', 'yard', 5)
    sail(kit, ((-1.5, 4.42, -0.08), (1.6, 4.88, -0.04), (1.25, 1.95, -0.12), (-1.3, 1.75, -0.12)), 0.75, 'yard', 'patch', 7, 6, patches=((0.22, 0.25, 0.15, 0.16, 'sail'), (0.86, 0.76, 0.12, 0.16, 'sail')), hook=(0.5, 0.5, 0.58, 0.12), tie=('yard', 'foot'), seed=9, scallop=0.12)
    for s in (1, -1):
        kit.tube([(s * 1.27, 1.85, -0.12), (s * 1.1, 0.95, 1.6)], 0.025, 'rope', ('foot', 'hull'), 3, share=[0, 1], caps=(False, False))
    pennant(kit, (0.17, 5.1, 0.58), 1.3, 0.34, 'flag', 'sail')
    for name, s, z in (('oarR1', 1, -0.55), ('oarL1', -1, -0.55), ('oarR2', 1, 1.65), ('oarL2', -1, 1.65)):
        y = 0.98
        kit.tube([(s * 0.42, y + 0.18, z), (s * beam(z), y, z), (s * 3.55, y - 0.95, z)], [0.055, 0.06, 0.05], 'deck', name, 5)
        kit.loft([[(s * (3.35 + q * 0.95), y - 0.88 - q * 0.36 + v, z + w * (0.6 + 0.4 * math.sin(q * 3.14 + 0.3)))for v, w in ((0.035, 0.2), (0.035, -0.2), (-0.035, -0.2), (-0.035, 0.2))] for q in (0, 0.4, 0.8, 1.0)], 'fresh', name, crease=30)
    kit.tube(flow([(0.35, 0.8, 4.0), (0.45, 2.4, 4.45), (0.2, 3.3, 4.75), (-0.1, 3.5, 5.15)], 7), [0.08, 0.075, 0.07, 0.065, 0.06, 0.05, 0.04], 'plank', 'hull', 5)
    kit.lantern((-0.12, 3.45, 5.18), 1.05, 'lampA', 1.0, 2.6)
    kit.mark('lampA', (-0.12, 2.95, 5.18))
    kit.mark('shooter', (0, 0.26, -2.9))
    kit.mark('rowA', (0, 0.26, -0.9))
    kit.mark('rowB', (0, 0.26, 1.3))
    kit.mark('sailTop', (0, 4.6, -0.05))
    kit.mark('sailLow', (0, 1.85, -0.12))
    kit.solid_hull([(s * beam(z) * f, y, z) for z in (-4.3, -2.2, 0.6, 3, 4.4) for s in (1, -1) for f, y in ((0.45, keel(z)), (1.0, sheer(z)))])
    return {'reach': 0.8, 'detail': 140}


CHASER = [('hull', None, 0, 0, 0), ('top', 'hull', 0, 0.24, 0.2), ('yard', 'top', 0.1, 4.7, 0.1), ('foot', 'yard', 0, 1.85, -0.12), ('flag', 'top', 0.17, 5.1, 0.58), ('oarR1', 'hull', 1.3, 0.98, -0.55), ('oarL1', 'hull', -1.3, 0.98, -0.55), ('oarR2', 'hull', 1.3, 0.98, 1.65), ('oarL2', 'hull', -1.3, 0.98, 1.65), ('lampA', 'hull', -0.12, 3.5, 5.18)]

DECK = 1.6


def tower(kit, x, z, lean, bone, name, tall=11.0, k=1.0, base=None):
    kit.push((x, DECK if base is None else base, z), 0, lean[0], lean[1], k)
    foot, neck = 1.4, 0.82
    body = tall - 2.6
    for sx in (1, -1):
        for sz in (1, -1):
            kit.bar((sx * foot, -0.1, sz * foot), (sx * neck, body, sz * neck), 0.38, 0.38, 'plank', bone, 0.25)
    for i in range(3):
        t0, t1 = 0.05 + i * 0.31, 0.32 + i * 0.31
        for s in (1, -1):
            a, b = foot + (neck - foot) * t0, foot + (neck - foot) * t1
            flip = 1 if (i + (s > 0)) % 2 else -1
            kit.bar((flip * a, t0 * body, s * a), (-flip * b, t1 * body, s * b), 0.24, 0.14, 'deck', bone, 0)
            kit.bar((s * a, t0 * body, -flip * a), (s * b, t1 * body, flip * b), 0.24, 0.14, 'deck', bone, 0)
    kit.lathe((0, body - 0.1, 0), [(1.1, 0), (1.55, 0.18), (1.55, 0.34)], 'deck', bone, 8, yaw=0.39)
    count = 10 if not kit.level else 5
    for i in range(count):
        a = (i + 0.5) * TAU / count
        kit.bar((math.cos(a) * 1.42, body + 0.2, math.sin(a) * 1.42), (math.cos(a) * 1.62, body + 1.12 + 0.22 * hashed(i, x), math.sin(a) * 1.62), 0.72 * 10 / count, 0.14, 'plank' if i % 3 else 'patch', bone, 0.25, ref=(math.cos(a), 0, math.sin(a)))
    for s in (1, -1):
        kit.bar((s * 1.2, body + 0.2, 0.0), (s * 1.12, tall - 0.1, 0.05), 0.18, 0.18, 'plank', bone, 0)
    kit.lathe((0.05, tall - 0.2, 0), [(2.0, 0), (2.02, 0.15), (0.9, 0.85), (0.1, 1.9)], 'sail', bone, 8, yaw=0.39, crease=30)
    kit.bead((0.05, tall + 1.72, 0), 0.2, 'iron', bone, 7, 4)
    kit.mark(name, (0, body + 0.24, 0))
    kit.lantern((0.0, tall + 0.05, -1.35), 1.7, bone, 1.6, 8)
    kit.mark(f'{name}Lamp', (0, tall - 0.8, -1.35))
    kit.pop()


def banner(kit, corners, bone, zone='sail', hook=0.7, seed=5, lead=-1):
    w = np.linalg.norm(np.subtract(corners[1], corners[0]))
    sail(kit, corners, 0.35, bone, zone, 5, 5, patches=((0.78, 0.8, 0.16, 0.14, 'patch' if zone == 'sail' else 'sail'),), hook=(0.44, 0.57, hook * 0.88, 0.2 * hook), scallop=0.16, seed=seed, lead=lead)


def barge(kit):
    kit.into('body')
    L, W = 23.0, 9.6
    slip0, slip1, low, wide = 11.6, 26.5, -2.35, 3.9
    gap = wide + 0.42
    slope = lambda z: DECK + 0.03 + (low - DECK) * (z - slip0) / (slip1 - slip0)
    levels = [(-1.7, 0.9), (-0.6, 0.965), (0.45, 1.0), (1.05, 1.0), (DECK, 0.99)]
    outline = [(-gap, L), (-W + 1.8, L), (-W, L - 2.4), (-W, -L + 2.4), (-W + 1.8, -L), (W - 1.8, -L), (W, -L + 2.4), (W, L - 2.4), (W - 1.8, L), (gap, L)]
    for i in range(len(levels) - 1):
        (y0, k0), (y1, k1) = levels[i], levels[i + 1]
        for j in range(len(outline) - 1):
            a, b = np.array(outline[j]), np.array(outline[j + 1])
            parts = max(1, int(np.hypot(*(b - a)) / 5.2)) if not kit.level else 1
            for q in range(parts):
                p, r = a + (b - a) * q / parts, a + (b - a) * (q + 1) / parts
                push = 1.0
                corner = lambda v, k, y: (v[0] * k * push if abs(v[0]) > gap + 0.01 else v[0], y, v[1] * push)
                mid = (p + r) / 2
                turned(kit.add([corner(p, k0, y0), corner(r, k0, y0), corner(r, k1, y1), corner(p, k1, y1)], [(0, 1, 2), (0, 2, 3)], 'plank' if hashed(i, j, q, 3) > 0.6 else 'tar', 'hull', 20), vec(mid[0] * (abs(b[1] - a[1]) + 0.01), 0, mid[1] * (abs(b[0] - a[0]) * 0.4)))
    planks(kit, DECK, -L + 0.1, slip0, lambda z: W - 0.1 if z > -L + 2.4 else W - 1.9 + (z + L) * 0.75, 28, seed=21)
    for s in (1, -1):
        rows = 9 if not kit.level else 3
        for i in range(rows):
            z0, z1 = slip0 + (L - 0.05 - slip0) * i / rows, slip0 + (L - 0.05 - slip0) * (i + 1) / rows
            edge = lambda z: W - 0.1 if z < L - 2.4 else W - 1.9 + (L - z) * 0.75
            for lift, inset, zone in ((-0.05, 0, 'ink'), (0.0, 0.03, 'deck' if hashed(i, s, 8) > 0.25 else 'plank')):
                if kit.level and lift:
                    continue
                turned(kit.add([(s * gap, DECK + lift, z0 + inset), (s * edge(z0), DECK + lift, z0 + inset), (s * edge(z1), DECK + lift, z1 - inset), (s * gap, DECK + lift, z1 - inset)], [(0, 1, 2), (0, 2, 3)], zone, 'hull', 20), vec(0, 1, 0))
        turned(kit.add([(s * gap, low, slip1 - 0.4), (s * gap, slope(L), L), (s * gap, DECK, L), (s * gap, DECK, slip0), (s * gap, low, slip0)], [(0, 1, 4), (1, 3, 4), (1, 2, 3)], 'tar', 'hull', 20), vec(-s, 0, 0))
        turned(kit.add([(s * gap, low, slip1 - 0.4), (s * gap, slope(L), L), (s * gap, low, L)], [(0, 1, 2)], 'tar', 'hull', 20), vec(s, 0, 0))
    rows = 16 if not kit.level else 5
    for i in range(rows):
        z0, z1 = slip0 + (slip1 - slip0) * i / rows, slip0 + (slip1 - slip0) * (i + 1) / rows
        turned(kit.add([(-gap, slope(z0), z0), (gap, slope(z0), z0), (gap, slope(z1), z1), (-gap, slope(z1), z1)], [(0, 1, 2), (0, 2, 3)], 'fresh' if hashed(i, 5) > 0.55 else 'deck', 'hull', 20), vec(0, 1, 0))
        if i % 2 == 0 and not kit.level:
            kit.bar((-wide + 0.2, slope(z0) + 0.03, z0 + 0.12), (wide - 0.2, slope(z0) + 0.03, z0 + 0.12), 0.14, 0.07, 'plank', 'hull', 0)
    for i in range(3):
        z = 13.4 + i * 2.7
        for s in (1, -1):
            points = [(0, slope(z) + 0.05, z), (0, slope(z + 0.75) + 0.05, z + 0.75), (s * 2.1, slope(z + 2.0) + 0.05, z + 2.0), (s * 2.1, slope(z + 1.25) + 0.05, z + 1.25)]
            turned(kit.add(points, [(0, 1, 2), (0, 2, 3)], 'bone', 'hull', 20), vec(0, 1, 0))
    for s in (1, -1):
        kit.bar((s * (wide + 0.2), DECK + 0.32, 12.2), (s * (wide + 0.2), low + 0.35, slip1), 0.42, 0.7, 'plank', 'hull')
        kit.lathe((s * (gap + 0.2), DECK - 0.3, 22.3), [(0.46, 0), (0.4, 3.0), (0.36, 6.3)], 'plank', 'hull', 8)
        kit.ring((s * (gap + 0.2), DECK + 1.4, 22.3), 0.45, 0.1, 'rope', 'hull', 9, 4)
        kit.bar((s * (gap + 0.2), DECK + 4.4, 22.3), (s * (gap - 1.5), DECK + 5.7, 22.3), 0.24, 0.24, 'plank', 'hull', 0.2)
        kit.lantern((s * (gap + 0.2), DECK + 5.0, 23.1), 1.9, 'hull', 1.4, 6.5)
        kit.mark('gate' + ('R' if s > 0 else 'L'), (s * (gap + 0.2), DECK + 4.1, 23.1))
        kit.bar((s * (gap + 0.2), DECK + 5.05, 22.3), (s * (gap + 0.2), DECK + 5.1, 23.4), 0.16, 0.16, 'iron', 'hull', 0)
    kit.tube([(-gap - 1.3, DECK + 5.75, 22.3), (0, DECK + 6.15, 22.3), (gap + 1.3, DECK + 5.95, 22.3)], [0.3, 0.4, 0.32], 'plank', 'hull', 8)
    banner(kit, ((-2.3, DECK + 6.05, 22.75), (2.3, DECK + 6.1, 22.75), (2.05, DECK + 3.65, 22.75), (-2.1, DECK + 3.8, 22.75)), 'hull', 'sail', 0.62, lead=1)
    kick0, kick1, top = -9.5, -22.9, 4.55
    half = 3.3
    rows = 12 if not kit.level else 4
    rise = lambda t: DECK + 0.03 + (top - DECK) * (t * 0.72 + 0.28 * t * t)
    for i in range(rows):
        t0, t1 = i / rows, (i + 1) / rows
        z0, z1 = kick0 + (kick1 - kick0) * t0, kick0 + (kick1 - kick0) * t1
        turned(kit.add([(-half, rise(t0), z0), (half, rise(t0), z0), (half, rise(t1), z1), (-half, rise(t1), z1)], [(0, 1, 2), (0, 2, 3)], 'fresh' if hashed(i, 9) > 0.5 else 'deck', 'hull', 20), vec(0, 1, 0))
    for i in range(3):
        t = 0.16 + i * 0.27
        z = lambda q: kick0 + (kick1 - kick0) * q
        for s in (1, -1):
            points = [(0, rise(t + 0.13) + 0.05, z(t + 0.13)), (0, rise(t + 0.07) + 0.05, z(t + 0.07)), (s * 1.8, rise(t) + 0.05, z(t)), (s * 1.8, rise(t + 0.06) + 0.05, z(t + 0.06))]
            turned(kit.add(points, [(0, 1, 2), (0, 2, 3)], 'bone', 'hull', 20), vec(0, 1, 0))
    for s in (1, -1):
        side = [(s * half, DECK, kick0)] + [(s * half, rise(t), kick0 + (kick1 - kick0) * t) for t in (0.25, 0.5, 0.75, 1.0)] + [(s * half, DECK, kick1)]
        turned(kit.add(side, [(0, i, i + 1) for i in range(1, 5)], 'plank', 'hull', 20), vec(s, 0, 0))
        for i in range(4 if not kit.level else 0):
            t = 0.22 + i * 0.24
            kit.bar((s * (half + 0.06), DECK, kick0 + (kick1 - kick0) * t), (s * (half + 0.06), rise(t) - 0.05, kick0 + (kick1 - kick0) * t), 0.3, 0.16, 'tar', 'hull', 0)
        kit.lathe((s * (half + 0.45), DECK, kick1 + 0.5), [(0.4, 0), (0.36, 5.0), (0.44, 5.15), (0.12, 5.6)], 'plank', 'hull', 8)
        kit.bar((s * (half + 0.45), DECK + 4.7, kick1 + 0.5), (s * (half + 0.45), DECK + 4.75, kick1 - 0.75), 0.16, 0.16, 'iron', 'hull', 0)
        kit.lantern((s * (half + 0.45), DECK + 4.65, kick1 - 0.6), 1.6, 'hull', 1.2, 5)
        kit.mark('exit' + ('R' if s > 0 else 'L'), (s * (half + 0.45), DECK + 3.9, kick1 - 0.6))
    turned(kit.add([(-half, DECK - 0.4, kick1), (half, DECK - 0.4, kick1), (half, rise(1), kick1), (-half, rise(1), kick1)], [(0, 1, 2), (0, 2, 3)], 'tar', 'hull', 20), vec(0, 0, -1))
    ribs = [(x * 1.15 - 0.2, DECK + 1.25 + y * 1.0, kick1 - 0.08) for x, y in hook_line(0.98)]
    kit.tube(ribs, [0.24] * 13 + [0.2, 0.17, 0.12, 0.03], 'bone', 'hull', 4, flat=0.35, ref=(0, 0, 1))
    kit.ring((0.36, DECK + 3.1, kick1 - 0.08), 0.26, 0.1, 'bone', 'hull', 10, 4, pitch=math.pi / 2)
    kit.tube([ribs[-1], tuple(np.add(ribs[-1], (0.5, -0.32, 0)))], [0.16, 0.02], 'bone', 'hull', 4, flat=0.4, ref=(0, 0, 1))
    step = 1.02
    for s in (1, -1):
        for i, z in enumerate(np.arange(-20.3, 20.4, step if not kit.level else step * 3)):
            tall = 1.35 + 0.75 * hashed(i, s) + (0.5 if hashed(i, s, 9) > 0.86 else 0)
            tilt = 0.12 * (hashed(i, s, 4) - 0.5)
            zone = 'patch' if hashed(i, s, 11) > 0.93 else 'plank' if hashed(i, s, 2) > 0.45 else 'tar'
            x = s * W
            kit.bar((x * 0.985, DECK - 0.35, z), (x + s * 0.18, DECK + tall, z + tilt * 3), 0.92 * (1 if not kit.level else 3), 0.24, zone, 'hull', 0.25, ref=(s, 0, 0))
            if not kit.level and hashed(i, s, 6) > 0.35:
                kit.tube([(x + s * 0.18, DECK + tall - 0.02, z + tilt * 3), (x + s * 0.21, DECK + tall + 0.4, z + tilt * 3.4)], [0.4, 0.02], zone, 'hull', 4, flat=0.28, ref=(s, 0, 0))
        kit.bar((s * W * 0.985, DECK + 0.75, -20.6), (s * W * 0.985, DECK + 0.85, 20.4), 0.2, 0.22, 'deck', 'hull')
        for x0, x1, z in ((4.4, 7.9, -22.95), (5.0, 7.9, 22.95)):
            kit.bar((s * x0, DECK + 0.6, z), (s * x1, DECK + 0.68, z), 0.24, 1.3, 'plank', 'hull')
        for z in (-21.75, 21.75):
            kit.bar((s * 7.85, DECK + 0.6, math.copysign(22.9, z)), (s * 9.55, DECK + 0.66, math.copysign(20.65, z)), 0.24, 1.3, 'tar', 'hull')
        plates(kit, [((s * (W + 0.14), 1.05, z), (s, 0, 0), w, 0.72, t) for z, w, t in ((-16.5, 1.4, 0.08), (-4.5, 1.7, -0.06), (8.2, 1.35, 0.1), (16.6, 1.6, -0.07))])
        if not kit.level:
            for z in (-11.5, 2.2, 13):
                kit.ring((s * (W + 0.38), 0.5, z), 0.72, 0.28, 'rope', 'hull', 10, 5, roll=math.pi / 2)
    kit.box((0, DECK + 1.45, 1.6), (2.5, 1.5, 4.2), 'plank', 'hull', 0.06, taper=(1.06, 1.03), roll=0.015)
    n = 6 if not kit.level else 2
    for i in range(n):
        z0, z1 = -3.1 + 9.4 * i / n, -3.1 + 9.4 * (i + 1) / n - (0.08 if not kit.level else 0)
        for s in (1, -1):
            kit.bar((0, DECK + 4.15 + 0.05 * hashed(i, s), (z0 + z1) / 2), (s * 3.15, DECK + 2.78 + 0.08 * hashed(i, s, 3), (z0 + z1) / 2), z1 - z0, 0.16, 'sail' if hashed(i, s, 5) > 0.3 else 'patch', 'hull', 0.2, ref=(0, 1, 0))
    for z, way in ((-2.75, -1), (5.95, 1)):
        turned(kit.add([(-2.6, DECK + 2.8, z), (2.6, DECK + 2.8, z), (0, DECK + 4.1, z)], [(0, 1, 2)], 'tar', 'hull', 20), vec(0, 0, way))
    kit.box((0.5, DECK + 1.05, 5.92), (0.62, 1.05, 0.08), 'deck', 'hull', 0.2, roll=0.04)
    for s in (1, -1):
        for z in (0.0, 3.4):
            kit.lathe((s * 2.62, DECK + 1.7, z), [(0.46, 0.0), (0.46, 0.1), (0.32, 0.1)], 'iron', 'hull', 9, roll=-s * math.pi / 2, caps=(False, False))
            kit.lathe((s * 2.64, DECK + 1.7, z), [(0.34, 0.0), (0.3, 0.04)], 'glow', 'hull', 8, roll=-s * math.pi / 2, caps=(False, True))
            kit.lamps.append((vec(s * 3.1, DECK + 1.6, z), 0.6, 2.4))
    kit.tube(flow([(1.4, DECK + 3.2, 3.9), (1.5, DECK + 4.9, 3.95), (1.2, DECK + 5.5, 4.0), (1.35, DECK + 6.1, 4.05)], 6), 0.27, 'iron', 'hull', 7)
    kit.lathe((1.35, DECK + 6.2, 4.05), [(0.5, 0.0), (0.06, 0.36)], 'iron', 'hull', 8)
    kit.mark('chimney', (1.35, DECK + 6.5, 4.05))
    kit.lathe((0, DECK, -4.4), [(1.05, 0), (1.05, 0.5), (0.78, 0.7)], 'iron', 'hull', 10, crease=30)
    kit.tube([(0, DECK + 0.4, -4.4), (-0.1, DECK + 4.8, -4.42), (-0.35, DECK + 9.6, -4.4)], [0.62, 0.56, 0.42], 'plank', 'crane', 9)
    kit.tube([(1.9, DECK + 5.9, -4.4), (-2.6, DECK + 8.6, -4.4), (-6.7, DECK + 10.3, -4.3)], [0.28, 0.36, 0.22], 'deck', 'crane', 7)
    kit.box((2.1, DECK + 5.4, -4.4), (0.85, 0.75, 0.75), 'iron', 'crane', 0.16, roll=0.3)
    kit.tube([(-0.35, DECK + 9.5, -4.4), (-6.4, DECK + 10.2, -4.3)], 0.06, 'rope', 'crane', 3, caps=(False, False))
    kit.lathe((-6.55, DECK + 10.2, -4.3), [(0.42, -0.12), (0.42, 0.12)], 'iron', 'crane', 9, pitch=math.pi / 2)
    kit.mark('crane', (-6.55, DECK + 9.8, -4.3))
    for y in (1.6, 3.4):
        kit.ring((-0.05, DECK + y, -4.42), 0.66, 0.11, 'rope', 'crane', 9, 4)
    tower(kit, -7.3, -16.6, (0.05, -0.075), 'hull', 'towerA')
    tower(kit, 7.2, 16.2, (-0.06, 0.06), 'hull', 'towerB', 10.0)
    for name, pouch, x, z in (('turretA', 'pouchA', 7.3, -17.0), ('turretB', 'pouchB', -7.2, 15.6)):
        kit.lathe((x, DECK, z), [(1.55, 0), (1.5, 0.85), (1.6, 1.0)], 'plank', 'hull', 10, crease=30)
        slingshot(kit, (x, DECK + 1.0, z), name, pouch, 1.3)
        kit.mark(name, (x, DECK + 1.0, z))
    kit.mark('shooterA', (7.3, DECK + 1.02, -15.75))
    kit.mark('shooterB', (-7.2, DECK + 1.02, 16.85))
    kit.mark('handA', (-4.6, DECK + 0.02, 8.6))
    kit.mark('handB', (4.9, DECK + 0.02, -8.0))
    kit.mark('captain', (0.4, DECK + 0.02, 7.4))
    kit.mark('cageA', (7.5, DECK + 0.02, 3.4))
    kit.mark('cageB', (-7.6, DECK + 0.02, 5.6))
    kit.mark('cageC', (-6.55, DECK + 1.1, -4.3))
    for i, (x, z) in enumerate(((8.3, -4.6), (8.4, -5.8), (7.5, -5.3), (-8.4, 0.2), (-8.3, 1.3), (4.2, 9.4), (-3.4, -7.3), (8.2, 9.2), (-8.3, -9.8), (3.5, -7.6))):
        kit.mark(f'barrel{i}', (x, DECK + 0.02, z))
    coil(kit, (-8.2, DECK, 10.2), 0.75, 3)
    coil(kit, (8.2, DECK, -11.4), 0.7, 3)
    kit.box((-8.3, DECK + 0.55, -12.3), (0.75, 0.55, 0.7), 'deck', 'hull', 0.14, yaw=0.2)
    kit.box((8.4, DECK + 0.45, 7.0), (0.6, 0.45, 0.6), 'deck', 'hull', 0.14, yaw=-0.3)
    kit.tube([(-0.35, DECK + 9.3, -4.4), (-0.4, DECK + 12.6, -4.4)], [0.12, 0.08], 'plank', 'hull', 5)
    pennant(kit, (-0.4, DECK + 11.9, -4.35), 4.4, 1.3, 'flag', 'sail')
    t = math.atan2(DECK - low, slip1 - slip0)
    long = math.hypot(DECK - low, slip1 - slip0) / 2
    c, s = math.cos(t), math.sin(t)
    kit.solid_box((0, (DECK + low) / 2 - 0.4 * c, (slip0 + slip1) / 2 - 0.4 * s), (gap, 0.4, long + 0.12), pitch=t)
    kit.solid_box((0, DECK - 0.8, (-L + slip0) / 2), (W, 0.8, (L + slip0) / 2))
    for q in (1, -1):
        kit.solid_box((q * (gap + W) / 2, DECK - 0.8, (slip0 + L) / 2), ((W - gap) / 2, 0.8, (L - slip0) / 2))
        kit.solid_box((q * (gap - 0.1), DECK - 0.35, 17.6), (0.2, 0.85, 5.2))
        kit.solid_box((q * W, DECK + 0.85, 0), (0.2, 1.05, 21.0))
        kit.solid_box((q * 6.1, DECK + 0.6, -L), (1.8, 0.75, 0.15))
        kit.solid_box((q * 6.4, DECK + 0.6, L), (1.5, 0.75, 0.15))
        kit.solid_box((q * 8.7, DECK + 0.6, 21.75), (1.4, 0.75, 0.15), yaw=-q * 0.93)
        kit.solid_box((q * 8.7, DECK + 0.6, -21.75), (1.4, 0.75, 0.15), yaw=q * 0.93)
        kit.solid_box((q * (gap + 0.2), DECK + 2.6, 22.3), (0.4, 3.0, 0.4))
        kit.solid_box((q * (half + 0.45), DECK + 2.4, kick1 + 0.5), (0.36, 2.8, 0.36))
    a, b = DECK, rise(0.5)
    for (z0, y0), (z1, y1) in (((kick0, a), ((kick0 + kick1) / 2, b)), (((kick0 + kick1) / 2, b), (kick1, rise(1)))):
        t = math.atan2(y1 - y0, z0 - z1)
        long = math.hypot(y1 - y0, z1 - z0) / 2
        kit.solid_box((0, (y0 + y1) / 2 - 0.35 * math.cos(t), (z0 + z1) / 2 - 0.35 * math.sin(t)), (half, 0.35, long + 0.05), pitch=t)
    kit.solid_box((0, DECK + 1.7, 1.6), (2.65, 1.75, 4.3))
    kit.solid_box((0, DECK + 1.4, -4.4), (0.8, 1.5, 0.8))
    kit.solid_box((-7.3, DECK + 3.0, -16.6), (1.35, 3.0, 1.35))
    kit.solid_box((7.2, DECK + 3.0, 16.2), (1.35, 3.0, 1.35))
    kit.solid_box((7.3, DECK + 1.3, -17.0), (1.4, 1.3, 1.4))
    kit.solid_box((-7.2, DECK + 1.3, 15.6), (1.4, 1.3, 1.4))
    kit.solid_box((-8.3, DECK + 0.5, -12.3), (0.75, 0.5, 0.7), yaw=0.2)
    return {'reach': 2.6, 'detail': 230}


BARGE = [('hull', None, 0, 0, 0), ('crane', 'hull', 0, DECK, -4.4), ('flag', 'hull', -0.4, DECK + 11.9, -4.35), ('turretA', 'hull', 7.3, DECK + 1, -17.0), ('pouchA', 'turretA', 7.3, DECK + 3.65, -16.53), ('turretB', 'hull', -7.2, DECK + 1, 15.6), ('pouchB', 'turretB', -7.2, DECK + 3.65, 16.07)]
