from toy_shape import *

TOP = 2.135


def speakers(p):
    x, y, z = both(p)
    d = box((x - F(0.335), y - F(TOP + 0.27), z - F(0.86)), 0.29, 0.27, 0.2, 0.05)
    for side in (1, -1):
        for cy, r in ((0.2, 0.185), (0.43, 0.075)):
            d = cut(d, cyl((x - F(0.335), y - F(TOP + cy), z - F(0.86 + side * 0.2)), r, 0.05, 0.01, 'z'), 0.015)
    return d


def cones(p):
    x, y, z = p
    x = np.abs(x) - F(0.335)
    z = np.abs(z - F(0.86))
    y = y - F(TOP + 0.2)
    r = norm(x, y)
    cone = slab(r - F(0.165), z - F(0.145) - F(0.17) * r, 0.02, 0.012)
    cone = np.maximum(cone, F(0.1) - z)
    ring = norm(r - F(0.166), z - F(0.186)) - F(0.021)
    tweet = egg((x, y - F(0.23), z - F(0.165)), 0.06, 0.06, 0.035)
    return np.minimum(np.minimum(cone, ring), tweet)


def dust_caps(p):
    x, y, z = p
    x = np.abs(x) - F(0.335)
    z = np.abs(z - F(0.86))
    return egg((x, y - F(TOP + 0.2), z - F(0.172)), 0.075, 0.075, 0.045)


def pole(p):
    d = limb(p, (0.0, 2.1, 0.36), (0.0, 3.05, 0.3), 0.022)
    return np.minimum(d, ball(at(p, 0, 3.07, 0.3), 0.042))


def pennant(p):
    x, y, z = at(p, 0.0, 2.82, 0.32)
    k = np.clip(z / F(0.78), 0, 1)
    d = np.maximum(np.abs(y) - F(0.21) * (1 - k * F(0.95)), z - F(0.74))
    return slab(np.maximum(d, F(0.012) - z), x, 0.013, 0.012)


def pennant_mark(p):
    x, y, z = at(p, 0.0, 2.82, 0.32)
    return slab(mark(z - F(0.2), y, 0.23, 1.5), x, 0.021, 0.006)


def antler(p):
    d = pipe(p, [(0.62, 2.03, -0.3), (0.72, 2.22, -0.28), (0.9, 2.38, -0.22), (0.95, 2.62, -0.14)], 0.056, 5, 0.034)
    for a, b in (((0.76, 2.27, -0.27), (0.7, 2.55, -0.36)), ((0.88, 2.37, -0.22), (1.14, 2.47, -0.24)), ((0.94, 2.52, -0.18), (1.1, 2.66, -0.1))):
        d = join(d, limb(p, a, b, 0.044, 0.033), 0.03)
    return d


def nose(p):
    return ball(at(p, 0, 0.985, -1.86), 0.155)


TREE = (-0.3, TOP, 0.62)


def tree(p):
    x, y, z = at(p, *TREE)
    r = norm(x, z)
    a = np.arctan2(z, x)
    d = None
    for low, high, wide in ((0.14, 0.58, 0.34), (0.4, 0.82, 0.27), (0.64, 1.04, 0.19)):
        k = np.clip((y - F(low)) / F(high - low), 0, 1)
        lobes = F(0.024) * np.cos(a * 7 + low * 9)
        cone = (r - (F(wide) * (1 - k) ** F(0.85) + lobes * (1 - k) + F(0.012))) * F(0.72)
        tier = meet(cone, np.abs(y - F((low + high) / 2)) - F((high - low) / 2), 0.04)
        d = tier if d is None else np.minimum(d, tier)
    return d


def tree_pot(p):
    x, y, z = at(p, *TREE)
    trunk = cyl((x, y - F(0.1), z), 0.05, 0.1, 0.01)
    pot = slab(norm(x, z) - F(0.12) - F(0.12) * (y - F(0.05)), y - F(0.06), 0.07, 0.02)
    return np.minimum(trunk, pot)


def tree_balls(p):
    x, y, z = at(p, *TREE)
    d = None
    for i in range(11):
        h = 0.2 + i * 0.066
        tier = min(range(3), key=lambda k: abs((0.2, 0.46, 0.7)[k] - h))
        low, high, wide = ((0.14, 0.58, 0.34), (0.4, 0.82, 0.27), (0.64, 1.04, 0.19))[tier]
        t = max(0, (h - low) / (high - low))
        r = wide * (1 - t) ** 0.85 + 0.005
        a = i * 2.4
        e = ball((x - F(r * math.cos(a)), y - F(h), z - F(r * math.sin(a))), 0.034)
        d = e if d is None else np.minimum(d, e)
    return d


def star(p):
    x, y, z = at(p, TREE[0], TREE[1] + 1.09, TREE[2])
    a = wrap(np.arctan2(x, y), 5)
    r = norm(x, y)
    u, v = r * np.cos(a), np.abs(r * np.sin(a))
    d = (u + v * F(1.35) - F(0.105)) / F(1.68)
    return slab(d, z, 0.028, 0.022)


def gift(center, half, angle):
    def f(p):
        q = yaw(at(p, *center), angle)
        return box(q, *half, 0.03)
    return f


def ribbon(center, half, angle, w=0.045):
    def f(p):
        q = yaw(at(p, *center), angle)
        x, y, z = q
        skin = box(q, half[0] + 0.012, half[1] + 0.012, half[2] + 0.012, 0.03)
        band = np.minimum(np.abs(x), np.abs(z)) - F(w)
        d = np.maximum(meet(skin, band, 0.008), -box(q, half[0] - 0.02, half[1] - 0.02, half[2] - 0.02, 0.03))
        top = (np.abs(x), y - F(half[1] + 0.05), z)
        bow = torus(yaw((top[0] - F(0.062), top[1], top[2]), 0), 0.045, 0.021, 'z')
        return np.minimum(np.minimum(d, bow), ball((x, y - F(half[1] + 0.03), z), 0.036))
    return f


BIG = ((0.33, TOP + 0.23, 0.72), (0.27, 0.22, 0.27), 0.16)
SMALL = ((0.3, TOP + 0.6, 0.74), (0.17, 0.14, 0.17), -0.5)
gift_big, bow_big = gift(*BIG), ribbon(*BIG)
gift_small, bow_small = gift(*SMALL), ribbon(*SMALL, 0.032)


def board(center, turn, lean, heel, grow=0.0, half=0.027):
    def f(p):
        x, y, z = at(p, *center)
        z, x = rot(z, x, turn)
        y, z = rot(y, z, lean)
        x, y = rot(x, y, heel)
        t = np.clip(z / F(0.98), -1, 1)
        wide = F(0.255) * np.sqrt(np.maximum(1 - np.abs(t) ** F(2.6), 0)) * (1 + F(0.12) * t) + F(grow)
        rise = y - F(0.13) * np.maximum(-t, 0) ** 3
        d = np.maximum((np.abs(x) - wide) * F(0.6), np.abs(z) - F(0.98))
        return slab(d, rise, half, 0.024)
    return f


BOARD_A = ((-0.34, TOP + 0.44, 0.42), 0.12, 0.42, 0.24)
BOARD_B = ((0.1, TOP + 0.36, 0.5), -0.14, 0.34, -0.2)
board_a, board_b = board(*BOARD_A), board(*BOARD_B)


def board_line(where, wide=0.05):
    center, turn, lean, heel = where
    skin = board(center, turn, lean, heel, 0.0, 0.034)

    def f(p):
        x, y, z = at(p, *center)
        z, x = rot(z, x, turn)
        y, z = rot(y, z, lean)
        x, y = rot(x, y, heel)
        return np.maximum(skin(p), np.abs(x) - F(wide))
    return f


def fins(p):
    d = None
    for center, turn, lean, heel in (BOARD_A, BOARD_B):
        x, y, z = at(p, *center)
        z, x = rot(z, x, turn)
        y, z = rot(y, z, lean)
        x, y = rot(x, y, heel)
        e = np.maximum(slab(norm(z - F(0.72), (y + F(0.06)) * F(0.8)) - F(0.11), x, 0.016, 0.014), y + F(0.02))
        d = e if d is None else np.minimum(d, e)
    return d


RING = (0.5, TOP + 0.3, 1.02)


def ring_float(p):
    q = yaw(pitch(at(p, *RING), -0.32), 0.18)
    return torus(q, 0.2, 0.098, 'z')


def ring_bands(p):
    q = yaw(pitch(at(p, *RING), -0.32), 0.18)
    a = wrap(np.arctan2(q[1], q[0]), 4)
    return meet(torus(q, 0.2, 0.106, 'z'), np.abs(a) - F(0.3), 0.012)


def cooler(p):
    x, y, z = at(p, 0.36, TOP + 0.15, 0.2)
    return box((x, y, z), 0.27, 0.15, 0.19, 0.045)


def cooler_lid(p):
    x, y, z = at(p, 0.36, TOP + 0.34, 0.2)
    lid = box((x, y, z), 0.285, 0.055, 0.205, 0.045)
    grip = pipe((x, y, z), [(-0.17, 0.03, 0), (-0.15, 0.12, 0), (0.15, 0.12, 0), (0.17, 0.03, 0)], 0.02, 3)
    return np.minimum(lid, grip)


def bedroll(p):
    x, y, z = at(p, 0.0, TOP + 0.19, 0.12)
    r = norm(y, z)
    d = slab(r - F(0.205), x, 0.6, 0.06)
    return d


def bedroll_ends(p):
    x, y, z = at(p, 0.0, TOP + 0.19, 0.12)
    r = norm(y, z)
    a = np.arctan2(y, z) / F(TAU)
    turn = r / F(0.066) - a
    line = np.abs(turn - np.round(turn)) * F(0.066) - F(0.012)
    return np.maximum(np.maximum(slab(line, np.abs(x) - F(0.6), 0.012, 0.005), r - F(0.15)), F(0.55) - np.abs(x))


def straps(p):
    x, y, z = at(p, 0.0, TOP + 0.19, 0.12)
    r = norm(y, z)
    return slab(np.abs(r - F(0.208)) - F(0.02), np.abs(x) - F(0.32), 0.038, 0.012)


LOGS = [(-0.5, 0.115), (-0.26, 0.115), (-0.38, 0.32)]


def logs(p):
    x, y, z = p
    d = None
    for i, (cx, cy) in enumerate(LOGS):
        e = slab(norm(x - F(cx), y - F(TOP + cy)) - F(0.122), z - F(0.86 + 0.03 * (i - 1)), 0.4, 0.02)
        d = e if d is None else np.minimum(d, e)
    return d


def log_ends(p):
    x, y, z = p
    d = None
    for i, (cx, cy) in enumerate(LOGS):
        r = norm(x - F(cx), y - F(TOP + cy))
        e = slab(r - F(0.097), np.abs(z - F(0.86 + 0.03 * (i - 1))) - F(0.4), 0.012, 0.008)
        d = e if d is None else np.minimum(d, e)
    return d


LANTERN = (0.38, TOP, 0.92)


def lantern(p):
    x, y, z = at(p, *LANTERN)
    r = norm(x, z)
    base = cyl((x, y - F(0.05), z), 0.15, 0.05, 0.03)
    top = slab(r - F(0.145) + F(0.5) * np.maximum(y - F(0.34), 0), y - F(0.38), 0.055, 0.02)
    d = np.minimum(base, top)
    a = wrap(np.arctan2(z, x), 4)
    post = norm(r * np.cos(a) - F(0.125), r * np.sin(a)) - F(0.017)
    d = np.minimum(d, np.maximum(post, np.abs(y - F(0.22)) - F(0.16)))
    ring = torus((x, y - F(0.5), z), 0.07, 0.017, 'z')
    return np.minimum(d, ring)


def flame(p):
    x, y, z = at(p, *LANTERN)
    return egg((x, y - F(0.21), z), 0.1, 0.12, 0.1)


TRUNK = (-0.31, TOP + 0.2, 0.72)
CAGE = (0.37, TOP, 0.86)
HAT = (-0.31, TOP + 0.4, 0.72)
BEND = [(0, -0.04, 0), (0.0, 0.2, -0.01), (0.03, 0.42, 0.01), (0.12, 0.6, 0.07), (0.27, 0.66, 0.13), (0.4, 0.58, 0.15)]


def trunk(p):
    x, y, z = at(p, *TRUNK)
    d = box((x, y, z), 0.32, 0.185, 0.24, 0.04)
    return cut(d, np.maximum(np.abs(y - F(0.06)) - F(0.008), F(0.215) - np.maximum(np.abs(x) - F(0.08), np.abs(z))), 0.006)


def trunk_bands(p):
    x, y, z = at(p, *TRUNK)
    skin = box((x, y, z), 0.333, 0.198, 0.253, 0.045)
    d = meet(skin, np.abs(np.abs(x) - F(0.2)) - F(0.03), 0.008)
    d = np.maximum(d, -box((x, y, z), 0.3, 0.165, 0.22, 0.03))
    lock = box((x, y - F(0.05), np.abs(z) - F(0.25)), 0.05, 0.06, 0.022, 0.012)
    return np.minimum(d, lock)


def hat_cone(p):
    return pipe(at(p, *HAT), BEND, 0.222, 6, 0.028)


def hat(p):
    x, y, z = at(p, *HAT)
    a = np.arctan2(z, x)
    r = norm(x, z)
    cone = np.maximum(hat_cone(p), -y)
    brim = slab(r - F(0.37), y - F(0.02) - F(0.42) * np.maximum(r - F(0.16), 0) ** 2 * (np.cos(a * 2 + F(0.6)) + F(0.35)), 0.017, 0.015)
    return join(cone, brim, 0.06)


def hat_band(p):
    x, y, z = at(p, *HAT)
    return meet(np.abs(hat_cone(p)) - F(0.016), np.abs(y - F(0.1)) - F(0.036), 0.008)


def spark(u, v, size):
    a = wrap(np.arctan2(u, v), 5)
    r = norm(u, v)
    return (r * np.cos(a) + np.abs(r * np.sin(a)) * F(1.35) - F(size)) / F(1.68)


def hat_stars(p):
    x, y, z = at(p, *HAT)
    tip = slab(spark(x - F(0.415), y - F(0.44), 0.1), z - F(0.15), 0.026, 0.02)
    tip = np.minimum(tip, limb((x, y, z), (0.4, 0.58, 0.15), (0.413, 0.5, 0.15), 0.01))
    skin = hat_cone(p) - F(0.014)
    for u, v, size in ((0.02, 0.24, 0.062), (-0.09, 0.37, 0.036), (0.1, 0.39, 0.03)):
        tip = np.minimum(tip, np.maximum(np.maximum(skin, spark(x - F(u), y - F(v), size)), F(0.0) - z))
    return tip


def cage(p):
    x, y, z = at(p, *CAGE)
    r = norm(x, z)
    a = wrap(np.arctan2(x, z) + F(TAU / 14), 7)
    u, v = r * np.cos(a), r * np.sin(a)
    rise = np.maximum(y - F(0.34), 0)
    bars = np.maximum(norm(norm(u, rise) - F(0.215), v) - F(0.0125), F(0.03) - y)
    d = np.minimum(bars, cyl((x, y - F(0.03), z), 0.24, 0.03, 0.02))
    d = np.minimum(d, torus((x, y - F(0.2), z), 0.217, 0.015))
    d = np.minimum(d, ball((x, y - F(0.56), z), 0.035))
    return np.minimum(d, torus((x, y - F(0.645), z), 0.062, 0.014, 'z'))


def owl(p):
    x, y, z = at(p, *CAGE)
    d = egg((x, y - F(0.19), z), 0.142, 0.14, 0.128)
    d = join(d, egg((x, y - F(0.355), z - F(0.012)), 0.142, 0.1, 0.122), 0.05)
    q = (np.abs(x), y, z)
    d = join(d, limb(q, (0.085, 0.42, -0.005), (0.125, 0.5, -0.015), 0.034, 0.008), 0.02)
    return d


def owl_wings(p):
    x, y, z = at(p, *CAGE)
    return egg((np.abs(x) - F(0.132), y - F(0.19), z + F(0.012)), 0.034, 0.115, 0.086)


def owl_eyes(p):
    x, y, z = at(p, *CAGE)
    return cyl((np.abs(x) - F(0.062), y - F(0.37), z - F(0.118)), 0.057, 0.018, 0.01, 'z')


def owl_pupils(p):
    x, y, z = at(p, *CAGE)
    return cyl((np.abs(x) - F(0.056), y - F(0.368), z - F(0.132)), 0.029, 0.012, 0.007, 'z')


def owl_beak(p):
    x, y, z = at(p, *CAGE)
    return egg((x, y - F(0.318), z - F(0.138)), 0.02, 0.034, 0.022)


def broom(p):
    return pipe(p, [(0.7, 2.24, -0.72), (0.72, 2.27, -0.2), (0.7, 2.23, 0.4), (0.7, 2.27, 1.16)], 0.026, 5)


def broom_band(p):
    x, y, z = at(p, 0.7, 2.27, 1.16)
    return np.minimum(torus((x, y, z), 0.036, 0.018, 'z'), torus((x, y, z - F(0.06)), 0.046, 0.018, 'z'))


def broom_brush(p):
    x, y, z = at(p, 0.7, 2.27, 1.14)
    k = np.clip(z / F(0.66), 0, 1)
    a = np.arctan2(y, x)
    wide = F(0.036) + F(0.075) * np.sin(np.minimum(k * F(2.5), F(math.pi * 0.62))) + F(0.022) * k
    comb = F(0.012) * np.cos(a * 11 + k * 2.4) * k
    tail = np.abs(z - F(0.33)) - F(0.32) - F(0.05) * np.cos(a * 11 + k * 2.4) * k
    return meet((norm(x, y) - wide - comb) * F(0.72), tail, 0.02)


def tome(center, half, angle):
    def f(p):
        x, y, z = yaw(at(p, *center), angle)
        d = box((x, y, z), *half, 0.014)
        return cut(d, box((x - F(0.03), y, z), half[0], half[1] - 0.016, half[2] + 0.05, 0.004), 0.004)
    return f


def leaves(books):
    def f(p):
        d = None
        for center, half, angle in books:
            x, y, z = yaw(at(p, *center), angle)
            e = box((x - F(0.0), y, z), half[0] - 0.016, half[1] - 0.012, half[2] - 0.014, 0.006)
            d = e if d is None else np.minimum(d, e)
        return d
    return f


TOMES = [((0.24, TOP + 0.055, 0.12), (0.235, 0.05, 0.165), 0.2), ((0.25, TOP + 0.15, 0.12), (0.2, 0.042, 0.15), -0.28), ((0.24, TOP + 0.228, 0.13), (0.17, 0.034, 0.125), 0.45)]
tome_a, tome_b, tome_c = (tome(*one) for one in TOMES)
pages = leaves(TOMES)
