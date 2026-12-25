from praia_icon import *

SOCIALS = [
    ('github', 'GitHub', 'github.svg', 'matte_black', 'matte_white', dict(bands=[(0.05, 'paint_yellow'), (0.20, 'matte_black'), (0.215, 'matte_white'), (0.255, 'matte_black'), (0.27, 'matte_white'), (0.93, 'matte_black'), (0.945, 'paint_yellow'), (1.0, 'matte_black')], warp=lambda v: 0.022 * math.sin(v * 4.2 + 0.5))),
    ('curriculo', 'Resume||Currículo', 'resume.svg', 'matte_white', 'matte_black', dict(bands=[(0.10, 'matte_black'), (0.115, 'matte_white'), (0.15, 'metal_gold'), (0.165, 'matte_white'), (0.20, 'matte_black'), (0.94, 'matte_white'), (1.0, 'matte_black')], warp=lambda v: 0.03 * v)),
    ('gmail', 'Gmail', 'mail.svg', 'matte_white', 'matte_black', dict(bands=[(0.13, 'paint_red'), (0.15, 'matte_white'), (0.18, 'paint_red'), (0.2, 'matte_white'), (0.215, 'matte_black'), (0.92, 'matte_white'), (1.0, 'paint_red')], warp=lambda v: 0.045 * abs(v) - 0.02)),
    ('discord', 'Discord', 'discord.svg', 'matte_black', 'matte_white', dict(bands=[(0.12, 'matte_black'), (0.135, 'led_purple'), (0.17, 'matte_black'), (0.185, 'led_purple'), (0.22, 'matte_black'), (0.232, 'matte_white'), (0.93, 'matte_black'), (0.945, 'led_purple'), (1.0, 'matte_black')], warp=lambda v: -0.05 * abs(v) + 0.02)),
    ('linkedin', 'LinkedIn', 'linkedin.svg', 'matte_white', 'matte_black', dict(bands=[(0.07, 'matte_black'), (0.19, 'paint_blue'), (0.205, 'matte_white'), (0.22, 'paint_blue'), (0.92, 'matte_white'), (0.955, 'paint_blue'), (1.0, 'matte_black')], warp=lambda v: 0.03 * math.sin(v * 3.2 + 2.2))),
]


def socials(b, walk, x0=0.5, gap=2.85, size=1.12):
    c = b.clay('pranchas sociais', 31)
    objs = []
    mid = x0 + gap * 2
    for i, (key, label, file, base, ink, art) in enumerate(SOCIALS):
        x = x0 + gap * i
        bend = (i - 2) / 2
        z = 289.7 - 0.55 * bend * bend
        g = b.ground(x, z)
        yaw = math.pi - 0.16 * bend
        with c.at((x, g - 0.35, z), yaw=yaw, pitch=-0.075, scale=size):
            surfboard(c, 4.35, 1.08, 0.13, art, 10, 0.24, 0.02, 'matte_white' if base == 'matte_black' else 'matte_black', None, True)
            face = 0.068
            with c.at((0, 2.92, face + 0.02), pitch=0.0):
                disc(c, (0, 0, -0.018), (0, 0, 1), 0.47, 'matte_white' if base == 'matte_black' else 'matte_black', 28, 0.03)
                icon(c, objs, file, 0.62 if key != 'linkedin' else 0.58, 'matte_black' if base == 'matte_black' else 'matte_white', 0.06)
            origin = c.world((0, 1.78, face + 0.012))
            foot = c.world((0, 0.95, 0))
        b.text(label, origin, yaw + math.pi, 0.27 * size, '#f6f4ee' if base == 'matte_black' else '#141414', 0.075, width=0.86 * size, key=None)
        for k in range(7):
            a = TAU * k / 7 + i
            c.stone((0.42, 0.42, 0.34), MOSS if (k + i) % 3 else ROCK, 0.07, 0.05, (x + math.cos(a) * 0.62, g + 0.06, z + math.sin(a) * 0.4), rotation(-a + math.pi / 2, 0.15))
        b.collider('box', (x, g + 1.6, z), half=(0.5, 1.7, 0.16), yaw=yaw, surface='wood')
        px, pz = x, z - 4.3
        b.point('panel', (px, walk.y(px, pz), pz), math.pi, panel={'kind': 'social', 'id': key}, radius=5)
        del foot
    posts = []
    for i in range(6):
        x = x0 + gap * (i - 0.5)
        bend = (x - mid) / (gap * 2)
        z = 290.45 - 0.5 * bend * bend
        g = b.ground(x, z)
        post(c, (x, g, z), 2.0 + (0.7 if i in (0, 5) else 0), 0.3, 'spire' if i in (0, 5) else 'knob', TIMBER, 0.28)
        posts.append(np.array([x, g + 1.55, z - 0.02]))
        b.collider('cylinder', (x, g + 1, z), radius=0.24, height=2.0, surface='wood')
    level = float(np.mean([p[1] for p in posts]))
    for p, q in zip(posts[:-1], posts[1:]):
        p, q = np.array([p[0], level, p[2]]), np.array([q[0], level, q[2]])
        d = unit(q - p) * 0.28
        c.log(p - d, q + d, 0.12, 0.115, TIMBER, 8, 2, bow=0.004)
    for p in posts:
        c.lashing((p[0], level, p[2]), (1, 0, 0), 0.32, 0.3, 5, 0.026)
    for o in objs:
        b.add(o, slice=0)
    return c


def rack(c, arts=('coral', 'mar', 'noite', 'sol', 'cera', 'mata'), gap=0.62, l=2.5):
    n = len(arts)
    w = gap * n
    for z, y in ((0.0, 0.12), (-0.55, 1.45)):
        c.log((-w / 2 - 0.2, y, z), (w / 2 + 0.2, y, z), 0.07, 0.065, TIMBER, 7)
    for x in (-w / 2 - 0.05, w / 2 + 0.05):
        c.beam((x, -0.4, 0.14), (x, 1.85, -0.72), 0.12, 0.16, TIMBER, 0.02)
        c.beam((x, -0.4, -1.0), (x, 1.5, -0.5), 0.1, 0.13, TIMBER, 0.02)
        c.lashing((x, 1.42, -0.54), (0, 1, -0.4), 0.2, 0.24, 4, 0.022, up=(0, 0, 1))
    for i, art in enumerate(arts):
        with c.at((-w / 2 + gap * (i + 0.5), 0.08, 0.16), pitch=-0.36, roll=c.rng.uniform(-0.04, 0.04)):
            surfboard(c, l * c.rng.uniform(0.9, 1.08), 0.54, 0.07, art, 6, 0.3, 0.05)
