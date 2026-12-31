from caminhos_props import *

CREAM, INK = '#f6e7c6', '#2c1d10'
PLACES = {
    'christmas': 'CHRISTMAS||NATAL', 'beach': 'BEACH||PRAIA', 'highlands': 'HIGHLANDS||SERRA', 'plaza': 'PLAZA||PRAÇA',
    'lighthouse': 'LIGHTHOUSE||FAROL', 'summit': 'SUMMIT||TOPO', 'lookout': 'LOOKOUT||MIRANTE', 'mystic': 'MYSTIC||MÍSTICO',
}


def arrow(c, long=2.3, tall=0.46, thick=0.1, m=TIMBER, trim=PALE):
    x0, x1 = -long * 0.42, long * 0.58
    h = tall / 2
    pts = [(x0 + 0.14, 0), (x0, -h), (x1 - 0.36, -h * 1.04), (x1 - 0.34, -h * 1.36), (x1, 0), (x1 - 0.34, h * 1.36), (x1 - 0.36, h * 1.04), (x0, h)]
    c.slab(pts, thick, m, 0.022)
    for y in (-h * 0.82, h * 0.82):
        for z in (-1, 1):
            c.beam((x0 + 0.06, y, z * (thick / 2 + 0.006)), (x1 - 0.44, y, z * (thick / 2 + 0.006)), 0.03, 0.045, trim, 0.0, ends=False, up=(0, 1, 0))


def signpost(c, b, at, boards, h=3.9, snow=False, light=True, accent=RED):
    x, y, z = at
    with c.at((x, y, z)):
        for i in range(5):
            a = i * TAU / 5
            c.block((0.62, 0.75, 0.46), MOSS if i % 2 else ROCK, 0.1, 0.05, (math.cos(a) * 0.42, 0.0, math.sin(a) * 0.42), rotation(-a), scale=2, bottom=False)
        w = 0.4
        carve(c, (0, -0.4, 0), [(0, w * 1.1), (1.04, w), (1.12, w * 0.8), (1.2, w * 1.02), (h + 0.4, w * 0.84), (h + 0.48, w * 0.66), (h + 0.56, w * 0.9), (h + 0.66, w * 0.9)], TIMBER, 0.18)
        carve(c, (0, 1.05, 0), [(0, w * 1.02), (0.12, w * 1.02)], accent, 0.18, caps=(True, True))
        tier(c, 0.62, 0.55, h + 0.34, 0.12 if snow else 0.0)
        if snow:
            cap(c, (0, 0.34, 0), 1.25, 1.25, 0.13)
    top = h - 0.42
    for k, (place, yaw) in enumerate(boards):
        q = y + top - k * 0.62
        d = np.array([-math.sin(yaw), 0, -math.cos(yaw)])
        n = np.cross(d, (0, 1, 0))
        basis = np.stack([d, np.array([0, 1.0, 0]), n], 1)
        tilt = c.rng.uniform(-0.035, 0.035)
        off = 0.26 if k % 2 == 0 else -0.26
        o = np.array([x, q, z]) + n * off
        with c.at(o, basis=basis @ rotation(0, 0, tilt)):
            arrow(c)
            if snow:
                cap(c, (0.05, 0.22, 0), 1.7, 0.16, 0.07)
        for side in (-1, 1):
            face = o + n * side * 0.056 + d * 0.06
            b.text(PLACES[place], face, heading(*(n * side)[[0, 2]]), 0.34, CREAM, width=1.62, glow=0.35)


def signs(b, net, c):
    coast, north, south, west, east, nw = (net[k] for k in ('coast', 'north', 'south', 'west', 'east', 'ring_nw'))
    snow = lambda x, z: net.terrain.layer(3, x, z) > 0.4

    def way(road, s, sign):
        t = np.array(road.xz(min(max(s + sign * 14, 0), road.length))) - np.array(road.xz(s))
        return heading(*t)

    def put(road, s, u, boards):
        x, z = road.flat(s, u)
        signpost(c, b, (x, net.terrain.height(x, z), z), boards, snow=snow(x, z))
        b.data['colliders'].append({'shape': 'cylinder', 'at': rounded((x, net.terrain.height(x, z) + 1.8, z)), 'quat': [0, 0, 0, 1], 'radius': 0.32, 'height': 4.4, 'surface': 'wood'})
        b.data['clear'].append(rounded((x, z, 3.2)))
        b.busy.append((x, z, 4.0))
    s, _ = coast.locate(22, 270)
    put(coast, s, 7.6, [('plaza', way(south, south.length, -1)), ('lighthouse', way(coast, s, 1)), ('highlands', way(coast, s, -1))])
    s, _ = coast.locate(383, 14)
    put(coast, s - 13, -6.6, [('christmas', way(coast, s, 1)), ('mystic', way(east, east.length, -1)), ('plaza', way(east, east.length, -1)), ('beach', way(coast, s, -1))])
    s, _ = coast.locate(222, 267)
    put(coast, s - 9, 6.4, [('lighthouse', way(net['lighthouse'], 6, 1)), ('lookout', way(coast, s, 1)), ('beach', way(coast, s, -1))])
    s = net.range['ring_nw'][1]
    put(nw, s - 7, 6.4, [('summit', way(net['summit'], 12, 1)), ('highlands', way(nw, s - 10, 1)), ('christmas', way(nw, s, -1))])
    s = net.range['coast'][0]
    put(coast, s + 7, -6.2, [('beach', way(coast, s, 1)), ('highlands', way(coast, s + 14, -1))])
    s = net.range['west'][1]
    put(west, s - 9, 6.6, [('highlands', way(west, s - 14, 1)), ('plaza', way(west, s, -1))])
    s = net.range['north'][1]
    put(north, s - 8, 7.0, [('christmas', way(north, s - 14, 1)), ('plaza', way(north, s, -1))])
    s = net.range['ring_nw'][0]
    put(nw, s + 8, 6.4, [('highlands', way(nw, s, 1)), ('christmas', way(nw, s + 14, -1))])
    s = net.range['coast'][1]
    put(coast, s - 8, 6.6, [('christmas', way(coast, s - 14, 1)), ('lookout', way(coast, s, -1))])
    for road, place in ((north, 'christmas'), (south, 'beach'), (west, 'highlands'), (east, 'mystic')):
        s = net.range[road.name][0]
        boards = [(place, way(road, s, 1))] + ([('lookout', way(road, s, 1))] if place == 'mystic' else [])
        put(road, s + 7, road.half(s) + 2.6, boards)


def milestones(b, net, c):
    marks = [('coast', 150, 1, 'beach'), ('coast', 520, -1, 'lighthouse'), ('coast', 760, 1, 'lookout'), ('coast', 1060, -1, 'christmas'), ('coast', 1330, 1, 'christmas'), ('ring_nw', 110, -1, 'highlands'), ('ring_nw', 300, 1, 'highlands')]
    goals = {'beach': ('coast', 460), 'lighthouse': ('coast', None), 'lookout': ('coast', None), 'christmas': ('coast', net.range['coast'][1]), 'highlands': ('ring_nw', net.range['ring_nw'][1])}
    coast = net['coast']
    for name, s, side, place in marks:
        road = net[name]
        goal = goals[place][1]
        if place == 'lighthouse':
            goal = coast.locate(222, 267)[0]
        if place == 'lookout':
            goal = coast.locate(383, 14)[0]
        metres = int(round(abs(goal - s) / 10.0) * 10)
        spot = clean(b, net, road, s, side, road.half(s) + 1.9, 16)
        if not spot:
            continue
        x, y, z, q = spot
        yaw = road.yaw(q) + (0 if side > 0 else math.pi) + math.pi / 2 * 0
        base = road.basis(q) @ rotation(math.pi / 2 if side < 0 else -math.pi / 2)
        with c.at((x, y, z), basis=base):
            milestone(c, net.terrain.layer(3, x, z) > 0.4)
        face = np.array([x, y, z]) + base @ np.array([0, 0.58, 0.145])
        en, pt = PLACES[place].split('||')
        b.text(f'{en}||{pt}', face, heading(*(base @ np.array([0, 0, 1.0]))[[0, 2]]), 0.1, INK, width=0.42)
        b.text(f'{metres} M', face - np.array([0, 0.17, 0]), heading(*(base @ np.array([0, 0, 1.0]))[[0, 2]]), 0.15, INK, width=0.4)
        del yaw


def clean(b, net, road, s, side, u, reach=20, tilt=14, room=1.4):
    best = None
    for d in np.arange(-reach, reach + 0.1, 2.0):
        q = s + d
        if not 2 < q < road.length - 2 or road.bridge(q, 6) or any(a - 9 < q < z + 9 for a, z in road.tunnels):
            continue
        x, z = road.flat(q, side * u)
        if any(math.hypot(x - bx, z - bz) < r + room for bx, bz, r in b.busy) or not net.free(x, z, 0.3):
            continue
        y = net.terrain.height(x, z)
        steep = net.terrain.slope(x, z)
        if steep > tilt or abs(y - road.y(q)) > 0.7:
            continue
        cost = steep + abs(d) * 0.35
        if best is None or cost < best[0]:
            best = (cost, x, y, z, q)
    if not best:
        return None
    b.busy.append((best[1], best[3], room))
    return best[1:]
