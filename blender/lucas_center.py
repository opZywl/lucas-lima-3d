from lucas_paving import *


def monument(hub):
    s = Site(hub, 'monumento', at=(0, 0), yaw=0.0, seed=21)
    c = s.c
    n = 12
    rim = np.array([(12.2, 0.2), (12.2, 0.74), (12.36, 0.96), (12.72, 1.04), (13.06, 0.92), (13.2, 0.62), (13.2, 0.0)])
    for q in range(n):
        c.lathe(rim, (IVORY, YELLOW)[q % 2], 6, q * TAU / n - TAU / n / 2, TAU / n)
    c.lathe([(12.3, 0.52), (10.4, 0.52), (8.6, 0.52), (6.6, 0.52)], BLUE, 40)
    for r, sweep in ((11.3, 5), (9.5, 4)):
        for q in range(sweep):
            a = q * TAU / sweep + r
            t = np.linspace(a, a + 0.62, 8)
            grid = np.stack([np.stack([np.cos(t) * (r + k * np.sin(np.linspace(0, math.pi, 8)) * 0.2), np.full(8, 0.56), np.sin(t) * (r + k * np.sin(np.linspace(0, math.pi, 8)) * 0.2)], 1) for k in (-1, 1)])
            c.sheet(grid, SNOW, (0, 1, 0))
    c.lathe([(7.3, 0.2), (7.0, 1.5)], INDIGO, 40)
    c.lathe([(7.0, 1.5), (7.35, 1.56), (7.4, 1.9), (7.2, 2.04), (5.6, 2.06)], GOLD, 40)
    c.lathe([(5.7, 2.0), (5.5, 2.9)], RED, 36)
    c.lathe([(5.5, 2.9), (5.75, 2.98), (5.75, 3.2), (5.55, 3.32), (3.0, 3.36), (0.01, 3.36)], CREAM, 36)
    for q in range(12):
        a = q * TAU / 12 + 0.13
        with c.at(yaw=a):
            c.disc(0.36, (0, 1.06, 7.2), GLOW, 12, (0, 0.12, 1))
            torus(c, (0, 1.06, 7.17), 0.42, 0.11, GOLD, 12, 5, (0, 0.12, 1))
    braces(c, (0, 3.0, 0), 14.0, 2.3, 2.1, IVORY, 0.3)
    s.drum(13.15, 1.0)
    s.drum(7.2, 4.0)
    for sx in (-1, 1):
        s.solid((4.6, 11, 2.2), (sx * 4.4, 3.4, 0))
    dot = Clay(3)
    bead(dot, (0, 0, 0), 1.7, GLOW, 22, 13)
    hub.proto('ponto', dot, shadow=False)
    hub.mover('ponto', ['ponto'], 'bob', at=[0, FLOOR + 10.1, 0], lift=0.6, roll=0.0, period=4.2)
    hub.lamp((0, FLOOR + 10.1, 0), WARM, 6500, 1.7)
    jets = Clay(4)
    for q in range(8):
        with jets.at(yaw=q * TAU / 8):
            t = np.linspace(0, 1, 8)
            path = np.stack([np.zeros(8), 2.0 + 2.6 * np.sin(t * math.pi * 0.93) - 1.45 * t, 7.0 + t * 3.6], 1)
            sausage(jets, path, np.interp(t, [0, 0.2, 1], [0.13, 0.17, 0.26]), BLUE, 7)
            for k in range(4):
                a = k * TAU / 4 + 0.4
                bead(jets, (math.sin(a) * 0.42, 0.62, 10.6 + math.cos(a) * 0.42), 0.2, SNOW, 7, 4)
    hub.proto('jatos', jets, shadow=False)
    hub.mover('jatos', ['jatos'], 'spin', at=[0, FLOOR, 0], axis='y', speed=0.35)
    hub.point('sound', on(0, 0, 1), 0, kind='river', radius=22)
    for a in range(8):
        k = a * TAU / 8 + 0.4
        hub.lamp(on(math.cos(k) * 11, math.sin(k) * 11, 3.0), WARM, 420, 0.3)
    for sx in (-1, 1):
        for sz in (-1, 1):
            hub.lamp(on(sx * 9.6, sz * 5.4, 2.2), WARM, 3000, 0.4, angle=80, aim=on(sx * 5.2, 0, 11))
    s.done()
