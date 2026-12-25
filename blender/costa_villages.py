from costa_gear import *

NORTH, WEST, EAST = math.pi, math.pi * 1.5, math.pi * 0.5


def house(s, x, z, yaw, kind='hut', share=0.6, near=None, size=1.22, deepest=None, **opt):
    w, l = opt.get('w', 6.4 if kind == 'hut' else 11.0), opt.get('l', 8.0 if kind == 'hut' else 18.0)
    y, low, abyss = s.seat(x, z, (w + 0.8) * size, (l + 0.8) * size, yaw, share, near)
    opt['depth'] = min(deepest or (4.5 if kind == 'hut' else 2.4), max(1.2, y - low + 1.0)) / size
    p = s.p
    with p.at((x, y, z), yaw, scale=size):
        made = (hall if kind == 'hall' else hut)(p, plain=True, **opt)
        feet = [p.world((u * w * 0.46, -opt['depth'] + 0.1, v * l * 0.47)) for u in (-1, 0, 1) for v in (-1, 0, 1) if u or v]
    if y - abyss > 3:
        ox, _, oz = p.world((0, 0, 0))
        for fx, fy, fz in feet:
            ground = s.under(fx - ox, fy, fz - oz, 16)
            if 0.4 < fy - ground < 15.5:
                p.beam(DARK, (fx - ox, ground - 0.8, fz - oz), (fx - ox, fy + 0.3, fz - oz), 0.62, taper=0.92, caps=False)
    for at in made.smoke:
        s.smoke(at, 1.4 if kind == 'hall' else 1.0)
    for v in (-0.3, 0.3):
        s.busy.append((x + math.sin(yaw) * v * l * size, z + math.cos(yaw) * v * l * size, (w / 2 + 1.2) * size))
    made.y = y
    return made


def watch(s, x, z, yaw, *size, color='red', sink=0.4, near=None):
    y = s.top(x, z) if near is None else s.top(x, z, near + 7)
    with s.p.at((x, y - sink, z), yaw):
        t = tower(s.p, *size, plain=True)
    s.flag(s_local(s, t.top), yaw, 3.4, 1.2, COLORS[color], 'pennant')
    s.busy.append((x, z, 3.4))


def cliff_hut(s, index, angle, y, w=5.0, l=5.6, turn=0.0, out=3.6, drop=7.5, size=1.2, **opt):
    r = max(s.skin(index, angle, y + q)[0] for q in (0.5, 2.5))
    cx, cz = s.axis(index, y)
    x, z = cx + math.sin(angle) * (r + out), cz + math.cos(angle) * (r + out)
    yaw = facing(math.sin(angle), math.cos(angle)) + turn
    wide, deep = w * size + 2.8, l * size + 2.6
    front = -deep / 2 + 0.4
    deck(s, (x, y, z), yaw, wide, deep, [(-wide / 2 + 0.6, front), (0, front), (wide / 2 - 0.6, front), (-wide / 2 + 0.6, 0.6), (wide / 2 - 0.6, 0.6)], index=index, drop=drop, fence='nwe')
    with s.p.at((x, y, z), yaw), s.p.at((0, 0, 0.7), scale=size):
        made = hut(s.p, w, l, base=0.0, wall=2.5, rise=4.4, horn=1.1, depth=0, plain=True, **opt)
    for at in made.smoke:
        s.smoke(at, 0.8)
    return x, z, yaw


def ledge(s, index, angle, y, w=6.0, d=4.6, out=1.6, drop=5.0, fence='nwe'):
    r, (cx, cz) = s.skin(index, angle, y)
    x, z = cx + math.sin(angle) * (r + out), cz + math.cos(angle) * (r + out)
    yaw = facing(math.sin(angle), math.cos(angle))
    deck(s, (x, y, z), yaw, w, d, [(-w / 2 + 0.4, -d / 2 + 0.3), (w / 2 - 0.4, -d / 2 + 0.3)], index=index, drop=drop, fence=fence)
    return x, z, yaw


def dock(s, index, angle, y=1.7, w=8.0, d=5.0, out=2.6):
    r, (cx, cz) = s.skin(index, angle, y + 0.8)
    x, z = cx + math.sin(angle) * (r + out), cz + math.cos(angle) * (r + out)
    yaw = facing(math.sin(angle), math.cos(angle))
    deck(s, (x, y, z), yaw, w, d)
    p = s.p
    with p.at((x, y, z), yaw):
        for px in (-w / 2 + 0.3, 0, w / 2 - 0.3):
            for pz in (-d / 2 + 0.2, d / 2 - 0.4):
                p.tube(DARK, [(px, -8, pz), (px, 1.1 if pz < 0 else -0.1, pz)], [0.3, 0.24], 7, True)
        ladder(p, (w / 2 + 0.1, -2.5, -0.6), (w / 2 + 0.1, 0.9, -0.6))
    return x, z, yaw


def spike(s, x, z, yaw, h=7.5, color='red', **k):
    y = s.top(x, z)
    if y is not None:
        banner(s, (x, y, z), yaw, h, color=color, **k)


def flame(s, x, z, h=2.1, size=0.35):
    y = s.top(x, z)
    if y is not None:
        torch(s, (x, y, z), h, size)


def brazier(s, x, z, size=0.7):
    y = s.top(x, z)
    if y is None:
        return
    p = s.p
    with p.at((x, y, z)):
        p.lathe('stone_wall', [(0.95, -0.9), (0.7, 0.7), (0.0, 0.7)], 7, 0.04)
        p.lathe(s.iron, [(0.3, 0.7), (0.82, 1.35), (0.0, 1.2)], 7)
    s.fire((x, y + 1.3, z), size)


def spot(at, yaw, x, z):
    c, s = math.cos(yaw), math.sin(yaw)
    return at[0] + x * c + z * s, at[1], at[2] - x * s + z * c


def village_a(s):
    look = facing(-0.45, -0.9)
    long_way = facing(-0.97, -0.22)
    big = house(s, -7.5, -6.5, long_way, 'hall', size=1.12, w=11.5, l=18.5)
    front, face = (-5.1, big.y - 0.35, -17.0), facing(0.22, -0.97)
    terrace(s, front, face, 23, 7.4, 6)
    for x in (-10.9, 10.9):
        torch(s, spot(front, face, x, -3.3), 2.6, 0.55)
    for x in (-5.4, 3.6):
        banner(s, spot(front, face, x, -3.4), face + math.pi, 7.8, 1.8, 4.2, 'red', emblem='dot')
    house(s, -24.5, -2.5, facing(-0.92, -0.4), w=6.0, l=7.6, cover='turf', skin=WARM, deepest=2.6)
    watch(s, 11.5, -9, look - 0.2, 11.5)
    house(s, 19.5, -8.5, facing(0.75, -0.66), w=5.2, l=6.4, rise=4.6, deepest=2.4)
    house(s, -30.5, -12, look + 0.25, near=45, w=5.4, l=6.4, rise=4.4, cover='turf')
    house(s, 25, -8.5, look - 0.3, near=27, w=5.0, l=6.0, rise=4.3)
    brazier(s, 7.5, -15, 0.8)
    spike(s, -21, -11, look, 8.5)
    first = trail(s, 0, 4.35, 2.35, 1.9, 26)
    stairs(s, first, lamps=4)
    second = trail(s, 0, 2.45, 4.0, 27, 45)
    stairs(s, second, lamps=5)
    third = trail(s, 0, 3.95, 1.45, 46, 62.5)
    stairs(s, third, lamps=5)
    fourth = trail(s, 0, 1.4, 3.05, 63.5, 81.5)
    stairs(s, fourth, lamps=6)
    cliff_hut(s, 0, 3.72, 58.0, cover='turf', skin=WARM)
    x, z, yaw = dock(s, 0, 4.5)
    pile_of_goods(s, (x, 1.7, z), yaw, 3)
    yb = s.top(-32.5, -17, 55)
    if yb:
        crane(s, (-32, yb, -16.5), look + 0.3, load='carga')
    ledge(s, 0, 1.22, 62.5, 6.0, 4.6)


def s_local(s, world):
    return (world[0] - s.at[0], world[1], world[2] - s.at[1])


def village_b(s):
    look = facing(-0.65, -0.76)
    house(s, -3.5, -8.5, facing(-0.98, -0.1), w=6.0, l=8.4, deepest=2.4)
    watch(s, 4, 1, look + 0.3, 7.5, 4.0, 3.0, color='yellow')
    spike(s, -9, -12, look, 7.0, 'yellow')
    brazier(s, 4.5, -12.5, 0.6)
    path = trail(s, 0, 3.7, 3.7 + 5.2, 22.5, 60.5)
    stairs(s, path, lamps=8)
    x, z, yaw = ledge(s, 0, 3.5, 22, 6.5, 5.0)
    crane(s, (x, 22, z), yaw - 0.4, 4.0, 4.6, load='rede_carga')
    cliff_hut(s, 0, 4.3, 38.0, w=4.6, l=5.0, cover='shingle')


def gonfalon(s, x, z, wide=5.4, tall=11.5, color='red'):
    p = s.p
    hit = s.ray((x, 22, z), (0, 1, 0), 40)
    roof = hit[0][1] if hit else 38.0
    y = roof - 2.6
    headed(p, (x - wide / 2 - 0.9, y, z), (x + wide / 2 + 0.9, y, z), 0.42, 0.46)
    for q in (-1, 1):
        for reach in (0.55, 1.5):
            above = s.ray((x + q * wide * 0.42 * reach, 24, z), (0, 1, 0), 40)
            p.rope((x + q * wide * 0.42, y, z), (x + q * wide * 0.42 * reach, (above[0][1] if above else roof) + 0.4, z), 0, 0.09, 4)
    s.flag((x, y - 0.2, z), math.pi, wide, tall, COLORS[color], 'banner', emblem='dot')


def village_portal(s):
    look = facing(0.4, -0.9)
    house(s, -21, 1.5, facing(-0.96, -0.28), w=6.4, l=12.5, cover='turf', skin=WARM, windows=3, deepest=2.6)
    watch(s, -9.5, -4, look, 9.5, color='blue')
    house(s, 3.5, 3, facing(0.35, -0.93), w=5.8, l=7.0, rise=4.8, deepest=2.6)
    house(s, 17, 2, facing(0.9, -0.4), w=5.0, l=6.0, rise=4.2, near=45, cover='turf', skin=WARM)
    spike(s, -27, -7, look, 8.0, 'blue')
    spike(s, -3.5, -9, look, 8.0, 'blue')
    brazier(s, -15, -11.5, 0.8)
    flame(s, 8.5, -2.5)
    yb = s.top(-9.5, -15.5)
    crane(s, (-9.5, yb or 52, -15), look - 0.5, load='carga')
    gonfalon(s, 1.0, -1.0)


def village_foz(s):
    look = facing(0.85, -0.5)
    house(s, 10, -9, facing(0.2, -0.98), w=6.4, l=9.0, deepest=2.6)
    house(s, 1, 0, facing(0.92, 0.38), w=5.6, l=7.2, cover='turf', skin=WARM, deepest=3)
    house(s, 21, 11, look - 0.4, near=31, w=5.4, l=6.2, rise=4.4)
    y = s.top(12, -18)
    rack(s, (13, s.top(13, -3) or 55, -3), look + 0.8, 4.6)
    crane(s, (10, y or 51, -19), facing(0.5, -0.85), load='rede_carga')
    spike(s, 18, -13, look, 7.5, 'green')
    flame(s, 16, -7)
    path = trail(s, 0, 1.0, 3.3, 32, 51.5)
    stairs(s, path, lamps=5)
    low = trail(s, 0, 2.9, 0.85, 1.9, 30)
    stairs(s, low, lamps=6)
    x, z, yaw = dock(s, 0, 3.05)
    pile_of_goods(s, (x - 1, 1.7, z), yaw, 4)


def village_fisher(s):
    look = facing(-0.64, -0.77)
    house(s, -11, -5, facing(-0.98, 0.1), w=6.2, l=8.6, cover='thatch', deepest=2.6)
    house(s, -0.5, 1, look + 0.35, w=5.4, l=6.4, rise=4.4, deepest=2.6)
    brazier(s, 1.5, -8, 0.6)
    rack(s, (-15, s.top(-15, 1) or 41, 1), look + 0.9, 4.4)
    rack(s, (-3, s.top(-3, -10) or 40, -10.5), look, 4.6, stuff='net')
    yb = s.top(-17, -11)
    crane(s, (-17, yb or 41, -11), facing(-0.8, -0.6), load='rede_carga')
    spike(s, 1, -12, look, 7.0, 'blue')
    flame(s, -7, -13)
    path = trail(s, 0, 4.2, 4.2 - 5.4, 1.9, 39)
    stairs(s, path, lamps=7)
    x, z, yaw = dock(s, 0, 4.35, w=9)
    pile_of_goods(s, (x, 1.7, z), yaw, 5)
    rack(s, (x - 0.5, 1.7, z + 1), yaw, 3.6, 2.0, 1)


def village_mesa(s):
    look = facing(-0.96, -0.27)
    house(s, 2, 3, look, 'hall', w=11.0, l=17.0)
    house(s, -12, -9, look + 0.35, w=6.2, l=7.4)
    house(s, -8, 14, look - 1.2, w=6.0, l=8.0, cover='turf', skin=WARM)
    house(s, 4, -12, look + 0.9, w=5.6, l=6.8, cover='turf')
    house(s, -14, 26, look - 0.2, near=18, w=5.4, l=6.2, rise=4.4)
    watch(s, 20, -23, look, 8.5, 4.2, 3.2)
    brazier(s, -15.5, 2.5, 0.8)
    spike(s, -16.5, -4, look, 8.0, emblem='dot')
    spike(s, -13.5, 7.5, look, 8.0, emblem='dot')
    flame(s, -18, -12)
    rack(s, (-17, s.top(-17, -8) or 28, -7), look + 1.2, 4.0)
    fence(s, [(-20, 0, -12), (-20.5, 0, -4), (-19, 0, 2), (-15, 0, 9)])
    yb = s.top(-18, -18)
    crane(s, (-17.5, yb or 26, -17), facing(-0.9, -0.5), load='carga')
    path = trail(s, 0, 5.45, 4.35, 17.5, 29.5)
    stairs(s, path, lamps=4)
    low = trail(s, 0, 4.2, 5.35, 1.9, 16.5)
    stairs(s, low, lamps=5)
    x, z, yaw = dock(s, 0, 4.1, w=9)
    pile_of_goods(s, (x, 1.7, z), yaw, 4)


def village_tower(s):
    look = facing(-0.98, 0.2)
    watch(s, -11, 6, look, 11.0, color='yellow')
    house(s, -6, 15, look - 0.3, w=5.6, l=6.8, rise=4.6)
    house(s, 1, -18, look + 0.3, near=53, w=5.6, l=6.6, cover='turf', skin=WARM)
    brazier(s, -17, 2, 0.8)
    spike(s, -17.5, 9, look, 7.5, 'yellow')
    path = trail(s, 0, 4.55, 4.55 - 5.0, 50.5, 78.5)
    stairs(s, path, lamps=7)
    cliff_hut(s, 0, 5.3, 40.0, cover='shingle')
    return ledge(s, 0, 4.7, 50, 6.5, 5.0)


def village_hall(s):
    look = facing(0.98, -0.2)
    house(s, 4, -4, look, 'hall', w=12.5, l=19, wall=3.6)
    house(s, 11, 9, look - 0.3, w=5.8, l=7.0, cover='turf', skin=WARM)
    house(s, 13, -16, look + 0.4, w=5.6, l=6.6)
    house(s, 18, 29, look - 0.1, near=49, w=6.0, l=7.0)
    brazier(s, 19, -9, 0.9)
    brazier(s, 19.5, -1, 0.9)
    spike(s, 20, -12, look, 9.0, 'red')
    spike(s, 20.5, 3, look, 9.0, 'red')
    path = trail(s, 0, 0.75, 2.5, 49.5, 75.5)
    stairs(s, path, lamps=5)
    low = trail(s, 0, 2.5, 0.8, 24, 48)
    stairs(s, low, lamps=6)
    cliff_hut(s, 0, 1.75, 40.0, cover='turf', skin=WARM)
    x, z, yaw = ledge(s, 0, 2.6, 24, 6.5, 5)
    crane(s, (x, 24, z), yaw + 0.3, load='carga')


def village_mill(s):
    look = facing(0.98, 0.2)
    y, low, _ = s.seat(9, 5, 7, 7)
    with s.p.at((9, y, 5), look, scale=1.25):
        m = mill(s.p, 10.5, depth=y - low + 1.5)
    s.busy.append((9, 5, 7.5))
    s.b.place('velas', m.axle, look, 1.25)
    house(s, 6, 14, look - 0.5, w=5.6, l=6.6, cover='turf', skin=WARM)
    spike(s, 18, 9, look, 7.0, 'yellow')
    flame(s, 16, 3)
    path = trail(s, 0, 1.2, 1.2 + 4.6, 58, 86)
    stairs(s, path, lamps=7)
    cliff_hut(s, 0, 1.45, 58.0, w=4.6, l=5.0)


def mill_sails(b):
    p = Pile(61)
    sails(p, 6, 6.2)
    b.proto('velas', p.objects('velas'), slice=0)
    b.mover('moinho', ['velas'], 'spin', axis='z', speed=0.42)


PLACES = {'vila_a': village_a, 'vila_b': village_b, 'portal': village_portal, 'foz': village_foz, 'pescador': village_fisher, 'mirante_mesa': village_mesa, 'torre': village_tower, 'salao': village_hall, 'moinho': village_mill}


def rim(s, target, y, index=0, away=0.8):
    dx, dz = target[0] - s.at[0], target[1] - s.at[1]
    cx, cz = s.axis(index, y)
    angle = math.atan2(dx - cx, dz - cz)
    r, _ = s.skin(index, angle, y)
    return (s.at[0] + cx + math.sin(angle) * (r + away), y, s.at[1] + cz + math.cos(angle) * (r + away))


def crossings(b, sites):
    p = Pile(77)
    span = Site.__new__(Site)
    span.b, span.p, span.at, span.rng = b, p, (0, 0), random.Random(5)
    ways = {}
    for one, two, ya, yb, away in (('vila_a', 'vila_b', 62.5, 60.5, 3.6), ('mirante_mesa', 'torre', 43.5, 50.0, 0.6), ('salao', 'moinho', 73.0, 84.0, 0.6)):
        if one not in sites or two not in sites:
            continue
        a, c = sites[one], sites[two]
        start = rim(a, c.at, ya, 1 if one == 'mirante_mesa' else 0, away)
        end = rim(c, a.at, yb, 0, 3.4 if two == 'torre' else 0.6)
        ways[one] = bridge(span, start, end)
        log(f'ponte {one} {two}: {np.linalg.norm(np.array(end) - np.array(start)):.0f} m')
    if ways:
        b.add(p.objects('pontes de corda'), slice=0)
    return ways


def settle(b, stacks):
    sites = {}
    for i, spec in enumerate(stacks):
        if spec['name'] not in PLACES:
            continue
        s = Site(b, spec, 20 + i)
        with s.open():
            PLACES[spec['name']](s)
        made = s.close()
        log(f'{spec["name"]}: vila com {s.p.triangles} triangulos, {len(s.p.names)} materiais')
        b.add(made, slice=0)
        sites[spec['name']] = s
    crossings(b, sites)
    return sites
