from toy_shape import *

LAMP = (0.51, 1.0, -1.73)
TAIL = (0.69, 0.99, 1.645)
BAR = [(-0.45, 2.15, -0.68), (-0.15, 2.165, -0.71), (0.15, 2.165, -0.71), (0.45, 2.15, -0.68)]
SPARE = (0.0, 0.99, 1.85)
WHIP = (-0.72, 1.33, 1.46)
PIPE = [(0.4, 0.5, 1.42), (0.55, 0.42, 1.62), (0.605, 0.385, 1.88)]


def front_bumper(p):
    x, y, z = p
    bow = z + F(1.83) - F(0.16) * (x / F(0.6)) ** 2
    roll_ = norm(y - F(0.68), bow) - F(0.125)
    d = meet(roll_, np.abs(x) - F(0.575), 0.11)
    pads = box((np.abs(x) - F(0.27), y - F(0.7), bow + F(0.03)), 0.05, 0.15, 0.13, 0.045)
    return join(d, pads, 0.03)


def rear_bumper(p):
    x, y, z = p
    bow = z - F(1.72) + F(0.1) * (x / F(0.6)) ** 2
    return meet(norm(y - F(0.64), bow) - F(0.12), np.abs(x) - F(0.575), 0.105)


def hooks(p):
    x, y, z = both(p)
    front = torus((x - F(0.47), y - F(0.6), z + F(1.93)), 0.062, 0.026, 'x')
    back = torus((x - F(0.47), y - F(0.56), z - F(1.83)), 0.058, 0.025, 'x')
    return np.minimum(front, back)


def skid(p):
    x, y, z = p
    y, z = rot(y - F(0.57), z + F(1.62), 0.42)
    d = box((x, y, z), 0.4, 0.035, 0.2, 0.034)
    for k in (-0.2, 0.0, 0.2):
        d = join(d, limb((x, y, z), (k, -0.03, -0.12), (k, -0.03, 0.12), 0.022), 0.015)
    return d


def lamp_ring(p):
    x, y, z = both(p)
    a, b, c = LAMP
    d = norm(norm(x - F(a), y - F(b)) - F(0.158), (z - F(c + 0.0)) * F(0.8)) - F(0.036)
    cup = cyl((x - F(a), y - F(b), z - F(c + 0.05)), 0.15, 0.05, 0.02, 'z')
    return np.minimum(d, cup)


def lamp_lens(p):
    x, y, z = both(p)
    a, b, c = LAMP
    return egg((x - F(a), y - F(b), z - F(c + 0.01)), 0.142, 0.142, 0.075)


def tail_pod(p):
    x, y, z = both(p)
    a, b, c = TAIL
    return slab(rect(x - F(a), y - F(b), 0.105, 0.215, 0.1), z - F(c + 0.02), 0.066, 0.03)


def button(at_, r, deep, axis='z'):
    a, b, c = at_

    def f(p):
        x, y, z = both(p)
        s = (r, r, deep) if axis == 'z' else (deep, r, r)
        return egg((x - F(a), y - F(b), z - F(c)), *s)
    return f


tail_red = button((TAIL[0], TAIL[1] + 0.095, TAIL[2] + 0.078), 0.088, 0.05)
tail_amber = button((TAIL[0], TAIL[1] - 0.052, TAIL[2] + 0.078), 0.058, 0.04)
tail_white = button((TAIL[0], TAIL[1] - 0.148, TAIL[2] + 0.078), 0.04, 0.032)


def turn_front(p):
    x, y, z = both(p)
    d = limb((x, y, z), (0.775, 1.15, -1.61), (0.84, 1.15, -1.5), 0.045)
    return d


def stop_lamp(p):
    x, y, z = p
    return slab(rect(x, y - F(1.955), 0.17, 0.034, 0.033), z - F(1.375), 0.03, 0.02)


def bar(p):
    x, y, z = p
    d = pipe(p, [(-0.64, 2.02, -0.55), (-0.61, 2.1, -0.62), (-0.45, 2.13, -0.655), (0, 2.145, -0.69), (0.45, 2.13, -0.655), (0.61, 2.1, -0.62), (0.64, 2.02, -0.55)], 0.032, 4)
    for a, b, c in BAR:
        cup = egg((x - F(a), y - F(b), z - F(c + 0.035)), 0.102, 0.102, 0.085)
        cup = meet(cup, F(c - 0.012) - z, 0.02)
        d = np.minimum(d, cup)
    return d


def bar_lens(p):
    x, y, z = p
    d = None
    for a, b, c in BAR:
        e = egg((x - F(a), y - F(b), z - F(c - 0.005)), 0.08, 0.08, 0.036)
        d = e if d is None else np.minimum(d, e)
    return d


def rack(p):
    x, y, z = both(p)
    tilt = y + F(0.03) * (z - F(0.55))
    ring = np.abs(rect(x, z - F(0.55), 0.71, 0.76, 0.2))
    d = norm(ring, tilt - F(2.2)) - F(0.035)
    low = norm(ring, tilt - F(2.12)) - F(0.022)
    d = np.minimum(d, low)
    for c in (-0.02, 0.36, 0.74, 1.12):
        d = np.minimum(d, slab(rect(tilt - F(2.12), z - F(c), 0.018, 0.055, 0.017), x, 0.71, 0.01))
    for c in (-0.02, 0.55, 1.12):
        d = np.minimum(d, limb((x, tilt, z), (0.71, 2.02, c), (0.71, 2.2, c), 0.034))
    return d


def snorkel(p):
    d = pipe(p, [(0.8, 1.15, -1.06), (0.885, 1.22, -1.05), (0.91, 1.34, -0.97), (0.91, 1.48, -0.87), (0.91, 1.85, -0.79), (0.92, 2.08, -0.77)], 0.05, 5)
    x, y, z = at(p, 0.92, 2.17, -0.79)
    head = box((x, y, z), 0.078, 0.08, 0.095, 0.05)
    return join(d, head, 0.03)


def snorkel_mouth(p):
    x, y, z = at(p, 0.92, 2.172, -0.882)
    return box((x, y, z), 0.052, 0.052, 0.013, 0.012)


def mirror(p):
    x, y, z = p
    arm = limb(p, (0.82, 1.42, -0.47), (1.0, 1.47, -0.5), 0.028)
    y, z = y - F(1.54), z + F(0.51)
    pod = box((x - F(1.03), y, z), 0.092, 0.125, 0.06, 0.056)
    return join(arm, pod, 0.02)


def mirror_face(p):
    x, y, z = p
    return slab(rect(x - F(1.03), y - F(1.54), 0.068, 0.1, 0.05), z + F(0.45), 0.008, 0.006)


def handle(p):
    x, y, z = p
    return limb((x - F(0.865), y, z), (0, 1.12, 0.22), (0, 1.12, 0.36), 0.028)


def step(p):
    x, y, z = both(p)
    d = limb((x - F(0.93), y - F(0.46), z), (0, 0, -0.5), (0, 0, 0.5), 0.062)
    for c in (-0.32, 0.32):
        d = join(d, limb((x, y, z), (0.7, 0.54, c), (0.92, 0.46, c), 0.032), 0.02)
    return d


def tailpipe(p):
    d = pipe(p, PIPE, 0.052, 4)
    x, y, z = at(p, *PIPE[-1])
    d = np.minimum(d, cyl((x, y, z - F(0.08)), 0.076, 0.075, 0.02, 'z'))
    return cut(d, cyl((x, y, z - F(0.14)), 0.05, 0.1, 0.0, 'z'), 0.01)


def carrier(p):
    x, y, z = at(p, *SPARE)
    return box((x, y, z + F(0.18)), 0.2, 0.16, 0.05, 0.04)


def cover(p):
    x, y, z = at(p, *SPARE)
    r = norm(x, y)
    dome = z - F(0.135) - F(0.035) * (1 - (r / F(0.35)) ** 2)
    d = meet(r - F(0.345), dome, 0.045)
    return np.maximum(d, F(0.06) - z)


def cover_mark(p):
    x, y, z = at(p, *SPARE)
    r = norm(x, y)
    dome = z - F(0.153) - F(0.035) * (1 - (r / F(0.35)) ** 2)
    return np.maximum(meet(mark(x, y, 0.335, 1.55), dome, 0.01), F(0.12) - z)


def whip_base(p):
    a, b, c = WHIP
    x, y, z = at(p, a, b, c)
    foot = cyl((x, y - F(0.045), z), 0.055, 0.045, 0.025)
    coil = helix((x, y - F(0.15), z), 0.026, 0.011, 0.034)
    coil = np.maximum(coil, np.abs(y - F(0.15)) - F(0.075))
    return np.minimum(foot, coil)


def whip(p):
    a, b, c = WHIP
    return limb(p, (a, b + 0.2, c), (a, b + 1.58, c), 0.018, 0.012)


def whip_tip(p):
    a, b, c = WHIP
    return ball(at(p, a, b + 1.6, c), 0.034)


def flag(p):
    a, b, c = WHIP
    x, y, z = at(p, a, b + 1.42, c)
    k = np.clip(z / F(0.54), 0, 1)
    d = np.maximum(np.abs(y) - F(0.165) * (1 - k * F(0.92)), z - F(0.52))
    return slab(np.maximum(d, F(0.004) - z), x, 0.011, 0.01)


def flap(center, low, high, wide, thick=0.016):
    def f(p):
        x, y, z = p
        return slab(rect(x - F(SEAT + 0.04), y - F((low + high) / 2), wide, (high - low) / 2, 0.06), z - F(center), thick, 0.014)
    return f


flap_front = flap(-0.665, 0.34, 0.72, 0.16)
flap_rear = flap(1.9, 0.58, 0.9, 0.16)


def wiper(side):
    a = (-0.36, 0.2)[side]

    def f(p):
        arm = limb(p, (a, 1.42, -0.875), (a - 0.03, 1.73, -0.82), 0.014)
        blade = limb(p, (a - 0.2, 1.5, -0.862), (a + 0.13, 1.5, -0.862), 0.014)
        hub = ball(at(p, a, 1.415, -0.872), 0.03)
        return np.minimum(np.minimum(arm, blade), hub)
    return f
