from toy_sdf import *

R = 0.54
WIDE = 0.42
AXLE = 1.3
SEAT = 0.82
ARCH = 0.61

TUB = [(-1.6, 0.76), (-1.665, 0.98), (-1.63, 1.15), (-1.51, 1.235), (-0.8, 1.3), (1.5, 1.3), (1.6, 1.17), (1.59, 0.76), (1.42, 0.6), (-1.34, 0.6)]
CAB = [(-0.79, 1.15), (-0.685, 1.86), (1.21, 1.84), (1.505, 1.15)]
DOOR = [(-0.56, 0.72), (-0.56, 1.36), (-0.515, 1.79), (0.36, 1.79), (0.4, 1.36), (0.4, 0.72)]
SIDE = [(-0.46, 1.5), (-0.42, 1.78), (0.29, 1.78), (0.31, 1.5)]
SCREEN = (0.0, 1.65, 0.69, 0.205, 0.11)
REAR = (0.0, 1.67, 0.6, 0.175, 0.11)
PORT = (0.87, 1.64, 0.175)


def ease(a, b, t):
    k = np.clip((t - F(a)) / F(b - a), 0, 1)
    return k * k * (3 - 2 * k)


def tub(p):
    x, y, z = p
    side = poly(z, y, TUB) - F(0.07)
    puff = F(0.05) * ((y - F(1.02)) / F(0.42)) ** 2 + F(0.05) * ease(-0.7, -1.75, z) + F(0.03) * ease(1.0, 1.75, z)
    plan = rect(np.abs(x) + puff, z + F(0.02), 0.86, 1.72, 0.26)
    return meet(side, plan, 0.12)


def cab(p):
    x, y, z = p
    side = poly(z, y, CAB) - F(0.06)
    flank = np.abs(x) + F(0.035) * ((y - F(1.62)) / F(0.32)) ** 2 - F(0.815)
    return meet(side, flank, 0.16)


def roof(p):
    x, y, z = p
    y, z = rot(y - F(1.985), z - F(0.255), -0.03)
    crown = F(0.055) * (1 - (x / F(0.86)) ** 2) * (1 - (z / F(1.16)) ** 2)
    plan = rect(x, z, 0.875, 1.13, 0.28)
    return slab(plan, y - crown, 0.088, 0.082)


def hull(p):
    return join(tub(p), cab(p), 0.05)


def windscreen(p):
    return rect(p[0] - F(SCREEN[0]), p[1] - F(SCREEN[1]), *SCREEN[2:]), p[2] + F(0.2)


def backlight(p):
    return rect(p[0] - F(REAR[0]), p[1] - F(REAR[1]), *REAR[2:]), F(0.95) - p[2]


def door_window(p):
    return poly(p[2], p[1], SIDE) - F(0.07), F(0.45) - np.abs(p[0])


def porthole(p):
    return norm(p[2] - F(PORT[0]), p[1] - F(PORT[1])) - F(PORT[2]), F(0.45) - np.abs(p[0])


WINDOWS = {'windscreen': windscreen, 'backlight': backlight, 'door_window': door_window, 'porthole': porthole}


def openings(p, grow=0.0):
    out = None
    for f in WINDOWS.values():
        d, zone = f(p)
        d = np.maximum(d - F(grow), zone)
        out = d if out is None else np.minimum(out, d)
    return out


def wells(p, grow=0.0, inner=0.5):
    x, y, z = p
    d = None
    for c in (-AXLE, AXLE):
        r = norm(z - F(c), y - F(R)) - F(ARCH + grow)
        d = r if d is None else np.minimum(d, r)
    return meet(d, F(inner - grow) - np.abs(x), 0.04)


def door_zone(p, grow=0.0):
    x, y, z = p
    d = poly(z, y, DOOR) - F(0.1)
    d = meet(d, F(0.775) - norm(z + F(AXLE), y - F(R)), 0.05)
    return np.maximum(d - F(grow), F(0.4) - np.abs(x))


def hood_zone(p, grow=0.0):
    x, y, z = p
    return np.maximum(rect(x, z + F(1.22), 0.62 + grow, 0.36 + grow, 0.14), F(1.05) - y)


def cavity(p):
    x, y, z = p
    room = box((x, y - F(1.28), z - F(0.33)), 0.725, 0.6, 1.07, 0.1)
    return cut(room, wells(p, 0.05, 0.5), 0.03)


def band(p):
    return np.abs(p[1] - F(1.235)) - F(0.062)
