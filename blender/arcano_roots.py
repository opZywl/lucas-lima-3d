from arcano_timber import *

GATE = ((166.4, 14.2, -4.0), (165.9, 18.3, -4.7), (167.9, 23.0, -5.4), (173.2, 26.6, -5.9), (180.0, 28.0, -5.7), (186.6, 26.5, -5.4), (191.4, 22.8, -5.2), (193.2, 18.3, -5.0), (192.7, 14.6, -4.5))
SIGN = np.array((180.0, 23.7, -5.0))


def cottage(b, clay, soft, start, way, w=0.95, h=1.55, tone='paint_red'):
    start = np.asarray(start, float)
    start[1] = float(b.ground(start[0] + way[0] * 4, start[2] + way[2] * 4)) + 0.62
    p = march(soft, start + UP * 0.6, way)
    if p is None:
        return None
    yaw = yaw_of(-way[0], -way[2])
    frame = stand(yaw)
    spot = p - UP * 0.6 + frame[:, 2] * 0.16
    door(clay, (spot, frame), w, h, tone, 'stone_wall', 'metal_gold', 'window_warm', 0.28)
    for k in range(2):
        clay.block((w * (1.5 + 0.5 * k), 0.24, 0.5), 'stone_wall', 0.06, 0.02, spot + frame @ (0, -0.14 - 0.2 * k, 0.42 + 0.34 * k), frame)
    for s in (-1, 1):
        clay.slab(circle(0.2, 8), 0.1, 'window_warm', 0.02, frame, spot + frame @ (s * (w * 0.5 + 0.55), h * 0.92, 0.0), back=False)
        ring = circle(0.24, 8)
        clay.path_beam(lifted(spot, frame, [(x + s * (w * 0.5 + 0.55), y + h * 0.92) for x, y in ring + ring[:1]], 0.05), 0.11, 0.24, 'planks_dark', 0.02, up=frame[:, 2], closed_ends=False)
    b.lamp(spot + frame @ (0, h * 0.9, 1.0), '#ffc070', 16, 0.15)
    return spot


def roots(b, volt, fire, ice):
    heap, trim = Heap('raizes'), Clay('raizes_detalhes', 17)
    frost = ice.centre(8.0)
    chill = lambda p: np.linalg.norm((p - frost) * (1, 0.55, 1), axis=1) - 8.2 + 0.7 * np.sin(p[:, 1] * 2.3)
    grow = lambda soft, target, seed, error=0.07, h=0.3: sprout(heap, soft, target, seed, error, h, chill)


    gate = Soft(0.28)
    wide = (1.05, 0.98, 0.86, 0.78, 0.86, 0.98, 1.05)
    for k, thick in enumerate((1.0, 0.82, 0.66)):
        gate.path(braid(GATE, np.array(wide) * (1.0 + 0.16 * (1 - thick)), TAU * k / 3 + 0.4, 1.9), np.array((1.08, 0.94, 0.8, 0.7, 0.8, 0.94, 1.08)) * thick, 0.8, knots=0.1, seed=k)
    gate.path(GATE, np.array(wide) * 0.72, 0.8, seed=90)
    gate.path(braid(GATE, np.array(wide) * 1.75, 2.9, -2.6), (0.3, 0.26, 0.22, 0.2, 0.22, 0.26, 0.3), 0.7, knots=0.15, seed=77)
    for foot, ways in (((166.4, 15.2, -4.0), ((-150, 4.6), (165, 4.0), (110, 3.4), (-95, 3.2))), ((192.7, 15.6, -4.5), ((-20, 3.6), (40, 3.6), (85, 3.0), (-85, 3.4)))):
        for turn, far in ways:
            q = math.radians(turn)
            d = np.array((math.cos(q), 0, math.sin(q)))
            e = np.cross(UP, d)
            pts = [np.asarray(foot) + UP * 1.3 + d * 0.5, np.asarray(foot) + d * 1.6 + UP * 0.45, np.asarray(foot) + d * far * 0.72 + e * 0.5, np.asarray(foot) + d * far * 1.15 + e * 0.1]
            for i, up in ((1, 0.5), (2, 0.16), (3, -0.6)):
                pts[i] = np.array((pts[i][0], float(b.ground(pts[i][0], pts[i][2])) + up, pts[i][2]))
            gate.path(pts, (0.86, 0.6, 0.42, 0.2), 0.8, seed=int(turn) + 200, knots=0.08, blend=0.4)
    gate.path([(162.6, 14.0, -13.2), (161.0, 18.4, -11.0), (162.2, 23.0, -8.0), (165.6, 25.0, -6.2), (169.4, 25.0, -5.7)], (0.95, 0.72, 0.6, 0.55, 0.5), 1.0, knots=0.12, seed=9, blend=0.4)
    gate.path([(189.6, 25.2, -5.4), (193.6, 26.2, -7.6), (196.0, 26.4, -11.6), (196.6, 26.0, -15.2), (196.4, 25.0, -18.0)], (0.55, 0.6, 0.56, 0.42, 0.2), 1.0, knots=0.12, seed=10, blend=0.4)
    gate.path([(198.4, 14.9, -8.2), (198.9, 19.2, -9.4), (197.6, 23.6, -11.0), (195.8, 26.2, -11.4)], (0.92, 0.66, 0.5, 0.4), 1.0, knots=0.12, seed=11, blend=0.4)
    whole, top = grow(gate, 5600, 1.0, 0.07, 0.26)

    west = Soft(0.4)
    ways = [(157.4, 14.2, -12.6)] + [volt.surface(s, math.radians(a), lift) for s, a, lift in ((2.4, 168, 1.0), (5.0, 205, 0.7), (8.0, 250, 0.6), (11.2, 296, 0.75), (13.6, 338, 0.55), (15.0, 378, 0.5), (15.7, 412, 0.48), (16.1, 440, 0.46), (17.0, 476, 0.42), (19.0, 525, 0.4), (20.9, 568, 0.5), (22.0, 604, 1.0), (23.4, 628, 1.7))]
    west.path(ways, (1.2, 1.0, 0.9, 0.82, 0.76, 0.7, 0.64, 0.56, 0.44, 0.3, 0.1), 0.9, knots=0.1, seed=21)
    ways = [(171.4, 14.6, -25.2)] + [volt.surface(s, math.radians(a), lift) for s, a, lift in ((2.2, -40, 0.8), (4.6, -48, 0.5), (7.4, -36, 0.4), (9.2, -52, 0.45), (10.4, -80, 0.4), (11.2, -108, 0.4))]
    west.path(ways, (0.95, 0.8, 0.66, 0.56, 0.42, 0.2), 0.9, knots=0.1, seed=22)
    west.path([(155.9, 14.8, -17.0), (157.6, 17.4, -16.4), (158.2, 20.6, -14.8), volt.surface(8.8, math.radians(118), 0.5), volt.surface(9.4, math.radians(88), 0.42), volt.surface(9.6, math.radians(66), 0.36)], (0.7, 0.6, 0.5, 0.4, 0.26, 0.1), 0.9, knots=0.1, seed=23)
    _, west_top = grow(west, 2600, 2.0, 0.08)

    mid = Soft(0.4)
    ways = [(168.8, 14.2, -26.4), (171.0, 17.4, -28.6)] + [fire.surface(s, math.radians(a), lift) for s, a, lift in ((5.4, 160, 0.75), (8.6, 170, 0.65), (11.6, 176, 0.75), (13.2, 180, 2.55), (15.2, 188, 1.5), (16.8, 204, 0.6), (18.2, 240, 0.5), (19.2, 290, 0.4), (19.7, 340, 0.4), (19.7, 372, 0.42), (20.6, 392, 0.9), (22.2, 402, 1.3))]
    mid.path(ways, (1.3, 1.12, 1.0, 0.86, 0.74, 0.62, 0.5, 0.36, 0.1), 0.9, knots=0.1, seed=31)
    ways = [(189.4, 14.8, -25.6), (188.0, 17.2, -28.6)] + [fire.surface(s, math.radians(a), lift) for s, a, lift in ((4.8, 14, 0.7), (7.6, 6, 0.6), (10.6, -2, 0.7), (12.9, -8, 2.5))] + [(189.4, 32.6, -34.6), (192.2, 33.6, -31.4), (194.8, 31.6, -27.4), (196.0, 28.2, -24.8), ice.surface(9.6, math.radians(-78), 0.4)]
    mid.path(ways, (1.2, 1.0, 0.84, 0.74, 0.66, 0.56, 0.42, 0.2), 0.9, knots=0.1, seed=32)
    mid.path([volt.surface(12.4, math.radians(-64), 0.3), (165.8, 31.6, -26.8), (169.2, 33.6, -31.0), (172.4, 33.2, -34.0), fire.surface(17.4, math.radians(196), 0.3)], (0.3, 0.5, 0.52, 0.48, 0.34), 0.9, knots=0.12, seed=33)
    _, mid_top = grow(mid, 2900, 3.0, 0.08)

    east = Soft(0.4)
    ways = [(188.2, 14.9, -24.4), (190.4, 17.0, -24.0)] + [ice.surface(s, math.radians(a), lift) for s, a, lift in ((4.0, 212, 0.55), (6.0, 246, 0.42), (7.6, 290, 0.36), (8.8, 330, 0.34), (9.5, 368, 0.28))]
    east.path(ways, (0.95, 0.78, 0.6, 0.46, 0.34, 0.14), 0.9, knots=0.1, seed=41)
    grow(east, 900, 4.0)

    b.shed(heap)
    dice = random.Random(12)
    clear = unburied(b, lambda p: p[1] > 17.5)
    for x, turn in ((174.6, 2.6), (187.4, -2.7)):
        p = top.points[np.argmax(top.points[:, 1] - 1.2 * np.abs(top.points[:, 0] - x) - 0.4 * np.abs(top.points[:, 2] + 5))]
        b.point('perch', rounded(p + UP * 0.05), turn, kind='owl')
    for k, p in enumerate(perches(top, 30, 5, clear, 0.8, 1.6)):
        b.place('ramo' if k % 3 else 'ramo_claro', rounded(p), dice.uniform(0, TAU), dice.uniform(0.75, 1.35))
    for k, p in enumerate(perches(west_top, 9, 6, clear, 0.75, 1.8) + perches(mid_top, 12, 7, clear, 0.75, 1.9)):
        b.place('ramo' if k % 3 else 'ramo_claro', rounded(p), dice.uniform(0, TAU), dice.uniform(0.7, 1.2))
    caps = perches(top, 15, 15, unburied(b, lambda p: p[1] < 27.5 and p[2] > -9), 0.86, 1.3) + perches(west_top, 6, 16, unburied(b), 0.82, 1.5) + perches(mid_top, 6, 17, unburied(b, lambda p: p[1] < 30), 0.82, 1.5)
    for k, p in enumerate(caps):
        b.place('cogu_menta' if k % 5 < 3 else 'cogu_rosa', rounded(p - UP * 0.04), dice.uniform(0, TAU), dice.uniform(0.55, 1.35))

    line = flow(GATE, 0.4)
    under = lambda x: line[np.abs(line[:, 0] - x).argmin()]
    for k, (x, drop) in enumerate(((170.6, 1.4), (173.3, 2.3), (175.9, 1.2), (184.4, 1.3), (187.0, 2.2), (189.4, 1.5))):
        p = under(x) - UP * 1.1
        trim.tube([p + UP * 0.5, p - UP * drop], 0.035, 'rope', 4)
        b.place('lampiao', rounded(p - UP * drop), 0.4 * k, 1.25)
        b.lamp(p - UP * (drop + 1.0), '#ffc27a', 34, 0.25)
    for k, x in enumerate((169.2, 172.0, 174.7, 177.0, 183.2, 185.6, 188.2, 190.8)):
        p = under(x)
        b.place('cipo', rounded(p + np.array((0, -0.75, 0.35 * (-1) ** k))), k * 1.1, 0.75 + 0.2 * (k % 3))
    b.mover('lampiao', ['lampiao'], 'swing', axis='x', angle=0.07, period=3.4)

    frame = stand(math.pi, 0, 0.012)
    board(trim, SIGN, frame, 8.0, 2.05, 'planks_brown', 'planks_dark', 0.2, 5)
    for s in (-1, 1):
        p = SIGN + frame @ (s * 3.0, 0.95, -0.12)
        q = under(p[0]) - UP * 0.4
        trim.tube(flow([p, (p + q) / 2 + (0.12 * s, 0, 0.05), q], 0.6), 0.075, 'rope', 6)
        trim.lathe([(0.02, -0.16), (0.16, -0.04), (0.16, 0.06), (0.02, 0.16)], 'metal_gold', 8, p)
    b.text('STOP ON A CIRCLE.\nTHEY ARE THE GOOD ONES.||PARE NUM CÍRCULO.\nELES SÃO DO BEM.', rounded(SIGN + SOUTH * 0.05), math.pi, 0.62, '#fff3d6', 0.0, 7.6, glow=0.5)
    b.lamp(SIGN + (0, -0.2, 2.6), '#ffd9a0', 46, 0.4)

    for start, way, tone in (((169.2, 16.6, 1.6), (-0.42, 0, -0.9), 'paint_red'), ((190.6, 17.0, 1.2), (0.35, 0, -0.93), 'paint_blue')):
        cottage(b, trim, gate, start, np.array(way), tone=tone)

    spans = (
        (volt.surface(11.5, math.radians(-40), 1.35) + UP * 0.06, fire.surface(16.25, math.radians(140), 1.35), 140),
        (ice.surface(10.4, math.radians(222), 1.05) + UP * 0.06, fire.surface(16.25, math.radians(42), 1.35), 42))
    for low, high, turn in spans:
        rope_bridge(trim, low, high, 1.0, 1.35)
        a = math.radians(turn)
        frame = stand(yaw_of(math.cos(a), math.sin(a)))
        mid_ = fire.surface(16.25, a, 0.55)
        trim.block((2.3, 0.26, 2.1), 'planks_deck', 0.05, 0.02, mid_ - UP * 0.1, frame)
        for s in (-1, 1):
            trim.beam(mid_ + frame @ (s * 0.8, -0.2, 0.75), mid_ + frame @ (s * 0.6, -1.5, -0.6), 0.2, 0.2, 'planks_dark', 0.03)
        door(trim, (fire.surface(16.3, a, 0.05), frame), 1.15, 2.05, 'planks_brown', 'concrete_panels', 'metal_gold', 'window_warm', 0.3)
    wire = serra_clay.sag(volt.centre(25.6) + (1.6, 0.4, -0.6), fire.surface(22.6, math.radians(150), 0.1), 2.6, 15)
    trim.tube(wire, 0.06, 'metal_black', 5)
    for k in range(1, 14, 2):
        trim.lathe([(0.02, -0.36), (0.15, -0.24), (0.15, -0.12), (0.05, 0.0)], 'glow_volt', 6, wire[k])
    b.shed(trim)
    b.lamp((180, 24.6, -7.5), '#ffb070', 120, 1.0)
    return gate
