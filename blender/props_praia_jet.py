import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_hull import *

HERE = ['praia', 'serra']
DECK = [
    (-1.555, 0.012, 0.668, 0.670, 0.010, 0.006, 0.673),
    (-1.500, 0.100, 0.660, 0.668, 0.078, 0.045, 0.684),
    (-1.380, 0.225, 0.638, 0.652, 0.185, 0.105, 0.716),
    (-1.180, 0.350, 0.606, 0.624, 0.285, 0.165, 0.768),
    (-0.940, 0.450, 0.572, 0.588, 0.345, 0.205, 0.826),
    (-0.720, 0.512, 0.543, 0.540, 0.360, 0.215, 0.876),
    (-0.540, 0.546, 0.519, 0.470, 0.345, 0.200, 0.915),
    (-0.400, 0.562, 0.502, 0.400, 0.315, 0.175, 0.930),
    (-0.300, 0.570, 0.490, 0.345, 0.290, 0.150, 0.900),
    (-0.200, 0.574, 0.480, 0.312, 0.268, 0.135, 0.780),
    (-0.080, 0.577, 0.470, 0.298, 0.255, 0.140, 0.705),
    (0.200, 0.580, 0.455, 0.290, 0.250, 0.150, 0.690),
    (0.600, 0.580, 0.442, 0.290, 0.252, 0.158, 0.690),
    (1.000, 0.576, 0.432, 0.296, 0.256, 0.165, 0.700),
    (1.150, 0.572, 0.428, 0.310, 0.250, 0.165, 0.690),
    (1.240, 0.568, 0.426, 0.372, 0.235, 0.150, 0.560),
    (1.300, 0.564, 0.424, 0.408, 0.200, 0.120, 0.425),
    (1.540, 0.535, 0.420, 0.412, 0.180, 0.100, 0.415)
]


def deck_grid(m):
    pts = []
    for z, gx, gy, fy, cb, ct, ty in DECK:
        ledge = min(0.045, gx * 0.12)
        side = [(gx, gy), (gx - ledge, gy + 0.012), (gx - ledge - (gy - fy > 0.03) * 0.022, fy + 0.006 if gy - fy > 0.03 else gy + 0.012 + (fy - gy) * 0.5), (cb + 0.018, fy), (cb, fy + (ty - fy) * 0.10), (cb + (ct - cb) * 0.42, fy + (ty - fy) * 0.55), (ct + 0.012, ty - (ty - fy) * 0.10), (ct * 0.62, ty - 0.006), (0.0, ty)]
        row = [(x, y, z) for x, y in side] + [(-x, y, z) for x, y in side[-2::-1]]
        pts.append(row)
    o = grid(pts, m, angle=32)
    if sum(f.normal.z * f.area for f in o.data.polygons) < 0:
        flip(o)
    return o


def paint(g):
    x, y, z = g.xyz(g.loc())
    side = g.math('ABSOLUTE', x)
    front = y
    white, black, coral, teal = '#e9e6df', '#17181a', '#c8391f', '#0f4e57'
    c = white
    line = z - front * 0.16
    swoosh = (line - 0.545).step(-0.004, 0.004) * (front - 0.10).step(-0.006, 0.006)
    c = g.mix(c, black, swoosh * (z - 0.50 - front * 0.10).step(0.0, 0.006))
    band_ = g.math('ABSOLUTE', line - 0.525).step(0.017, 0.013) * (front + 0.55).step(-0.006, 0.006)
    c = g.mix(c, coral, band_)
    low = (z - 0.235 - front * 0.115)
    c = g.mix(c, teal, low.step(0.006, 0.0))
    c = g.mix(c, coral, g.math('ABSOLUTE', low - 0.018).step(0.010, 0.007))
    return c


def deck_paint(g):
    x, y, z = g.xyz(g.loc())
    side = g.math('ABSOLUTE', x)
    white, black, coral = '#e9e6df', '#17181a', '#c8391f'
    v = side - 0.045 - (y + 0.2) * -0.02
    c = g.mix(white, black, (side - (0.115 + (1.45 - y) * 0.16)).step(-0.003, 0.003) * y.step(0.30, 0.31))
    flash = g.math('ABSOLUTE', side - (0.095 + (1.45 - y) * 0.16)).step(0.013, 0.010) * y.step(0.30, 0.31)
    c = g.mix(c, coral, flash)
    c = g.mix(c, black, y.step(0.31, 0.30))
    edge = (0.02 + 0.0) * 1.0
    return c


def seat_shell(m, rows, top_only=False):
    pts = []
    for z, w, y0, y1, dip in rows:
        ring = [(w * 1.02, y0), (w * 1.10, y0 + (y1 - y0) * 0.45), (w * 0.94, y1 - (y1 - y0) * 0.14), (w * 0.62, y1), (0.0, y1 - dip)]
        pts.append([(x, y, z) for x, y in ring] + [(-x, y, z) for x, y in ring[-2::-1]])
    first, last = rows[0], rows[-1]
    pts = [[(x * 0.7, first[2] + (y - first[2]) * 0.3, z - 0.012) for x, y, z in pts[0]]] + pts + [[(x * 0.7, last[2] + (y - last[2]) * 0.3, z + 0.012) for x, y, z in pts[-1]]]
    o = grid(pts, m, angle=60)
    if sum(f.normal.z * f.area for f in o.data.polygons) < 0:
        flip(o)
    return o


@once
def matting(name, color='#222326'):
    g = Graph(name)
    x, y, z = g.xyz(g.loc())
    groove = g.math('ABSOLUTE', g.math('SINE', (y + g.math('ABSOLUTE', x) * 0.35) * math.pi / 0.024)).step(0.10, 0.42)
    fine = g.noise(160, 4, 0.7, seed=2.0)
    c = g.shade(color, groove.line(0.0, 1.0, 0.45, 1.05))
    c = g.shade(c, (fine - 0.5) * 0.5 + 1)
    c = g.mix(c, '#8d7d62', g.noise(6, 5, 0.65, seed=5.0).step(0.52, 0.78) * 0.28)
    return g.finish(c, 0.86, 0.0, g.bump(groove * 0.8 + fine * 0.12, 0.004, 1.0))


def jet_ski():
    gel = plastic('jet_gel', paint, 0.17, scuff=0.35, dirt=0.25, grain=0.02, fade=0.03, edge=0.10, low=0.0)
    top = plastic('jet_deck', deck_paint, 0.18, scuff=0.35, dirt=0.35, grain=0.02, fade=0.03, edge=0.12)
    black = plastic('jet_black', '#1a1b1d', 0.45, scuff=0.4, dirt=0.4, grain=0.3)
    vinyl = leather('jet_vinyl', '#1c1c1e', 0.35, 0.50)
    trim = leather('jet_trim', '#a92f1a', 0.35, 0.48)
    grip = rubber('jet_grip', '#141415', 0.8)
    mat_ = matting('jet_mat')
    steel_ = steel('jet_steel', '#b6b8bb', 0.25)
    dark = coated('jet_metal', '#2a2b2e', 0.38, 0.85, chips=0.15, rust=0.1, dirt=0.35)
    smoke = plastic('jet_smoke', '#0c0e10', 0.10, scuff=0.15, dirt=0.15, grain=0.0, edge=0.0)
    screen = plastic('jet_screen', '#0a1518', 0.12, scuff=0.1, dirt=0.1, grain=0.0, edge=0.0)
    h = Hull(3.095, 0.580, [(0, 0.0), (0.02, 0.18), (0.055, 0.385), (0.12, 0.60), (0.20, 0.776), (0.27, 0.88), (0.37, 0.968), (0.48, 0.995), (0.60, 1.0), (0.82, 0.995), (0.92, 0.97), (1.0, 0.922)],
             [(0, 0.668), (0.055, 0.638), (0.12, 0.606), (0.20, 0.572), (0.27, 0.543), (0.37, 0.502), (0.48, 0.470), (0.70, 0.442), (0.87, 0.428), (1.0, 0.420)],
             [(0, 0.60), (0.03, 0.42), (0.08, 0.24), (0.15, 0.115), (0.24, 0.045), (0.36, 0.012), (0.6, 0.0), (1.0, 0.0)], 0.10, 0.0,
             [(0, 0.0), (0.08, 0.10), (0.2, 0.30), (0.4, 0.48), (0.7, 0.56), (1.0, 0.56)])
    ts = np.array([0.0, 0.012, 0.03, 0.055, 0.09, 0.14, 0.20, 0.28, 0.38, 0.50, 0.64, 0.80, 0.93, 1.0])
    parts = []
    for side in (-1, 1):
        parts.append(h.strake(ts, 0.0, 0.52, gel, side, 0.0, rows=3))
        parts.append(h.strake(ts, 0.52, 1.0, gel, side, 0.016, rows=4))
        rail = h.edge(ts, 1.0, side, 0.006, 0.004)
        parts.append(chunk(pipe(rail, 0.021, black, 7), 1.2))
        spray = [tuple(h.point(t, 0.52, 0.020, side)) for t in (0.16, 0.26, 0.40, 0.56, 0.74, 0.92)]
        parts.append(chunk(pipe(spray, 0.012, black, 5), 1.2))
        fin = [[(side * (0.548 + d), y, z) for y, z, d in ((0.215 + 0.0, 0.62, 0.0), (0.225, 1.38, 0.0), (0.290, 1.40, 0.0), (0.285, 0.72, 0.0))], [(side * (0.598), y, z) for y, z in ((0.232, 0.70), (0.236, 1.36), (0.276, 1.37), (0.272, 0.80))]]
        parts.append(outward(grid(fin + [[tuple(np.mean(fin[1], axis=0))] * 4], black, closed_v=True, angle=30)))
        carpet = [[(side * x, y + 0.006, z) for x, y in ((cb + 0.030, fy), (gx - 0.075, fy + 0.004))] for z, gx, gy, fy, cb, ct, ty in DECK if -0.32 < z < 1.2]
        q = grid(carpet, mat_, angle=30)
        if sum(f.normal.z * f.area for f in q.data.polygons) < 0:
            flip(q)
        parts.append(q)
        parts.append(rod((side * 0.03, 0.985, -0.345), (side * 0.20, 1.005, -0.320), 0.0125, dark, 8))
        parts.append(rod((side * 0.20, 1.005, -0.320), (side * 0.365, 1.012, -0.262), 0.0185, grip, 10, bevel=0.004))
        parts.append(rod((side * 0.365, 1.012, -0.262), (side * 0.373, 1.0123, -0.2595), 0.0225, grip, 10))
        parts.append(pipe([(side * 0.170, 1.000, -0.345), (side * 0.225, 1.000, -0.372), (side * 0.330, 1.004, -0.335)], 0.0065, dark, 5, smooth_path=2))
        parts.append(soften(place(box((0.060, 0.040, 0.050), (0, 0, 0), black, bevel=0, center=True), (side * 0.165, 1.000, -0.330), yaw=side * 0.15), 0.010, 2))
        mirror = ball(1.0, (0, 0, 0), top, seg=14, scale=(0.088, 0.050, 0.075))
        uv_meters(mirror)
        place(mirror, (side * 0.345, 0.845, -0.70), yaw=-side * 0.25)
        parts.append(mirror)
        glass = ball(1.0, (0, 0, 0), smoke, seg=12, scale=(0.070, 0.036, 0.012))
        uv_meters(glass)
        parts.append(place(glass, (side * 0.335, 0.846, -0.633), yaw=-side * 0.25))
        parts.append(pipe([(side * 0.225, 0.800, -0.72), (side * 0.29, 0.820, -0.71), (side * 0.32, 0.835, -0.70)], 0.018, black, 6))
        vent = [[(side * (0.300 + 0.004 * k), 0.690 + 0.030 * k, z) for z in (-0.88 + 0.03 * k, -0.62 + 0.03 * k)] for k in (0, 1)]
    parts.append(deck_grid(top))
    parts.append(transom(h, gel, 0.02, rise=0.0))
    parts.append(seat_shell(vinyl, [(-0.205, 0.085, 0.735, 0.815, 0.000), (-0.120, 0.118, 0.690, 0.800, 0.004), (0.050, 0.142, 0.672, 0.798, 0.010), (0.260, 0.158, 0.668, 0.802, 0.014), (0.440, 0.166, 0.668, 0.822, 0.012), (0.545, 0.166, 0.670, 0.868, 0.006), (0.640, 0.165, 0.672, 0.880, 0.006), (0.860, 0.166, 0.674, 0.876, 0.010), (1.060, 0.160, 0.676, 0.872, 0.008), (1.165, 0.140, 0.680, 0.850, 0.002)]))
    welt = [[(sx * w, y, z) for z, w, y in ((-0.19, 0.075, 0.808), (-0.08, 0.110, 0.794), (0.10, 0.134, 0.790), (0.30, 0.146, 0.794), (0.46, 0.152, 0.818), (0.56, 0.152, 0.858), (0.72, 0.150, 0.866), (0.96, 0.148, 0.862), (1.12, 0.130, 0.846))] for sx in (-1, 1)]
    for path in welt:
        parts.append(chunk(pipe(path, 0.0055, trim, 5, smooth_path=2), 0.8))
    neck = [[(math.cos(a) * w, y + 0.0, z + math.sin(a) * d) for a in np.linspace(0, 2 * math.pi, 13)[:-1]] for y, z, w, d in ((0.880, -0.470, 0.085, 0.090), (0.930, -0.430, 0.070, 0.070), (0.985, -0.375, 0.058, 0.045), (1.000, -0.360, 0.040, 0.030), (1.004, -0.356, 0.002, 0.002))]
    parts.append(outward(grid(neck, black, closed_v=True, angle=50)))
    pad = soften(box((0.150, 0.055, 0.095), (0, 0, 0), black, bevel=0, center=True), 0.020, 2)
    parts.append(place(pad, (0, 1.008, -0.340), pitch=0.35))
    parts.append(place(plank((0.092, 0.006, 0.052), (0, 0, 0), screen, bevel=0.0, center=True), (0, 1.0375, -0.3500), pitch=0.35))
    shield = []
    for v in np.linspace(0, 1, 5):
        row = []
        for u in np.linspace(-1, 1, 9):
            w = 0.215 - 0.075 * v
            row.append((u * w, 0.872 + 0.150 * v ** 0.9 - 0.030 * u * u * (1 - v * 0.4), -0.80 + 0.235 * v + 0.13 * u * u))
        shield.append(row)
    glass = grid(shield, smoke, thickness=0.006, angle=50)
    parts.append(outward(glass))
    parts.append(chunk(pipe([(-0.150, 0.790, 1.165), (-0.140, 0.800, 1.260), (0, 0.806, 1.290), (0.140, 0.800, 1.260), (0.150, 0.790, 1.165)], 0.0135, dark, 7, smooth_path=2), 0.8))
    parts.append(chunk(pipe([(-0.21, 0.30, 1.550), (-0.20, 0.17, 1.640), (-0.13, 0.125, 1.680), (0.13, 0.125, 1.680), (0.20, 0.17, 1.640), (0.21, 0.30, 1.550)], 0.0125, steel_, 7, smooth_path=2), 0.8))
    platform = grid([[(x, 0.4225, z) for x in (-0.46, 0.46)] for z in (1.315, 1.525)], mat_)
    if platform.data.polygons[0].normal.z < 0:
        flip(platform)
    parts.append(platform)
    nozzle = lathe([(0.0, 0.02), (0.070, 0.02), (0.074, 0.03), (0.092, 0.16), (0.100, 0.17), (0.100, 0.06), (0.120, 0.05), (0.122, 0.0), (0.0, 0.0)], m=dark, seg=16)
    parts.append(place(nozzle, (0, 0.175, 1.545), pitch=math.pi / 2))
    parts.append(pipe([(0.0, 0.640, -1.545), (0.0, 0.612, -1.590), (0.0, 0.560, -1.592), (0.0, 0.530, -1.545)], 0.0115, steel_, 7, smooth_path=2))
    for o in parts:
        o.location.y -= 0.0
    return Item('jet_ski', parts, sharp=42, density=1.0, limit=5600, **phys(330, 'box', 'plastic', friction=0.45, restitution=0.12, biomes=HERE, box=(1.18, 0.66, 3.1), solids=[dict(shape='box', half=[0.56, 0.21, 1.42], center=[0, 0.22, 0.08]), dict(shape='box', half=[0.22, 0.20, 0.95], center=[0, 0.62, 0.0]), dict(shape='box', half=[0.36, 0.06, 0.08], center=[0, 1.0, -0.31])], waterline=0.24, seat=[0, 0.80, 0.15]))


def toys():
    return [jet_ski()]


if __name__ == '__main__':
    run({'praia_jet': (toys, dict(size=1024))})
