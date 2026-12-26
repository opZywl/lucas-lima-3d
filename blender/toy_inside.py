from toy_shape import *

SIT = (-0.36, 1.0, 0.16)
NECK = (-0.36, 1.44, 0.11)
WHEEL = (-0.36, 1.36, -0.31)
LEAN = -0.44
ARM = 0.27
HANG = (0.0, 1.83, -0.5)


GAUGES = ((-0.36, 1.462, -0.53, 0.07), (-0.03, 1.44, -0.545, 0.054))


def gauge(p, x, y, z):
    return pitch(at(p, x, y, z), -0.34)


def dash(p):
    x, y, z = p
    d = box((x, y - F(1.33), z + F(0.6)), 0.69, 0.1, 0.13, 0.085)
    shelf = box((x, y - F(1.17), z + F(0.58)), 0.62, 0.09, 0.09, 0.06)
    d = join(d, shelf, 0.04)
    for gx, gy, gz, r in GAUGES:
        q = gauge(p, gx, gy, gz)
        d = join(d, cyl(q, r + 0.036, 0.075, 0.034, 'z'), 0.025)
    return d


def dials(p):
    d = None
    for x, y, z, r in GAUGES:
        a, b, c = gauge(p, x, y, z)
        e = egg((a, b, c - F(0.068)), r, r, 0.016)
        d = e if d is None else np.minimum(d, e)
    return d


def knobs(p):
    d = None
    for x in (0.2, 0.32, 0.44):
        e = egg(at(p, x, 1.34, -0.468), 0.032, 0.032, 0.024)
        d = e if d is None else np.minimum(d, e)
    for (x, y, z, r), turn in zip(GAUGES, (-0.7, 0.5)):
        q = gauge(p, x, y, z)
        tip = r * 0.66
        d = np.minimum(d, limb(q, (0, 0, 0.083), (tip * math.sin(turn), tip * math.cos(turn), 0.081), 0.012, 0.007))
    return d


def tilted(p, at_, angle):
    return pitch(at(p, *at_), angle)


def steering(p):
    x, y, z = p
    ring = torus(p, 0.165, 0.028, 'z')
    d = ring
    for a in (0.5 * math.pi, math.pi * 1.17, -math.pi * 0.17):
        q = roll(p, a)
        d = join(d, limb(q, (0, 0, -0.012), (0.155, 0, 0), 0.02), 0.015)
    return join(d, egg((x, y, z + F(0.01)), 0.052, 0.052, 0.035), 0.015)


def column(p):
    return limb(p, WHEEL, (WHEEL[0], WHEEL[1] - 0.13, WHEEL[2] - 0.26), 0.034)


def seats(p):
    x, y, z = both(p)
    base = box((x - F(0.36), y - F(0.88), z - F(0.12)), 0.235, 0.1, 0.26, 0.085)
    q = pitch((x - F(0.36), y - F(1.17), z - F(0.4)), 0.16)
    back = box(q, 0.235, 0.33, 0.085, 0.08)
    foot = box((x - F(0.36), y - F(0.74), z - F(0.14)), 0.16, 0.08, 0.2, 0.05)
    return join(join(base, back, 0.05), foot, 0.02)


def seat_trim(p):
    x, y, z = both(p)
    q = pitch((x - F(0.36), y - F(1.17), z - F(0.4)), 0.16)
    return slab(rect(q[0], q[1] - F(0.02), 0.12, 0.25, 0.09), q[2], 0.1, 0.02)


def bench(p):
    x, y, z = p
    chest = box((x - F(0.22), y - F(0.88), z - F(1.05)), 0.24, 0.2, 0.2, 0.05)
    return chest


def bench_lid(p):
    x, y, z = p
    return box((x - F(0.22), y - F(1.1), z - F(1.05)), 0.255, 0.05, 0.215, 0.04)


def rear_mirror(p):
    x, y, z = p
    d = box((x, y - F(1.8), z + F(0.56)), 0.12, 0.04, 0.022, 0.021)
    return np.minimum(d, limb(p, (0, 1.8, -0.57), (0, 1.88, -0.63), 0.013))


def charm(p):
    x, y, z = at(p, *HANG)
    string = limb((x, y, z), (0, 0, 0), (0, -0.075, 0), 0.0055)
    bead = ball((x, y + F(0.075), z), 0.013)
    return np.minimum(string, bead)


def charm_mark(p):
    x, y, z = at(p, *HANG)
    return slab(mark(x, y + F(0.14), 0.115, 1.7), z, 0.013, 0.008)


def torso(p):
    x, y, z = at(p, *SIT)
    chest = egg((x, y - F(0.22), z), 0.185, 0.25, 0.145)
    hips = egg((x, y - F(0.03), z + F(0.0)), 0.18, 0.12, 0.16)
    legs = limb((np.abs(x), y, z), (0.09, 0.0, -0.04), (0.1, 0.02, -0.34), 0.078)
    yoke = limb((np.abs(x), y, z), (0.0, 0.385, -0.03), (0.13, 0.35, -0.03), 0.066)
    return join(join(join(chest, hips, 0.05), legs, 0.04), yoke, 0.05)


def strings(p):
    x, y, z = at(p, *SIT)
    x = np.abs(x)
    d = limb((x, y, z), (0.036, 0.35, -0.135), (0.042, 0.23, -0.158), 0.008)
    return np.minimum(d, ball((x - F(0.042), y - F(0.225), z + F(0.158)), 0.013))


def hood_cloth(p):
    x, y, z = at(p, NECK[0], NECK[1] + 0.2, NECK[2])
    tip = np.maximum(z, 0)
    skull = egg((x, y - F(0.12) * tip, z), 0.19, 0.198, 0.19)
    collar = torus((x, y + F(0.165), z + F(0.01)), 0.1, 0.055)
    d = join(skull, collar, 0.05)
    face = egg((x, y + F(0.01), z + F(0.2)), 0.135, 0.145, 0.13)
    d = cut(d, face, 0.03)
    rim = norm(egg((x, y + F(0.01), z + F(0.2)), 0.138, 0.148, 0.133), skull) - F(0.021)
    return join(d, rim, 0.015)


def face(p):
    x, y, z = at(p, NECK[0], NECK[1] + 0.2, NECK[2])
    d = egg((x, y + F(0.005), z + F(0.012)), 0.15, 0.155, 0.15)
    nose = ball((x, y + F(0.03), z + F(0.163)), 0.02)
    return join(d, nose, 0.02)


def phones(p):
    x, y, z = at(p, NECK[0], NECK[1] + 0.2, NECK[2])
    band = np.maximum(norm(norm(x, y - F(0.005)) - F(0.209), (z + F(0.005)) * F(0.6)) - F(0.017), F(-0.02) - y)
    cups = egg((np.abs(x) - F(0.196), y + F(0.02), z + F(0.005)), 0.05, 0.09, 0.09)
    return join(band, cups, 0.01)


def eyes(p):
    x, y, z = at(p, NECK[0], NECK[1] + 0.2, NECK[2])
    return egg((np.abs(x) - F(0.052), y - F(0.012), z + F(0.152)), 0.019, 0.028, 0.013)


def sleeve(p):
    return limb(p, (0, 0, 0), (0, -ARM, 0), 0.06, 0.05)


def forearm(p):
    d = limb(p, (0, 0, 0), (0, -ARM + 0.045, 0), 0.05, 0.05)
    return np.minimum(d, torus((p[0], p[1] + F(ARM - 0.04), p[2]), 0.035, 0.02))


def hand(p):
    x, y, z = p
    fist = egg((x, y + F(0.015), z), 0.05, 0.052, 0.045)
    return join(fist, limb(p, (0.0, -0.01, -0.03), (0.045, -0.03, -0.035), 0.018), 0.015)
