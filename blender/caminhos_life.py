from caminhos_signs import *

GREEN = json.load(open(os.path.join(ROOT, 'blender', 'caminhos_green.json'), encoding='utf8'))


def spin(yaw, p):
    c, s = math.cos(yaw), math.sin(yaw)
    return np.array([p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c])


def lanterns(b, net):
    hub = {'north': 160, 'south': 160, 'west': 175, 'east': 200}
    for name in ('north', 'south', 'west', 'east', 'ring_nw', 'coast'):
        road = net[name]
        a, z = net.range[name]
        s, side = a + 16, 1
        while s < z - 10:
            u = road.half(s) + 1.35
            spot = clean(b, net, road, s, side, u, 9, 24, 1.0)
            if spot:
                x, y, q, at = spot
                tx, tz = road.dir(at)
                yaw = heading(tz * side, -tx * side)
                black = name in hub and math.hypot(x, q) < hub[name]
                if black:
                    b.place('lamp_black', (x, y, q), yaw)
                    b.glow((x, y + 3.6, q), '#e8eeff', 34)
                else:
                    snow = net.terrain.layer(3, x, q) > 0.4
                    b.place('lamp_post_snow' if snow else 'lamp_post', (x, y, q), yaw)
                    p = np.array([x, y, q]) + spin(yaw, (0, 3.5 - 0.33, -0.95))
                    b.place('lantern_road', p, yaw)
                    b.glow(p - np.array([0, 0.55, 0]), '#ffb066', 46)
                b.data['clear'].append(rounded((x, q, 1.6)))
            s += 26 if name in hub and math.hypot(*road.xz(s)) < hub[name] else 45
            side = -side


def drop(net, road, s, side):
    h = road.half(s)
    near, far = net.terrain.height(*road.flat(s, side * (h + 2.2))), net.terrain.height(*road.flat(s, side * (h + 7.5)))
    return near - far


def guards(b, net, c):
    for name in ('ring_nw', 'coast', 'north', 'south', 'west', 'east', 'summit'):
        road = net[name]
        a, z = net.range[name]
        for side in (-1, 1):
            run = []
            for s in list(road.steps(a + 6, z - 6, 2.6)) + [None]:
                risky = False
                if s is not None and not road.bridge(s, 3.5) and not any(p - 7 < s < q + 7 for p, q in road.tunnels):
                    x, y = road.flat(s, side * (road.half(s) + 1.0))
                    risky = drop(net, road, s, side) > (1.9 if name != 'summit' else 1.5) and not any(math.hypot(x - bx, y - by) < r for bx, by, r in b.busy) and net.free(x, y, 0.2)
                if risky:
                    run.append(s)
                    continue
                if len(run) > 3:
                    worst = max(drop(net, road, q, side) for q in run)
                    if (worst > 3.0 or max(abs(road.bend(q)) for q in run) > 0.016) and name != 'summit':
                        rail(b, net, c, road, run, side)
                    else:
                        for q in run:
                            x, y = road.flat(q, side * (road.half(q) + (0.85 if name != 'summit' else 0.5)))
                            b.place('guard_stone', (x, net.terrain.height(x, y) - 0.02, y), road.yaw(q) + c.rng.uniform(-0.2, 0.2), c.rng.uniform(0.85, 1.15), c.rng.uniform(0.8, 1.15))
                run = []


def rail(b, net, c, road, run, side):
    snowy = net.terrain.layer(3, *road.flat(run[0], side * 6)) > 0.4
    tips = []
    for i, s in enumerate(run):
        u = side * (road.half(s) + 0.95)
        p = road.ground(s, u)
        with c.at(p, basis=road.basis(s)):
            w = 0.25
            carve(c, (0, -0.5, 0), [(0, w), (1.2, w * 0.94), (1.23, w * 0.74), (1.32, w * 0.74), (1.35, w), (1.46, w * 0.95), (1.56, w * 0.25)], TIMBER, 0.2)
        tips.append(p)
        if snowy:
            cap(c, p + np.array([0, 1.04, 0]), 0.26, 0.26, 0.07)
    for k, (y, r) in enumerate(((0.74, 0.1), (0.38, 0.085))):
        for i in range(0, len(tips) - 1):
            p, q = tips[i], tips[i + 1]
            d = unit(q - p) * 0.12
            n = np.array([-d[2], 0, d[0]]) / 0.12 * 0.0
            c.log(p + np.array([0, y, 0]) - d + n, q + np.array([0, y, 0]) + d + n, r, r * 0.92, 'log_wall', 6, 1, 0.05, lip=0)
    for i in range(0, len(tips) - 1, 2):
        j = min(i + 2, len(tips) - 1)
        solid_box(b, tips[i] + np.array([0, 0.95, 0]), tips[j] + np.array([0, 0.95, 0]), 0.13, 1.3, 'wood', 0.12)


def stakes(b, net):
    for name in ('north', 'ring_nw', 'coast'):
        road = net[name]
        a, z = net.range[name]
        for i, s in enumerate(road.steps(a + 5, z - 5, 11)):
            for side in (-1, 1):
                x, q = road.flat(s, side * (road.half(s) + 0.62))
                if net.terrain.layer(3, *road.xz(s)) < 0.5 or road.bridge(s, 2) or any(p - 2 < s < e + 3 for p, e in road.tunnels) or not net.free(x, q, 0.1):
                    continue
                if any(math.hypot(x - bx, q - bz) < r for bx, bz, r in b.busy):
                    continue
                b.place('stake', (x, net.terrain.height(x, q), q), b.rng.uniform(0, 3), b.rng.uniform(0.9, 1.1), b.rng.uniform(0.85, 1.05))


def verge(b, net, pavement):
    r = b.rng
    for kind, x, y, z, yaw, w in pavement.pavers:
        b.place('paver_black' if kind == 'hub' else 'paver', (x, y + r.uniform(-0.002, 0.004), z), yaw + r.uniform(-0.01, 0.01), w / 0.9, r.uniform(0.82, 1.1))
    for x, y, z, yaw in pavement.kerbs:
        b.place('kerb', (x, y, z), yaw + r.uniform(-0.03, 0.03), 1.0, r.uniform(0.8, 1.12))
    for x, z, size in pavement.stones:
        b.place('stone_a' if r.random() < 0.5 else 'stone_b', (x, net.terrain.height(x, z) + 0.02, z), r.uniform(0, TAU), size, r.uniform(0.75, 1.15))
    for name, x, z, size in pavement.tufts:
        b.plant(name, x, z, scale=size)
    for species, spots in GREEN.items():
        for x, z, yaw, size, tint, *sink in spots:
            b.plant(species, x, z, yaw=yaw, scale=size, tint=tint, y=net.terrain.height(x, z) - sink[0] if sink else None)
    for name in ('north', 'south', 'west', 'east', 'ring_nw', 'coast'):
        road = net[name]
        a, z = net.range[name]
        s = a + 3
        while s < z - 3:
            side = r.choice((-1, 1))
            if not road.bridge(s, 1.5) and not any(p - 3 < s < q + 3 for p, q in road.tunnels) and not pavement.cut(name, s, side):
                for _ in range(r.randint(1, 3)):
                    q = s + r.uniform(-1.2, 1.2)
                    x, zed = road.flat(q, side * (road.half(q) + 1.0 + abs(r.gauss(0, 0.75))))
                    size = r.uniform(0.5, 1.9) ** 1.2
                    if net.free(x, zed, 0.1):
                        b.place('stone_a' if r.random() < 0.6 else 'stone_b', (x, net.terrain.height(x, zed) + 0.03 * size, zed), r.uniform(0, TAU), size, r.uniform(0.7, 1.15))
                if net.terrain.layer(3, *road.flat(s, side * 6)) < 0.2 and r.random() < 0.6:
                    species = 'beach_grass' if net.terrain.layer(4, *road.flat(s, side * 6)) > 0.3 else r.choice(('grass_tuft', 'grass_tuft', 'fern', 'flower_white', 'flower_yellow'))
                    for _ in range(r.randint(2, 4)):
                        x, zed = road.flat(s + r.uniform(-2, 2), side * (road.half(s) + r.uniform(1.0, 2.2)))
                        if net.free(x, zed, 0.4):
                            b.plant(species, x, zed, scale=r.uniform(0.7, 1.25), tint=r.uniform(0.85, 1.1))
            s += r.uniform(5, 13)


def oddments(b, net, c):
    items = [('coast', 60, 1, 'shrine'), ('coast', 560, -1, 'woodpile'), ('coast', 690, 1, 'shrine'), ('coast', 905, 1, 'well'), ('coast', 1130, 1, 'cart'), ('coast', 1290, -1, 'woodpile'), ('coast', 1400, 1, 'shrine'), ('ring_nw', 90, -1, 'woodpile'), ('ring_nw', 255, -1, 'shrine'), ('ring_nw', 350, 1, 'cairn'), ('ring_nw', 420, -1, 'woodpile'), ('east', 150, 1, 'shrine'), ('north', 128, 1, 'cairn'), ('west', 128, -1, 'cairn'), ('south', 128, 1, 'woodpile')]
    size = {'shrine': (1.0, 2.6), 'woodpile': (1.6, 2.7), 'well': (2.1, 4.2), 'cart': (2.6, 4.4), 'cairn': (0.8, 2.3)}
    for name, s, side, kind in items:
        road = net[name]
        room, off = size[kind]
        spot = clean(b, net, road, s, side, road.half(s) + off, 26, 17, room) or clean(b, net, road, s, -side, road.half(s) + off, 26, 17, room)
        if not spot:
            log(f'sem lugar para {kind} em {name} {s}')
            continue
        x, y, z, q = spot
        away = side if road.locate(x, z)[1] * side > 0 else -side
        snow = net.terrain.layer(3, x, z) > 0.4
        tx, tz = road.dir(q)
        yaw = heading(-tz * away, tx * away)
        with c.at((x, y, z), yaw=yaw):
            if kind == 'shrine':
                shrine(c, snow)
                b.glow((x, y + 0.75, z), '#ffb066', 9)
            elif kind == 'woodpile':
                woodpile(c, snow=snow)
            elif kind == 'well':
                well(c, 0.2 if snow else 0.0)
            elif kind == 'cart':
                cart(c)
            else:
                cairn(c, (0, 0, 0), (0.62, 0.5, 0.36, 0.25, 0.15), snow=snow)
        half = {'shrine': (0.5, 0.8, 0.45), 'woodpile': (1.2, 0.75, 0.6), 'well': (1.05, 1.0, 1.05), 'cart': (0.7, 0.6, 1.5), 'cairn': (0.5, 0.9, 0.5)}[kind]
        b.collider('box', (x, y + half[1], z), half, yaw=yaw, surface='wood' if kind in ('woodpile', 'cart') else 'stone')
        b.data['clear'].append(rounded((x, z, room + 0.8)))
        if kind == 'cart':
            for k, (dx, dz) in enumerate(((-1.6, -1.4), (-2.3, 0.2), (1.9, 1.1), (1.7, -1.6))):
                p = np.array([x, 0, z]) + spin(yaw, (dx, 0, dz))
                b.loose('hay' if k % 2 else 'barrel', (p[0], net.terrain.height(p[0], p[2]) + 0.01, p[2]), k * 1.3, group='cart')


def strung(b, c, road, s, lamps, drop):
    tops = []
    for side in (-1, 1):
        p = road.ground(s, side * 13.6)
        h = road.y(s) + 7.9 - p[1]
        w = 0.27
        with c.at(p, basis=road.basis(s)):
            for i in range(3):
                a = i * TAU / 3 + side
                c.block((0.5, 0.6, 0.38), MOSS, 0.07, 0.04, (math.cos(a) * 0.24, 0.02, math.sin(a) * 0.24), rotation(-a), scale=2, bottom=False)
            rings = [(0, w * 1.12)]
            for t in (0.3, 0.62, 0.9):
                y = 0.5 + h * t
                rings += [(y, w), (y + 0.03, w * 0.76), (y + 0.17, w * 0.76), (y + 0.2, w * 0.96)]
            carve(c, (0, -0.5, 0), rings + [(h + 0.9, w * 0.84), (h + 1.0, w * 1.06), (h + 1.2, w * 0.24)], TIMBER, 0.2)
            carve(c, (0, h * 0.62 + 0.24, 0), [(0, w * 1.02), (0.13, w * 1.02)], RED, 0.2, caps=(True, True))
        b.collider('cylinder', p + np.array([0, h / 2, 0]), radius=0.2, height=float(h), surface='wood')
        tops.append(p + np.array([0, h, 0]))
    path = np.array(sag(tops[0], tops[1], drop, 16))
    c.tube(path, 0.045, ROPE, 5, skew=0.7)
    for i in range(lamps):
        t = (i + 1) / (lamps + 1) * 16
        k = int(t)
        b.hang.append(('lantern_road', path[k] + (path[k + 1] - path[k]) * (t - k), road.yaw(s) + (i % 2 - 0.5) * 0.3, 1.0 if i % 2 else 1.25))


LEDGES = [(127, -1, 11.6, 1.25), (143, 1, 12.6, 1.05), (160, -1, 12.2, 1.75), (174, 1, 12.8, 1.35), (186, -1, 13.4, 1.5), (190, 1, 12.2, 1.6), (207, -1, 12.2, 1.3), (214, 1, 13.0, 1.55)]


def cutting(b, net, c):
    road = net['east']
    for i, (s, side, u, r) in enumerate(LEDGES):
        for k, (along, away, size, tall) in enumerate(((0, 0, 1, 0.92), (r * 1.25, 0.9, 0.7, 0.8), (-r * 1.2, 0.5, 0.55, 0.62), (r * 0.5, -r * 0.95, 0.36, 0.6))):
            p = road.ground(s + along, side * (u + away))
            if net.free(p[0], p[2], 0.2):
                c.boulder(r * size, MOSS if k % 2 else ROCK, 2 if size > 0.5 else 1, (1.15, tall, 0.95), 0.24, p + np.array([0, r * size * 0.14, 0]), seed=11.0 + i * 5.3 + k * 1.7, flat=0.55, scale=2)
    strung(b, c, road, 151, 5, 1.5)
    strung(b, c, road, 199, 5, 1.5)


def build(b, net, pavement, c):
    lanterns(b, net)
    milestones(b, net, c)
    oddments(b, net, c)
    guards(b, net, c)
    stakes(b, net)
    verge(b, net, pavement)
    cutting(b, net, c)
