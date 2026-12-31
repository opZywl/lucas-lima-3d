from vesper_ward import *

DUSKY, ROSEATE = '#8a86ff', '#ff9ec4'


def pendant(k, h):
    c = Clay(81)
    c.tube([(0, 0.2, 0), (0, -1.5, 0), (0, -2.9, 0)], [0.12, 0.1, 0.1], BRASS, 5, caps=(False, False))
    torus(c, (0, -3.05, 0), 0.34, 0.15, BRASS, 10, 5)
    solid_star(c, (0, -5.75, 0), 2.5, BRASS, 0.34)
    solid_star(c, (0, -5.75, 0), 1.15, STAR, 0.72)
    k.proto('estrela', c, shadow=False, reach=900)
    at = h.tip
    k.mover('estrela', ['estrela'], 'swing', at=rounded(at), yaw=round(towards(at[0], at[2]), 4), axis='z', angle=0.11, period=4.8)


def kiss(k, h, power=900, t=0.22, away=9.0, color='#a6e6ff', wide=2.4):
    r = float(h.radius(t))
    aim = h.point(t, 0.0, -r)
    d = np.array((VIEW[0] - aim[0], 0.0, VIEW[1] - aim[2]))
    d /= np.linalg.norm(d)
    side = np.array((d[2], 0.0, -d[0]))
    at = aim + d * (r + away) + side * 2.6 + np.array((0.0, 1.8, 0.0))
    k.wash(tuple(float(v) for v in at), tuple(float(v) for v in aim), power, (wide, wide), color, 150.0)


def posts(k, spots, power=170):
    for x, z in spots:
        way = math.atan2(ORRERY[0] - x, ORRERY[1] - z)
        k.place('pedestal', (x, WARD, z), way)
        k.place('candeia', (x, WARD + 1.38, z), way)
        k.lamp((x + math.sin(way) * 0.8, WARD + 3.3, z + math.cos(way) * 0.8), LAMPLIGHT, power, 0.25)
        k.collider('box', (x, WARD + 1.0, z), half=(0.6, 1.2, 0.6), yaw=way)


def lights(k, s):
    crown(k, s['vespera'][0], 77.4, 6, 2.1, 300)
    crown(k, s['vespera'][0], 62.6, 2, 2.6, 190, start=towards(*VESPERA) + 0.2)
    crown(k, s['dome'][0], 73.0, 6, 2.0, 240)
    crown(k, s['owls'][0], 50.9, 5, 1.9, 200)
    for name, y, power in (('spire', 61.2, 130), ('plum', 49.9, 200), ('corner', 40.6, 130), ('south', 60.4, 160), ('east', 49.4, 180)):
        crown(k, s[name][0], y, 4, 1.8, power, start=0.4)
    for t, h in s['gate']:
        crown(k, t, t.high - 1.4, 4, 1.8, 190, start=0.8)
    crown(k, s['eyrie'], 48.4, 4, 2.6, 150, '#b9a0ff')
    x, z = DRUM
    for q in range(6):
        a = q * TAU / 6 + 0.5
        k.lamp((x + math.sin(a) * 12.4, HIGH + 1.6, z + math.cos(a) * 12.4), LAMPLIGHT, 130, 0.3)
    crown(k, Tower(x, z, [(30.0, 13.6, None), (47.0, 13.2, None)]), 43.2, 9, 1.5, 150, start=0.3)
    big = s['vespera'][1]
    kiss(k, big, 1500, 0.16, 11.0)
    kiss(k, big, 1300, 0.38, 11.0, '#8fd0ff')
    kiss(k, big, 700, 0.62, 9.0, '#ffd9a0')
    for name, power in (('spire', 700), ('plum', 800), ('corner', 600), ('south', 700), ('east', 600), ('owls', 900)):
        kiss(k, s[name][1], power, 0.26, 8.5)
    for t, h in s['gate']:
        kiss(k, h, 650, 0.26, 8.0, '#bfd2ff')
    for at, aim, power, color in (
        ((250.0, 17.0, 103.0), (262.0, 33.0, 108.0), 1500, DUSKY),
        ((259.0, 16.6, 88.5), (268.0, 32.0, 98.0), 1200, LAMPLIGHT),
        ((271.5, 17.0, 84.5), (274.5, 32.0, 95.0), 1300, ROSEATE),
        ((301.5, 17.0, 79.5), (302.0, 34.0, 91.0), 1300, LAMPLIGHT),
        ((318.5, 17.0, 84.0), (315.0, 32.0, 94.0), 1400, DUSKY),
        ((246.0, 17.0, 121.0), (258.0, 33.0, 119.0), 1200, ROSEATE),
        ((246.6, 17.0, 157.0), (256.0, 33.0, 155.0), 1500, DUSKY),
        ((270.0, 17.0, 177.6), (268.0, 33.0, 167.0), 1300, LAMPLIGHT),
        ((288.0, 17.0, 176.0), (290.0, 32.0, 164.0), 1500, DUSKY),
        ((318.0, 17.0, 174.0), (314.0, 32.0, 161.0), 1400, ROSEATE),
        ((340.0, 17.0, 132.0), (333.0, 33.0, 131.0), 1300, DUSKY),
        ((343.0, 17.0, 110.0), (332.0, 33.0, 112.0), 1300, LAMPLIGHT)
    ):
        k.wash(at, aim, power, (2.4, 2.4), color, 150.0)
    x0, x1, z0, z1 = HALL
    for q in range(7):
        x = (x0 + x1) / 2 + (q - 3) * 5.2
        for z, side in ((z0 - 1.9, -1), (z1 + 1.9, 1)):
            k.wash((x, WARD + 6.6, z), (x, WARD, z + side * 4.6), 230, (1.6, 2.6), '#ffb95a', 140.0)
    for t in (0.12, 0.3, 0.48, 0.66, 0.84):
        p, y, _ = ramp_line(2.0)
        i = int(t * (len(p) - 1))
        n = outward(p)[i]
        k.lamp((p[i][0] + n[0] * 2.6, y[i] + 1.5, p[i][1] + n[1] * 2.6), LAMPLIGHT, 120, 0.3)
    posts(k, ((270.6, 103.4), (264.4, 122.6), (299.6, 97.2), (306.2, 108.8), (277.2, 124.6), (303.0, 124.6)))
