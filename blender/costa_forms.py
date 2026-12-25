import math
import numpy as np
from costa_field import F4, blur, noise, smooth
from costa_rock import Sculpt

FLUKE = [(-1.0, -4.2), (-1.1, -1.6), (-1.9, -0.2), (-3.6, 0.9), (-5.6, 2.2), (-7.4, 4.3), (-6.4, 4.75), (-4.2, 4.3), (-2.2, 4.0), (-0.8, 3.1), (0.0, 2.2)]
FIN = [(-4.6, 3.6), (-7.4, 7.3), (-8.9, 7.6), (-8.4, 6.0), (-8.8, 3.4)]


def blend(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def outline(u, v, shape):
    ring = np.array(shape, F4)
    far = np.full(u.shape, 1e9, F4)
    inside = np.zeros(u.shape, bool)
    for (ax, ay), (bx, by) in zip(ring, np.roll(ring, -1, 0)):
        ex, ey = bx - ax, by - ay
        px, py = u - ax, v - ay
        t = np.clip((px * ex + py * ey) / (ex * ex + ey * ey), 0, 1)
        far = np.minimum(far, (px - ex * t) ** 2 + (py - ey * t) ** 2)
        inside ^= ((ay > v) != (by > v)) & (u < ex * (v - ay) / (ey if abs(ey) > 1e-6 else 1e-6) + ax)
    far = np.sqrt(far)
    return np.where(inside, -far, far)


class Body:
    def __init__(self, g, heading):
        hx, hz = heading
        self.across = (g.x * -hz + g.z * hx).astype(F4)
        self.up = g.y
        self.along = (g.x * hx + g.z * hz).astype(F4)

    def lump(self, at, radii, power=2.0, pitch=0.0, yaw=0.0):
        a, y, f = self.across - at[0], self.up - at[1], self.along - at[2]
        c, s = math.cos(yaw), math.sin(yaw)
        a, f = a * c - f * s, a * s + f * c
        c, s = math.cos(pitch), math.sin(pitch)
        y, f = y * c - f * s, y * s + f * c
        k = (np.abs(a / radii[0]) ** power + np.abs(y / radii[1]) ** power + np.abs(f / radii[2]) ** power) ** (1 / power)
        return ((k - 1) * min(radii)).astype(F4)


def whale(spec):
    made = Sculpt(spec, np.zeros((2, 2, 2), F4))
    g = made.g
    body = Body(g, spec['heading'])
    d = body.lump((0, -1.4, -0.5), (5.4, 7.6, 12.5))
    d = blend(d, body.lump((0, -1.1, 8.0), (5.2, 6.9, 8.4), 2.5), 2.2)
    d = blend(d, body.lump((0, -3.4, -9.5), (3.6, 6.2, 8.0)), 2.6)
    d = blend(d, body.lump((0, 5.6, 5.4), (1.3, 0.9, 2.2)), 1.0)
    for side in (-1, 1):
        d = blend(d, body.lump((side * 6.6, -0.35, 1.6), (4.2, 0.95, 2.1), 2.0, 0.12, side * -0.5), 0.9)
    y, along, across = (np.broadcast_to(q, g.n) for q in (g.y, body.along, body.across))
    line = 1.35 + 0.021 * (along - 11.0) ** 2
    jaw = smooth(1.0, 4.0, along) * smooth(0.5, -0.1, y - line)
    d = d - 0.55 * jaw + 0.34 * jaw * smooth(-0.5, -1.0, y - line) * (0.5 + 0.5 * np.cos((y - line) * 4.4))
    groove = np.maximum(np.abs(y - line) - 0.36, -(d + 1.25))
    d = np.where(along > 2.6, np.maximum(d, -groove), d)
    for side in (-1, 1):
        d = blend(d, body.lump((side * 5.0, 4.35, 4.2), (0.8, 0.45, 1.5), 2.0, -0.12), 0.5)
        d = np.maximum(d, -body.lump((side * 5.35, 3.35, 4.3), (0.95, 0.72, 0.95)))
    d = np.minimum(d, np.maximum(outline(along, y, FIN), np.abs(across) - 0.75))
    root = spec['tail']
    t = np.clip((y + 4) / 10.5, 0, 1)
    stem = np.sqrt(across ** 2 + (along - root - 3.0 * (1 - t) ** 1.6) ** 2 * 0.8) - (2.7 - 1.35 * t)
    d = np.minimum(d, np.maximum(stem, y - 7.2))
    c, s = math.cos(spec['twist']), math.sin(spec['twist'])
    span, face = across * c + (along - root) * s, (along - root) * c - across * s
    wing = np.maximum(outline(span, y - 8.4, FLUKE + [(-u, v) for u, v in FLUKE[-2::-1]]), np.abs(face - 0.035 * span ** 2 + 0.5) - np.maximum(1.05 - 0.075 * np.abs(span), 0.5))
    d = blend(d, wing, 1.0)
    close = np.abs(d) < 5
    a, b, c = (np.broadcast_to(q, g.n)[close] for q in (g.x, g.y, g.z))
    d = d.astype(F4)
    d[close] += made._carve(a, b, c, made._strata(a, b, c), 3, False) * 0.26 + 0.22 * noise(a, b, c, 2.6, spec['seed'], 2)
    d = made.feet(np.minimum(d, 9).astype(F4))
    d = (d * 0.5 + blur(d, 1) * 0.5).astype(F4)
    return Sculpt(spec, d)


def shards(spec):
    made = Sculpt(spec, np.zeros((2, 2, 2), F4))
    g, rng = made.g, np.random.default_rng(spec['seed'])
    d = g.full(9.0)
    for x, y, z, r, tall, lean_x, lean_z in spec['shards']:
        axis = np.array([lean_x, 1.0, lean_z])
        axis /= np.linalg.norm(axis)
        px, py, pz = g.x - x, g.y - y, g.z - z
        along = px * axis[0] + py * axis[1] + pz * axis[2]
        one = g.full(-99.0)
        for k in range(rng.integers(12, 17)):
            n = rng.normal(size=3)
            n /= np.linalg.norm(n)
            up = float(n @ axis)
            flat = n - axis * up
            one = np.maximum(one, flat[0] * px + flat[1] * py + flat[2] * pz + up * along / tall - r * rng.uniform(0.7, 0.98))
        d = np.minimum(d, one)
    close = np.abs(d) < 4
    a, b, c = (np.broadcast_to(q, g.n)[close] for q in (g.x, g.y, g.z))
    d = d.astype(F4)
    d[close] += made._carve(a, b, c, made._strata(a, b, c), 5, False) * spec.get('rough', 0.3)
    d = made.feet(np.minimum(d, 9).astype(F4))
    return Sculpt(spec, (d * 0.7 + blur(d, 1) * 0.3).astype(F4))


FORMS = {'whale': whale, 'shards': shards}
