from arcano_den import glow_clay, rock, signpost
from arcano_timber import *

SPOT = np.array((271.2, 44.6, -143.2))
YAW = math.radians(78)
HALF = (3.0, 2.4)
WALL = 2.7
RIDGE = 6.5
CUT = 0.25


def ends(clay, tip, way, m, size, seed):
    dice = np.random.default_rng(seed)
    at = np.asarray(tip, float)
    for k in range(4):
        at = at + np.asarray(way) * (0.24 + 0.14 * k) + np.array((0, dice.uniform(-0.02, 0.09) * k, 0))
        s = size * (0.62 - 0.13 * k)
        clay.block((s, s, s), m, 0.0, 0.0, at, stand(dice.uniform(0, 1.2), dice.uniform(-0.5, 0.5) * k * 0.4))


def hut(b):
    solid, line, soft = Clay('cabana', 21), Clay('cabana_linhas', 4), Heap('cabana_musgo')
    w, d = HALF
    dice = random.Random(9)
    with solid.at(SPOT, YAW):
        solid.block((w + CUT + 0.6, 0.5, d * 2 + 0.7), 'stone_wall', 0.08, 0.05, (-w / 2 + CUT / 2 - 0.1, -0.12, 0))
        for k in range(9):
            x = -w + 0.2 + k * 0.4
            solid.block((0.36, 0.09, d * 2 - 0.1 - (0.5 * (k % 3) if k > 7 else 0)), 'planks_deck', 0.02, 0.02, (x, 0.17, 0))
        rows = 9
        for k in range(rows):
            y = 0.3 + (k + 0.5) * WALL / rows
            r = WALL / rows / 2 * 1.12
            for z in (-d, d):
                tip = CUT + (dice.uniform(-0.55, 0.45) if k % 2 else dice.uniform(-0.2, 0.75))
                if z < 0 and 0.2 < y < 2.62:
                    solid.log((-w - 0.35, y, z), (-0.78, y, z), r, r * 0.96, 'log_wall', 7)
                else:
                    solid.log((-w - 0.35, y, z), (tip, y, z), r, r * 0.96, 'log_wall', 7)
                    if k % 2 == 0:
                        ends(solid, (tip, y, z), (1, 0, 0), 'planks_weathered', 0.34, k + int(z * 3) + 40)
            solid.log((-w, y + r, -d - 0.35), (-w, y + r, d + 0.35), r, r * 0.96, 'log_wall', 7)
        for k in range(8):
            t = k / 8
            y, half = 0.3 + WALL + 0.12 + t * (RIDGE - WALL - 0.5), d * (1 - t) + 0.12
            solid.log((-w, y, -half), (-w, y, half), 0.17, 0.16, 'log_wall', 6)
        for s in (-1, 1):
            slope = math.atan2(RIDGE - WALL, d)
            long = math.hypot(RIDGE - WALL, d) + 0.75
            axis = np.array((0, -math.sin(slope), s * math.cos(slope)))
            up = np.array((0, math.cos(slope), s * math.sin(slope)))
            for k in range(8):
                x = -w - 0.55 + 0.25 + k * 0.5
                cut = long - (dice.uniform(0.2, 1.6) if k > 5 else dice.uniform(-0.1, 0.14))
                bend = 0.16 * math.sin(k * 0.8 + s)
                solid.block((0.47, 0.13, cut), 'planks_dark', 0.03, 0.02, np.array((x, RIDGE + 0.32 + bend * 0.5, 0)) + axis * cut / 2, np.stack([np.cross(up, axis), up, axis], 1))
                if k > 5:
                    ends(solid, np.array((x + 0.3, RIDGE + 0.32, 0)) + axis * cut * (0.35 + 0.3 * (k - 5)), (1, 0.1, 0), 'planks_dark', 0.36, k * 3 + int(s))
        for k in range(5):
            solid.block((0.6, 0.2, 0.62), 'planks_brown', 0.05, 0.03, (-w - 0.3 + k * 0.62, RIDGE + 0.46 + 0.05 * (k % 2), 0), stand(0, 0, 0.05 * (-1) ** k))
        frame = np.stack([-EAST, UP, -SOUTH], 1)
        solid.slab([(0.0, 0.0), (0.68, 0.0), (0.68, 1.7), (0.6, 2.02), (0.42, 2.24), (0.2, 2.36), (0.0, 2.38)], 0.16, 'paint_green', 0.02, frame, (0, 0.24, -d - 0.1), grain='y')
        solid.path_beam([(-0.8, 0.24, -d - 0.16), (-0.8, 1.95, -d - 0.16), (-0.7, 2.34, -d - 0.16), (-0.48, 2.6, -d - 0.16), (-0.2, 2.73, -d - 0.16), (0.06, 2.76, -d - 0.16)], 0.24, 0.42, 'planks_dark', 0.05, up=(0, 0, -1))
        for y in (0.7, 1.8):
            solid.block((0.5, 0.14, 0.08), 'metal_gold', 0.03, 0, (-0.38, y, -d - 0.24))
        window(solid, (np.array((-1.95, 1.72, -d - 0.12)), frame), 1.05, 1.25, 'window_warm', 'planks_dark', 'planks_brown', 'arch')
        window(solid, (np.array((-w - 0.18, 1.7, 0.2)), np.stack([-SOUTH, UP, -EAST], 1)), 1.2, 1.4, 'window_warm', 'planks_dark', 'planks_brown', 'arch')
        window(solid, (np.array((-w - 0.2, 4.3, 0.0)), np.stack([-SOUTH, UP, -EAST], 1)), 0.9, 0.9, 'window_warm', 'planks_dark', kind='round')
        for k in range(8):
            y = 0.2 + k * 0.78
            solid.block((1.15 - 0.05 * k, 0.8, 1.05 - 0.05 * k), 'stone_wall', 0.1, 0.05, (-w - 0.62 + 0.05 * math.sin(k * 1.3), y + 0.3, 1.55), stand(0.06 * k))
        solid.block((1.05, 0.2, 0.95), 'granite_rough', 0.05, 0, (-w - 0.6, 6.55, 1.55))
        solid.lathe([(0.26, 0), (0.3, 0.5), (0.34, 0.55), (0.24, 0.6)], 'terracotta', 8, (-w - 0.6, 6.6, 1.55))

        solid.block((1.7, 0.05, 1.5), 'cloth_red', 0.02, 0, (0.75, 0.25, 0.1), stand(0.2))
        solid.block((0.95, 0.42, 0.9), 'cloth_blue', 0.14, 0, (-0.85, 0.52, 1.05), stand(0.5))
        solid.block((0.95, 1.0, 0.24), 'cloth_blue', 0.1, 0, (-0.62, 1.12, 1.42), stand(0.5, -0.16))
        for s in (-1, 1):
            solid.block((0.2, 0.4, 0.85), 'cloth_blue', 0.08, 0, np.array((-0.85, 0.9, 1.05)) + stand(0.5) @ (s * 0.5, 0, 0), stand(0.5))
        solid.block((2.0, 0.34, 1.0), 'planks_brown', 0.05, 0, (-1.9, 0.44, 1.6))
        solid.block((1.95, 0.24, 0.96), 'cloth_white', 0.1, 0, (-1.9, 0.72, 1.6))
        solid.block((1.2, 0.18, 1.04), 'cloth_red', 0.08, 0, (-1.45, 0.84, 1.6))
        solid.block((0.45, 0.2, 0.7), 'cloth_white', 0.08, 0, (-2.6, 0.92, 1.6))
        solid.lathe([(0.55, 0.92), (0.6, 0.96), (0.55, 1.0), (0.02, 1.0)], 'planks_brown', 12, (0.75, 0.2, 0.2))
        solid.lathe([(0.3, 0.02), (0.08, 0.14), (0.07, 0.86), (0.3, 0.94)], 'planks_dark', 8, (0.75, 0.2, 0.2))
        solid.lathe([(0.05, 0.0), (0.05, 0.22), (0.0, 0.24)], 'cloth_white', 6, (0.55, 1.2, 0.05))
        solid.lathe([(0.0, 0.0), (0.045, 0.08), (0.0, 0.2)], 'glow_star', 6, (0.55, 1.45, 0.05))
        for k in range(3):
            solid.block((2.0 - 0.25 * k, 0.07, 0.36), 'planks_dark', 0.02, 0, (-1.6, 1.45 + 0.42 * k, d - 0.3)) if k else None
        for k, tone in enumerate(('glow_mint', 'paint_red', 'glow_pink', 'paint_yellow', 'cloth_green', 'paint_blue')):
            solid.lathe([(0.09, 0), (0.1, 0.13), (0.04, 0.2), (0.04, 0.28), (0.0, 0.28)], tone, 7, (-2.4 + 0.3 * k, 1.91, d - 0.3))
    glow_line = light('#a8fff0', 1.7)
    with line.at(SPOT, YAW):
        z0, z1, top = -d - 0.05, d + 0.05, 0.3 + WALL
        r = 0.05
        edges = [
            ((0.7, 0.24, z0), (w, 0.24, z0)), ((w, 0.24, z0), (w, 0.24, z1)), ((w, 0.24, z1), (1.0, 0.24, z1)),
            ((w, 0.24, z0), (w, top, z0)), ((w, 0.24, z1), (w, top, z1)), ((0.7, top, z0), (w, top, z0)), ((w, top, z0), (w, top, z1)), ((w, top, z1), (0.6, top, z1)),
            ((w, top, z0), (w, RIDGE + 0.2, 0)), ((w, top, z1), (w, RIDGE + 0.2, 0)), ((0.8, RIDGE + 0.4, 0), (w + 0.55, RIDGE + 0.4, 0)),
            ((w + 0.55, RIDGE + 0.4, 0), (w + 0.55, 2.3, -d - 0.72)), ((w + 0.55, RIDGE + 0.4, 0), (w + 0.55, 2.3, d + 0.72)), ((w + 0.55, 2.3, -d - 0.72), (1.1, 2.3, -d - 0.72)), ((w + 0.55, 2.3, d + 0.72), (1.1, 2.3, d + 0.72)),
            ((0.68, 0.24, z0 - 0.1), (0.68, 1.95, z0 - 0.1)), ((0.68, 1.95, z0 - 0.1), (0.5, 2.42, z0 - 0.1)), ((0.5, 2.42, z0 - 0.1), (0.1, 2.62, z0 - 0.1)),
        ]
        for u in (-0.55, 0.55):
            edges += [((w, 1.1, u), (w, 2.4, u)), ((w, 1.1 if u < 0 else 2.4, -0.55), (w, 1.1 if u < 0 else 2.4, 0.55))]
        edges += [((w, 1.1, 0), (w, 2.4, 0)), ((w, 1.75, -0.55), (w, 1.75, 0.55))]
        for a, c in edges:
            line.beam(a, c, r, r, 'cloth_white', 0)
    glow_clay(b, line, glow_line)

    float_ = {'chapeu': Clay('chapeu', 3), 'bule': Clay('bule', 3), 'lanterna_solta': Clay('lanterna_solta', 3)}
    hat = float_['chapeu']
    hat.lathe([(0.56, 0.02), (0.6, 0.05), (0.36, 0.1), (0.31, 0.14)], 'cloth_black', 14)
    hat.tube([(0, 0.08, 0), (0.01, 0.34, 0), (0.05, 0.62, 0.02), (0.2, 0.8, 0.04), (0.36, 0.78, 0.05)], lambda t: 0.31 * (1 - t) + 0.02, 'cloth_black', 10)
    hat.lathe([(0.325, 0.12), (0.34, 0.16), (0.3, 0.24)], 'metal_gold', 12)
    pot = float_['bule']
    pot.lathe([(0.02, 0.0), (0.2, 0.02), (0.29, 0.14), (0.28, 0.3), (0.16, 0.4), (0.02, 0.42)], 'paint_red', 12)
    pot.lathe([(0.0, 0.56), (0.05, 0.52), (0.03, 0.46), (0.1, 0.42)][::-1], 'metal_gold', 8)
    pot.tube([(0.24, 0.14, 0), (0.42, 0.22, 0), (0.5, 0.4, 0)], lambda t: 0.07 - 0.03 * t, 'paint_red', 6)
    pot.tube([(-0.24, 0.32, 0), (-0.46, 0.3, 0), (-0.44, 0.12, 0), (-0.26, 0.1, 0)], 0.035, 'metal_gold', 5)
    pot.lathe([(0.02, 0.0), (0.13, 0.02), (0.17, 0.16), (0.14, 0.16), (0.1, 0.05)], 'cloth_white', 9, (0.62, -0.42, 0))
    lamp_ = float_['lanterna_solta']
    lamp_.lathe([(0.16, 0.0), (0.2, 0.06), (0.17, 0.1)], 'metal_gold', 8)
    lamp_.lathe([(0.14, 0.08), (0.18, 0.2), (0.14, 0.36)], 'glow_star', 8)
    lamp_.lathe([(0.2, 0.34), (0.13, 0.46), (0.02, 0.5)], 'metal_gold', 8)
    lamp_.tube([(0.1 * math.cos(q), 0.5 + 0.1 * math.sin(q), 0) for q in np.linspace(0, TAU, 9)], 0.02, 'metal_gold', 4)
    turn = stand(YAW)
    local = lambda x, y, z: SPOT + np.array((x * math.cos(YAW) + z * math.sin(YAW), y, -x * math.sin(YAW) + z * math.cos(YAW)))
    for name, at, radius, height, speed in (('chapeu', local(1.7, 2.1, 1.0), 0.1, 0.16, 0.5), ('bule', local(0.75, 1.75, 0.3), 0.06, 0.12, 0.7), ('lanterna_solta', local(1.9, 1.9, -3.2), 0.16, 0.2, 0.4)):
        b.model(name, float_[name], reach=110)
        b.mover(name, [name], 'drift', at=rounded(at), radius=radius, height=height, speed=speed, face=False)
    knob = Clay('macaneta', 2)
    with knob.at(SPOT, YAW):
        knob.lathe([(0.02, -0.09), (0.09, -0.04), (0.1, 0.03), (0.03, 0.09)], 'metal_gold', 9, (0.48, 1.32, -d - 0.32))

    slope = math.atan2(RIDGE - WALL, d)
    for k, (x, t, side, wide, tall) in enumerate(((-2.7, 0.24, -1, 0.62, 0.8), (-1.5, 0.52, -1, 0.78, 0.95), (-2.9, 0.78, -1, 0.7, 0.6), (-1.1, 0.12, -1, 0.5, 0.42), (-2.4, 0.4, 1, 0.8, 1.0), (-1.2, 0.7, 1, 0.66, 0.8))):
        axis, up = np.array((0, -math.sin(slope), side * math.cos(slope))), np.array((0, math.cos(slope), side * math.sin(slope)))
        long = math.hypot(RIDGE - WALL, d) + 0.75
        mid = np.array((x, RIDGE + 0.34, 0)) + axis * long * t + up * 0.06
        pad = orb((0, 0, 0), (1, 1, 1), 11, 7)
        lump = 1 + 0.12 * np.sin(np.arctan2(pad.points[:, 2], pad.points[:, 0]) * 3 + k)
        q = np.stack([pad.points[:, 0] * wide * lump, pad.points[:, 1] * 0.14, pad.points[:, 2] * tall * lump], 1) @ np.stack([EAST, up, axis]) + mid
        w_ = np.stack([q[:, 0] * math.cos(YAW) + q[:, 2] * math.sin(YAW), q[:, 1], -q[:, 0] * math.sin(YAW) + q[:, 2] * math.cos(YAW)], 1) + SPOT
        cross = np.cross(w_[pad.tris[:, 1]] - w_[pad.tris[:, 0]], w_[pad.tris[:, 2]] - w_[pad.tris[:, 0]])
        flip = (cross * (w_[pad.tris].mean(1) - w_.mean(0))).sum() < 0
        soft.put(Piece(w_, pad.tris[:, ::-1] if flip else pad.tris), 'hedge', angle=70)
        if k in (1, 4):
            b.place('cogu_menta', rounded(local(*(mid + up * 0.1))), k, 0.42)
    for k, (x, z, r) in enumerate(((-4.6, -3.6, 0.7), (-5.0, 2.4, 0.9), (4.6, 3.4, 0.8), (2.6, 4.6, 0.6), (-2.2, 4.8, 0.7))):
        p = local(x, 0, z)
        p[1] = float(b.ground(p[0], p[2])) - 0.1
        rock(soft, p, (r, r * 0.6, r * 0.8), 'granite_rough', k + 5, 9, 'hedge')

    path = flow([local(0.1, 0, -3.5) * (1, 0, 1), (265.0, 0, -146.6), (263.2, 0, -150.2), (262.4, 0, -154.0), (261.2, 0, -157.6)], 1.3)
    for k, p in enumerate(path):
        p = np.array((p[0] + 0.16 * math.sin(k * 2.3), float(b.ground(p[0], p[2])), p[2]))
        solid.lathe([(0.52, -0.3), (0.55, 0.02), (0.46, 0.07), (0.02, 0.07)], 'stone_wall', 8, p)
    door_at = local(0.0, 0.3, -d - 1.3)
    b.point('keeper', door_at, YAW, path=[rounded((p[0], float(b.ground(p[0], p[2])), p[2])) for p in path[::2]] + [rounded((261.0, float(b.ground(261.0, -159.4)), -159.4))])
    b.point('smoke', local(-w - 0.6, 7.3, 1.55), 0.0, size=0.6)
    signpost(b, solid, (258.6, 0, -156.6), math.radians(180 + 20), 2.6, 1.05, 'NOBODY\nLIVES HERE||NINGUÉM\nMORA AQUI', 0.4, 1.8, 0.06, seed=5)
    b.shed(solid, soft, knob)
    b.collider('box', rounded(local(-1.45, 1.6, 0)), half=(1.9, 1.8, 2.6), yaw=YAW)
    b.collider('box', rounded(local(1.6, 0.9, 0.2)), half=(0.4, 0.8, 0.5), yaw=YAW)
    b.lamp(local(0.6, 2.6, 0.2), '#ffb86a', 46, 0.5)
    b.lamp(local(-1.95, 1.7, -4.0), '#ffb86a', 30, 0.3)
    b.lamp(local(-4.6, 1.8, 0.2), '#ffb86a', 34, 0.3)
    b.lamp(local(2.4, 2.4, -3.6), '#8ff2e4', 40, 0.4)
    b.lamp(SPOT + UP * 9, '#8fb4ff', 130, 1.4)
    b.point('perch', local(-1.0, RIDGE + 0.62, 0), YAW, kind='owl')
    b.data['clear'].append([271, -143, 9.5])
    b.data['mown'].append([271, -143, 4, 4, 0])
