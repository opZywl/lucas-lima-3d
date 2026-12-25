import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *

HERE = ['natal']


def paper(name, w, h, d, print_, rough=0.42, gloss=0.0, metal=None):
    g = Graph(name)
    loc = g.xyz(g.loc())
    x, y, z = loc[0], loc[2], loc[1]
    ax, az = g.math('ABSOLUTE', x), g.math('ABSOLUTE', z)
    end = ax.step(w / 2 - 0.004, w / 2 - 0.0035)
    lower = (d / 2 - az - y * (d / 2 / (h * 0.56))).step(-0.0008, 0.0008) * (h * 0.56 - y).step(-0.0008, 0.0008)
    upper = (d / 2 - az - (h - y) * (d / 2 / (h * 0.56))).step(-0.0008, 0.0008)
    fold = (upper + lower * 0.55) * end
    gap = lambda k: g.math('ABSOLUTE', d / 2 - az - k * (d / 2 / (h * 0.56))).step(0.0024, 0.0004)
    crease_line = (gap(y) * (h * 0.56 - y).step(-0.0008, 0.0008) + gap(h - y) * (y - h * 0.44).step(-0.0008, 0.0008)).clamp() * end
    crease = g.noise(7, 4, 0.55, seed=2.0, distort=0.8)
    fine = g.cells(16, g.vmath('ADD', g.loc(), g.vmath('SCALE', g.noise(5, 3, 0.5, seed=4.0, color=True), scale=0.07)), 'DISTANCE_TO_EDGE').step(0.0, 0.05, 1.0, 0.0)
    c = print_(g)
    e = g.edges(0.006)
    c = g.mix(c, g.hsv(c, 0.5, 0.75, 1.35), e * 0.35)
    c = g.mix(c, g.hsv(c, 0.5, 1.0, 0.35), g.grime(0.5, 0.04, 9) * 0.7)
    c = g.mix(c, g.hsv(c, 0.5, 1.0, 0.30), crease_line * 0.8)
    tape = end * az.step(0.035, 0.0345) * g.math('ABSOLUTE', y - h * 0.50).step(0.012, 0.0115)
    rr = (rough + (crease - 0.5) * 0.18 + fine * 0.10).clamp()
    rr = g.lerp(rr, 0.13, tape)
    n = g.bump(fold * 0.7 + crease * 0.7 - fine * 0.10 + tape * 0.05, 0.0046, 0.9)
    return g.finish(c, rr, metal(g) if metal else 0.0, n)


def face_uv(g, scale=1.0):
    return g.xyz(g.uv(scale))


def satin(name, color, rough=0.32):
    g = Graph(name)
    t, r, n, _ = g.tex('crepe_satin', 0.12, False, 0.6)
    u, v, _ = g.xyz(g.uv(1.0))
    c = g.shade(color, g.relative(t, 'crepe_satin', 0.8))
    along = g.noise(1.0, 3, 0.6, vector=g.vec(u * 9, v * 260, 0.0), seed=1.0)
    c = g.hsv(c, 0.5, 1.0, (along - 0.5) * 0.35 + 1)
    c = g.mix(c, g.hsv(c, 0.5, 1.1, 0.28), g.grime(0.75, 0.03, 7) * 0.85)
    return g.finish(c, (rough + (along - 0.5) * 0.12).clamp(), 0.0, n)


def pinstripe(base, line, step_, width):
    def make(g):
        u, v, _ = face_uv(g)
        t = g.math('PINGPONG', v + 0.003, step_ / 2)
        return g.mix(base, line, t.step(width / 2 + 0.0004, width / 2 - 0.0004))
    return make


def dots(base, dot, pitch, radius):
    def make(g):
        u, v, _ = face_uv(g)
        row = g.math('FLOOR', v / (pitch * 0.866))
        shift = g.math('MODULO', g.math('ABSOLUTE', row), 2.0) * pitch * 0.5
        du = g.math('PINGPONG', u + shift, pitch / 2)
        dv = v - (row + 0.5) * (pitch * 0.866)
        d = g.math('SQRT', du * du + dv * dv)
        return g.mix(base, dot, d.step(radius + 0.0005, radius - 0.0005))
    return make


def plaid(base, a, b, pitch=0.12):
    def make(g):
        u, v, _ = face_uv(g)
        def lines(x, off, w):
            return g.math('PINGPONG', x + off, pitch / 2).step(w + 0.0004, w - 0.0004)
        weave = g.math('PINGPONG', u + v, 0.0016).step(0.0004, 0.0012)
        broad = lines(u, 0, 0.018) * 0.55 + lines(v, 0, 0.018) * 0.55
        c = g.mix(base, a, (broad * (0.5 + weave * 0.5)).clamp())
        thin = (lines(u, pitch * 0.3, 0.0018) + lines(v, pitch * 0.3, 0.0018)).clamp()
        return g.mix(c, b, thin * 0.9)
    return make


def stars(base, gold, pitch=0.075):
    def make(g):
        u, v, _ = face_uv(g)
        row = g.math('FLOOR', v / pitch)
        shift = g.math('MODULO', g.math('ABSOLUTE', row), 2.0) * pitch * 0.5
        du = g.math('PINGPONG', u + shift, pitch / 2)
        dv = v - (row + 0.5) * pitch
        ang = g.math('ARCTAN2', dv, du)
        rad = g.math('SQRT', du * du + dv * dv)
        star = g.math('COSINE', ang * 4.0) * 0.5 + 0.5
        lim = star ** 3.0 * 0.0125 + 0.0030
        m = (lim - rad).step(-0.0004, 0.0004)
        g._gold = m
        return g.mix(base, gold, m)
    return make


def gift_box(w, h, d, m):
    o = box((w, h, d), (0, 0, 0), m, bevel=0)
    return soften(o, 0.0055, 2)


def tag_card(at, yaw, m, string):
    parts = [plank((0.062, 0.0014, 0.105), (0, 0, 0), m, bevel=0.0005)]
    parts.append(cyl(0.0052, 0.0022, (0, -0.0003, -0.042), string, seg=10))
    o = join(parts, 'tag')
    return place(o, at, yaw=yaw, pitch=0.10, roll=0.05)


def gifts():
    ivory, black, red, gold_, green = '#efe7d6', '#101011', '#7d0f16', '#c79a3e', '#123a29'
    card = fabric('gift_card', '#ece4d2', 'rough_linen', 0.12, rough=0.85, contrast=0.4, dirt=0.3)
    jute = rope('gift_jute', '#a98557', 3, 0.011, 0.0032)
    shine = lambda g: g._gold * 0.9
    out = []

    def add(name, w, h, d, m, ribbon, rw, size, loops=4, seed=1, yaw=0.3, only=None, mass=6):
        parts = [gift_box(w, h, d, m)]
        for axis in ('x', 'z') if not only else only:
            parts.append(band(w, h, d, axis, rw, ribbon))
        parts.append(bow(size, rw * 0.94, ribbon, loops, 2, (0, h + 0.003, 0), yaw=yaw, seed=seed))
        tx, tz = w * 0.27, -d * 0.24
        parts.append(tag_card((tx, h + 0.006, tz), 0.5, card, jute))
        out.append(Item(name, parts, sharp=45, **phys(mass, 'box', 'soft', friction=0.55, restitution=0.15, biomes=HERE, box=(w, h, d))))

    add('gift_a', 0.60, 0.42, 0.46, paper('paper_a', 0.60, 0.42, 0.46, pinstripe(black, '#d9d6cf', 0.030, 0.0022), 0.46), satin('satin_ivory', '#efe6d2'), 0.052, 0.20, 6, 3)
    add('gift_b', 0.42, 0.42, 0.42, paper('paper_b', 0.42, 0.42, 0.42, dots(ivory, '#17171a', 0.046, 0.0062), 0.40), satin('satin_black', '#0f0f11', 0.28), 0.046, 0.17, 4, 5, 0.75)
    add('gift_c', 0.52, 0.28, 0.38, paper('paper_c', 0.52, 0.28, 0.38, stars(red, gold_), 0.34, metal=shine), satin('satin_gold', '#c0923a', 0.26), 0.044, 0.17, 6, 7, 0.1)
    add('gift_d', 0.32, 0.60, 0.32, paper('paper_d', 0.32, 0.60, 0.32, plaid(green, '#7c1219', '#e4d7b6'), 0.50), satin('satin_red', '#8d1119'), 0.040, 0.16, 4, 9, 0.6)

    kraft = paper('paper_e', 0.68, 0.22, 0.48, lambda g: g.hsv(g.shade('#a47a4c', g.relative(g.image(os.path.join(TEX, 'plywood', 'color.jpg'), True, g.uv(0.5)), 'plywood', 0.35)), 0.5, 1.0, (g.noise(220, 3, 0.7, seed=8.0) - 0.5) * 0.35 + 1), 0.78)
    w, h, d = 0.68, 0.22, 0.48
    parts = [gift_box(w, h, d, kraft)]
    for off in (-0.012, 0.012):
        for axis in ('x', 'z'):
            path = [(x, y, z + off) if axis == 'x' else (x + off, y, z) for x, y, z in around(w, h, d, 0.003, axis, 0.008, 3)]
            parts.append(pipe(path, 0.0034, jute, 6, closed=True))
    for k in range(4):
        a = k * math.pi / 2 + 0.5
        L, H = (0.15, 0.075) if k % 2 == 0 else (0.13, 0.095)
        parts.append(place(pipe([(u, v, 0.010 * math.sin(i * 1.7 + k)) for i, (u, v, _) in enumerate(loop_path(L, H))], 0.0034, jute, 6), (0, h + 0.004, 0), yaw=a))
    for k in range(2):
        parts.append(place(pipe([(0, 0.004, 0), (0.07, 0.022, 0.012), (0.13, 0.004, -0.014), (0.19, 0.006, 0.012)], 0.0034, jute, 6, smooth_path=3), (0, h + 0.002, 0), yaw=1.2 + k * 2.6))
    parts.append(ball(0.011, (0, h + 0.011, 0), jute, seg=10))
    parts.append(tag_card((0.15, h + 0.006, -0.11), 0.4, card, jute))
    out.append(Item('gift_e', parts, sharp=45, **phys(7, 'box', 'soft', friction=0.6, biomes=HERE, box=(w, h, d))))

    r, hh = 0.25, 0.30
    side = paper('paper_f', 9, 9, 9, lambda g: g.mix('#ece6d9', '#121213', g.math('PINGPONG', g.math('ARCTAN2', g.xyz(g.loc())[1], g.xyz(g.loc())[0]) + 0.0, math.pi / 14).step(math.pi / 28 - 0.0016, math.pi / 28 + 0.0016)), 0.44)
    lid = paper('paper_f_lid', 9, 9, 9, lambda g: '#141415', 0.38)
    ribbon = bpy.data.materials['satin_ivory']
    body = lathe([(0, 0), (r - 0.004, 0), (r, 0.004), (r, hh - 0.05), (r - 0.002, hh - 0.048)], m=side, seg=40)
    cap = lathe([(r + 0.0005, hh - 0.062), (r + 0.0065, hh - 0.0615), (r + 0.007, hh - 0.058), (r + 0.007, hh - 0.005), (r + 0.003, hh), (0, hh + 0.001)], m=lid, seg=40)
    parts = [body, cap]
    for axis in ('x', 'z'):
        parts.append(band(2 * r + 0.0142, hh + 0.001, 2 * r + 0.0142, axis, 0.044, ribbon))
    parts.append(bow(0.18, 0.042, ribbon, 6, 2, (0, hh + 0.004, 0), yaw=0.35, seed=11))
    parts.append(tag_card((0.12, hh + 0.007, -0.10), 0.6, card, jute))
    out.append(Item('gift_f', parts, sharp=45, **phys(4, 'cylinder', 'soft', friction=0.55, biomes=HERE, radius=r + 0.007, height=hh)))
    return out


if __name__ == '__main__':
    run({
        'natal_gifts': (gifts, dict(size=1024))
    })
