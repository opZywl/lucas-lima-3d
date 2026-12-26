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
