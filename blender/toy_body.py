from toy_shape import *


def shell(p):
    d = hull(p)
    d = cut(d, wells(p), 0.03)
    d = cut(d, cavity(p), 0.02)
    d = cut(d, openings(p), 0.008)
    d = cut(d, np.maximum(door_zone(p, 0.012), F(0.79) - np.abs(p[0]) - F(0.02)), 0.006)
    d = cut(d, np.maximum(door_zone(p, -0.05), F(0.45) - np.abs(p[0])), 0.02)
    d = cut(d, np.maximum(hood_zone(p, 0.012), F(1.165) - p[1]), 0.006)
    bay = box((p[0], p[1] - F(1.1), p[2] + F(1.22)), 0.5, 0.2, 0.31, 0.08)
    return cut(d, bay, 0.02)


def door(p):
    d = meet(hull(p), -hull(p) - F(0.075), 0.02)
    d = meet(d, door_zone(p, -0.004), 0.008)
    return cut(d, openings(p), 0.008)


def hood(p):
    x, y, z = p
    lift = F(0.03) * (1 - np.clip(np.abs(x) / F(0.62), 0, 1) ** 4)
    top = tub((x, y - lift, z)) - F(0.012)
    bulge = egg((x, y - F(1.285), z + F(1.17)), 0.4, 0.1, 0.5)
    top = join(top, bulge, 0.09)
    d = meet(top, hood_zone(p, -0.004), 0.03)
    return meet(d, F(1.18) - y, 0.01)


def stripe(p):
    d = meet(hull(p) - F(0.014), band(p), 0.012)
    d = np.maximum(d, -hull(p) - F(0.02))
    d = np.maximum(d, F(-1.44) - p[2])
    return cut(d, wells(p, 0.03), 0.01)


def stripe_body(p):
    return np.maximum(stripe(p), -door_zone(p, 0.012))


def stripe_door(p):
    return np.maximum(stripe(p), door_zone(p, -0.004))


def flare(p):
    x, y, z = both(p)
    away = np.abs(z) - F(AXLE)
    y = y - F(R)
    r = norm(y, away)
    lip = rect(r - F(ARCH + 0.035), x - F(0.9), 0.042, 0.15, 0.04)
    bead = norm(r - F(ARCH + 0.045), x - F(1.0)) - F(0.058)
    d = join(lip, bead, 0.03)
    low = F(0.09) + F(0.24) * ease(-0.1, 0.1, away)
    return meet(d, low - y, 0.045)


def gasket(name):
    f = WINDOWS[name]
    fat = {'porthole': 0.042}.get(name, 0.032)

    def g(p):
        d, zone = f(p)
        return np.maximum(norm(d - F(0.004), hull(p) - F(0.002)) - F(fat), zone)
    return g


def glass(name):
    f = WINDOWS[name]

    def g(p):
        d, _ = f(p)
        return hull(p) - F(0.012) * ease(0.0, 0.14, -d) + F(0.016)
    return g


def glass_keep(name):
    f = WINDOWS[name]

    def g(p):
        d, zone = f(p)
        return np.maximum(d - F(0.012), zone) < 0
    return g


def plate(p):
    x, y, z = p
    deck = box((x, y - F(0.6), z - F(0.05)), 0.47, 0.075, 1.42, 0.06)
    keel = box((x, y - F(0.53), z - F(0.1)), 0.25, 0.08, 0.95, 0.07)
    sills = box((np.abs(x) - F(0.76), y - F(0.6), z - F(0.0)), 0.07, 0.07, 0.6, 0.06)
    tank = cyl((x - F(0.0), y - F(0.52), z - F(0.75)), 0.13, 0.3, 0.05, 'x')
    return join(join(join(deck, keel, 0.04), sills, 0.02), tank, 0.03)


def mask(p):
    x, y, z = p
    pill = rect(x, y - F(1.0), 0.72, 0.2, 0.2)
    d = meet(tub(p) - F(0.035), pill, 0.03)
    return np.maximum(np.maximum(d, -tub(p) - F(0.03)), z + F(1.2))


def badge(p):
    x, y, z = p
    d = mark(x, y - F(1.0), 0.29, 1.6)
    return np.maximum(np.maximum(meet(tub(p) - F(0.056), d, 0.012), -tub(p)), z + F(1.2))


def engine(p):
    x, y, z = p
    block = box((x, y - F(1.02), z + F(1.2)), 0.2, 0.14, 0.24, 0.05)
    caps = None
    for k in (-0.17, 0.0, 0.17):
        c = cyl((np.abs(x) - F(0.13), y - F(1.14), z + F(1.2 + k)), 0.06, 0.05, 0.025)
        caps = c if caps is None else np.minimum(caps, c)
    return join(block, caps, 0.01)
