from toy_shape import *

LUGS = 13


def polar(p):
    x, y, z = p
    return norm(y, z), np.arctan2(z, y), x


def tyre(p):
    r, _, x = polar(p)
    body = rect(r - F(0.383), x, 0.113, WIDE / 2 - 0.006, 0.1)
    bore = F(0.262) - r
    return meet(body, bore, 0.02)


def tread(p):
    r, a, x = polar(p)
    side = np.where(x >= 0, F(1), F(-1))
    turn = wrap(a + side * F(TAU / LUGS / 4) + F(0.16) * np.abs(x) / F(0.2) * F(TAU / LUGS), LUGS)
    arc = turn * r
    reach = np.abs(x) - F(0.112)
    crown = rect(r - F(0.49), reach, 0.05, 0.098, 0.03)
    bend = r + F(0.55) * np.maximum(np.abs(x) - F(0.12), 0) ** 2 / F(0.1)
    d = meet(crown, np.abs(arc) - F(0.083), 0.024)
    d = meet(d, bend - F(R), 0.02)
    shoulder = rect(r - F(0.45), np.abs(x) - F(0.192), 0.062, 0.028, 0.024)
    shoulder = meet(shoulder, np.abs(arc) - F(0.06), 0.02)
    return join(d, shoulder, 0.02)


def rim(p):
    r, a, x = polar(p)
    lip = norm(r - F(0.262), x - F(0.165)) - F(0.03)
    barrel = slab(np.abs(r - F(0.255)) - F(0.012), x - F(0.02), 0.15, 0.01)
    face = np.abs(x - F(0.085) - F(0.05) * (r / F(0.26)) ** 2) - F(0.022)
    disc = meet(face, r - F(0.255), 0.01)
    turn = wrap(a, 5)
    hole = egg((r * np.cos(turn) - F(0.168), r * np.sin(turn), x * F(0)), 0.052, 0.062, 0.05)
    hole = norm((r * np.cos(turn) - F(0.17)) / F(0.85), r * np.sin(turn)) - F(0.062)
    disc = cut(disc, hole, 0.014)
    return np.minimum(np.minimum(lip, barrel), disc)


def well(p):
    r, _, x = polar(p)
    return slab(r - F(0.25), x - F(0.02), 0.02, 0.01)


def cap(p):
    r, a, x = polar(p)
    dome = egg((x - F(0.1), r, x * F(0)), 0.07, 0.075, 0.075)
    return np.maximum(dome, F(0.09) - x)


def bolts(p):
    r, a, x = polar(p)
    turn = wrap(a + F(TAU / 10), 5)
    return egg((x - F(0.115), r * np.cos(turn) - F(0.108), r * np.sin(turn)), 0.026, 0.02, 0.02)


def back_plate(p):
    r, _, x = polar(p)
    return slab(r - F(0.2), x + F(0.1), 0.03, 0.02)


def coil(p):
    return cyl(p, 0.13, 0.26, 0.02)


def damper(p):
    return cyl(p, 0.042, 0.28, 0.02)


def axle(p):
    tube = limb(p, (-0.56, 0, 0), (0.56, 0, 0), 0.05)
    return join(tube, egg(at(p, 0.1), 0.15, 0.13, 0.14), 0.05)
