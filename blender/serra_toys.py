from serra_village import *

CAPYBARA = [(-0.78, 0.30), (-0.80, 0.55), (-0.66, 0.78), (-0.35, 0.88), (0.05, 0.86), (0.28, 0.84), (0.35, 0.99), (0.45, 0.99), (0.48, 0.88), (0.68, 0.84), (0.85, 0.74), (0.89, 0.58), (0.83, 0.49), (0.58, 0.45), (0.47, 0.32), (0.45, 0.0), (0.27, 0.0), (0.25, 0.2), (-0.34, 0.2), (-0.38, 0.0), (-0.57, 0.0), (-0.61, 0.24)]
BOOK = [(-0.42, 0.24), (-0.2, 0.3), (0.0, 0.2), (0.2, 0.3), (0.42, 0.24), (0.42, -0.24), (0.2, -0.18), (0.0, -0.28), (-0.2, -0.18), (-0.42, -0.24)]
ANVIL = [(-0.46, 0.2), (0.34, 0.2), (0.34, 0.04), (0.14, -0.02), (0.14, -0.14), (0.3, -0.28), (-0.28, -0.28), (-0.12, -0.14), (-0.12, -0.02), (-0.3, 0.06)]
APPLE = [(0.0, 0.16), (0.14, 0.22), (0.3, 0.12), (0.32, -0.08), (0.16, -0.3), (0.0, -0.26), (-0.16, -0.3), (-0.32, -0.08), (-0.3, 0.12), (-0.14, 0.22)]
SIGNS = (('livros', 116.0, 'planks_blue', BOOK, 'planks_white'), ('forja', 63.0, 'planks_yellow', ANVIL, 'metal_black'), ('feira', -17.0, 'planks_green', APPLE, 'planks_red'))
WHIRLS = (('portal', (-268.0, 0.2), RIGHT, (5.2, 7.35, 0.0), 1.25, 2.4), ('portal', (-268.0, 0.2), RIGHT, (-5.2, 7.35, 0.0), 1.25, -2.9), ('feira', (-289.0, -13.0), None, (1.75, 3.35, 0.9), 0.8, 4.1), ('feira', (-292.6, -17.2), None, (1.75, 3.35, 0.9), 0.8, -3.5))


def whirl(c, r=0.85):
    for i in range(6):
        with c.at((0, 0, 0), roll=TAU * i / 6):
            q = [(0.0, 0.0, -0.06), (r * 0.2, r * 0.42, -0.2), (r * 0.44, r * 0.96, -0.1), (r * 0.02, r * 0.8, 0.02)]
            m = ('planks_red', 'planks_white')[i % 2]
            c.raw(q, [(0, 1, 2, 3)], m)
            c.raw([(x, y, z + 0.02) for x, y, z in q], [(3, 2, 1, 0)], m)
    hub = rotation(0, -math.pi / 2)
    c.rings([[tuple(hub @ np.array([math.cos(-t) * q, y, math.sin(-t) * q])) for t in np.linspace(0, TAU, 9)[:-1]] for q, y in ((r * 0.13, 0.02), (r * 0.16, 0.2), (r * 0.08, 0.28))], 'planks_red', caps=(True, True))


def vane(c):
    c.beam((-1.15, 0.0, 0), (1.15, 0.0, 0), 0.11, 0.11, GOLD, 0.0)
    c.slab([(1.05, -0.26), (1.6, 0.0), (1.05, 0.26)], 0.1, GOLD, 0.02)
    c.slab([(-1.5, -0.24), (-1.05, -0.12), (-1.05, 0.12), (-1.5, 0.24), (-1.34, 0.0)], 0.1, GOLD, 0.02)
    c.slab([(x * 1.05, y * 1.05 + 0.08) for x, y in CAPYBARA], 0.13, GOLD, 0.03)


def signpost(b, c, name, angle, plate, outline, ink):
    x, z = around(angle, 26.6)
    y = b.drop(x, z)
    yaw = face(x, z, *VILLAGE)
    with c.at((x, y, z), yaw=yaw):
        post(c, (0, 0, 0), 3.5, 0.32, 'knob', foot=0.3, collar=False)
        c.path_beam([(0, 3.0, 0), (0.7, 3.12, 0), (1.5, 3.05, 0), (1.72, 3.2, 0), (1.62, 3.36, 0)], 0.17, 0.2, TIMBER, 0.03, up=(0, 0, 1))
        brace(c, (0.05, 2.3, 0), (0.8, 3.05, 0), 0.15, 0.5, TIMBER, 4, up=(-0.7, 0.7, 0))
    p = Clay(f'placa {name}', 12)
    for s in (-1, 1):
        p.tube([(s * 0.36, 0, 0), (s * 0.36, -0.3, 0)], 0.035, ink, 5)
    plaque(p, 1.3, 1.0, plate, 0.14, 0.34, (0, -0.74, 0))
    p.slab([(px, py - 0.74) for px, py in outline], 0.24, ink, 0.03)
    b.proto(f'placa_{name}', p, reach=150, shadow=False)
    dx, dy, dz = turned(yaw, 0.98, 3.02, 0)
    b.mover(f'placa {name}', [f'placa_{name}'], 'swing', at=(x + dx, y + dy, z + dz), yaw=yaw, angle=0.2, period=2.1 + angle % 1.7, axis='x', phase=angle % 1.0)
    b.collider('cylinder', (x, y + 1.6, z), radius=0.2, height=3.2, surface='wood')


def toys(b, hall):
    c = Clay('brinquedos', 240)
    for item in SIGNS:
        signpost(b, c, *item)
    p = Clay('cata-vento', 241)
    whirl(p, 1.0)
    b.proto('catavento', p, reach=230, shadow=False)
    for i, (_, (x, z), yaw, (px, py, pz), size, speed) in enumerate(WHIRLS):
        turn = face(x, z, -304 if i == 2 else -305, -4 if i == 2 else -6) if yaw is None else yaw
        dx, dy, dz = turned(turn, px, py, pz)
        y = b.drop(x, z)
        with c.at((x + dx, y, z + dz), yaw=turn):
            c.beam((0, py - 1.4, 0.16), (0, py + 0.05, 0.16), 0.12, 0.12, GOLD, 0.0, up=(0, 0, 1))
        fx, fz = front(turn, 0.02)
        b.mover(f'catavento{i}', ['catavento'], 'spin', at=(x + dx + fx, y + dy, z + dz + fz), yaw=turn, scale=size, axis='z', speed=speed)
    p = Clay('capivara dos ventos', 242)
    vane(p)
    b.proto('capivento', p, reach=400, shadow=False)
    x, y, z = hall(0, 0, 0)
    top = serra_long.crest(0.0)
    c.beam((x, y + top - 0.4, z), (x, y + top + 1.7, z), 0.16, 0.16, TIMBER, 0.03, up=(0, 0, 1))
    c.lathe([(0.0, 0.0), (0.24, 0.1), (0.3, 0.3), (0.2, 0.5), (0.0, 0.56)], GOLD, 10, (x, y + top + 0.5, z))
    b.mover('capivara dos ventos', ['capivento'], 'swing', at=(x, y + top + 1.72, z), yaw=HALL_YAW + RIGHT, angle=0.75, period=9.0, axis='y')
    b.clay(c)
