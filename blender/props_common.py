import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_parts import *


def crates():
    return [
        scanned('wooden_crate_01', 'wooden_crate_01', phys(16, 'box', 'wood'), tris=1700),
        scanned('wooden_crate_02', 'wooden_crate_02', phys(24, 'box', 'wood'), yaw=math.pi / 2, tris=1700)
    ]


def barrels():
    return [
        scanned('Barrel_01', 'Barrel_01', phys(22, 'cylinder', 'metal', friction=0.45, restitution=0.2), tris=1500),
        scanned('barrel_03', 'barrel_03', phys(20, 'cylinder', 'metal', friction=0.45, restitution=0.2), tris=1400)
    ]


def traffic_cone():
    pvc = plastic('cone_pvc', '#d8420f', 0.46, scuff=0.8, dirt=0.5, low=0.16, fade=0.1)
    band = plastic('cone_band', '#d9dadb', 0.3, scuff=0.7, dirt=0.6, fade=0.04)
    foot = rubber('cone_foot', '#161616', 0.8, low=0.05)
    base = box((0.38, 0.036, 0.38), (0, 0, 0), foot, bevel=0)
    bm = bmesh.new()
    bm.from_mesh(base.data)
    corners = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.01]
    bmesh.ops.bevel(bm, geom=corners, offset=0.055, segments=4, profile=0.5, affect='EDGES')
    bm.normal_update()
    rim = [e for e in bm.edges if e.calc_face_angle(0) > 1.0 and min(v.co.z for v in e.verts) > 0.03]
    bmesh.ops.bevel(bm, geom=rim, offset=0.008, segments=2, profile=0.5, affect='EDGES')
    bm.to_mesh(base.data)
    bm.free()
    uv_meters(base)
    r = lambda y: 0.131 - (y - 0.07) * (0.131 - 0.031) / 0.665
    skin = [(0.166, 0.034), (0.160, 0.041), (0.145, 0.047), (0.135, 0.058), (r(0.07), 0.07), (r(0.24), 0.24), (r(0.45), 0.45), (r(0.6), 0.6), (r(0.725), 0.725), (0.0335, 0.735), (0.0325, 0.744), (0.0285, 0.748), (0.0245, 0.744), (0.0245, 0.72), (0.030, 0.66), (0.0, 0.655)]
    cone = lathe(skin, m=pvc, seg=28)
    parts = [base, cone]
    for lo, hi in ((0.315, 0.415), (0.49, 0.565)):
        t = 0.0016
        parts.append(lathe([(r(lo) - 0.001, lo - 0.0015), (r(lo) + t, lo), (r((lo + hi) / 2) + t, (lo + hi) / 2), (r(hi) + t, hi), (r(hi) - 0.001, hi + 0.0015)], m=band, seg=28))
    return Item('traffic_cone', parts, sharp=40, **phys(3.2, 'hull', 'plastic', friction=0.75, restitution=0.25))


def bollard():
    body = coated('bollard_paint', '#121213', 0.42, 0.3, chips=0.32, rust=0.35, dirt=0.3, low=0.12)
    cap = steel('bollard_steel', '#b4b5b8', 0.24, axis=2)
    band = plastic('bollard_band', '#dfe0e2', 0.28, scuff=0.4, dirt=0.4)
    bolt = steel('bollard_bolt', '#8c8a86', 0.4, axis=2, dirt=0.8)
    tube_ = lathe([(0.0, 0.0), (0.122, 0.0), (0.125, 0.003), (0.125, 0.014), (0.121, 0.018), (0.090, 0.0185), (0.0875, 0.021), (0.084, 0.026), (0.084, 0.745), (0.0825, 0.748), (0.0785, 0.749), (0.0785, 0.751), (0.0825, 0.752), (0.084, 0.755), (0.084, 0.872), (0.0825, 0.875), (0.078, 0.876)], m=body, seg=32)
    top = lathe([(0.078, 0.874), (0.0845, 0.877), (0.086, 0.881), (0.086, 0.905), (0.0835, 0.913), (0.074, 0.923), (0.054, 0.933), (0.028, 0.9385), (0.0, 0.94)], m=cap, seg=32)
    ring = lathe([(0.0835, 0.774), (0.0848, 0.776), (0.0848, 0.844), (0.0835, 0.846)], m=band, seg=32)
    parts = [tube_, top, ring]
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        x, z = math.cos(a) * 0.1055, math.sin(a) * 0.1055
        parts.append(cyl(0.0125, 0.0025, (x, 0.0175, z), bolt, seg=14, bevel=0.0006))
        parts.append(cyl(0.0088, 0.008, (x, 0.019, z), bolt, seg=6, bevel=0.0012, yaw=random.random()))
    return Item('bollard', parts, sharp=35, **phys(45, 'cylinder', 'metal', dynamic=False, friction=0.5, biomes=['lucas', 'natal', 'praia']))


def metal():
    lamp = scanned('street_lamp_01', 'street_lamp_01', phys(120, 'cylinder', 'metal', dynamic=False, radius=0.09, biomes=['natal', 'praia']), tris=3600, glows={'street_lamp_01_glass': 'bulb_warm'}, remove=['street_lamp_01_bulb'], extrude=0.006, density=0.75)
    return barrels() + [traffic_cone(), bollard(), lamp]


def bench_parts(objs):
    byname = {o.name.split('.')[0]: o for o in objs}
    shift = {'legs_single': (0.2, 0, 0), 'back_support_r': (0.02, 0.025, 0), 'back_support_l': (-0.02, 0.025, 0), 'seat_back': (0, 0.025, 0), 'crossbar': (0, 0.1, 0), 'suspended_support_01': (0, 0.1, 0), 'arm_rest_01': (0.2, -0.092, 0)}
    for name, v in shift.items():
        byname[name].data.transform(Matrix.Translation(P(*v)))
    lo, hi = bounds([byname['seat']])
    mid = float(lo[0] + hi[0]) / 2
    each_vertex(byname['seat_back'], lambda v: np.stack([(v[:, 0] - mid) * 1.042 + mid, v[:, 1], v[:, 2]], 1))
    each_vertex(byname['arm_rest_01'], lambda v: np.stack([v[:, 0], v[:, 1], (v[:, 2] - 0.3) * 0.82 + 0.3], 1))
    out = list(objs)
    for name in ('legs_single', 'arm_rest_01'):
        o = copy(byname[name], linked=False)
        o.data.transform(Matrix.Translation((mid, 0, 0)) @ Matrix.Scale(-1, 4, (1, 0, 0)) @ Matrix.Translation((-mid, 0, 0)))
        o.data.flip_normals()
        out.append(o)
    return out


def street():
    return [
        scanned('concrete_road_barrier_02', 'concrete_road_barrier_02', phys(900, 'box', 'stone', friction=0.8, restitution=0.03), tris=1500, extrude=0.02, density=0.8),
        scanned('metal_trash_can', 'metal_trash_can', phys(14, 'cylinder', 'metal', friction=0.45, restitution=0.2), parts=['metal_trash_can'], skip=['rust', 'lid'], tris=2200),
        wrapped('fire_hydrant', 'fire_hydrant', phys(60, 'cylinder', 'metal', friction=0.6), 0.0048, 0.0070, 0.0062, 2600, 0.012, parts=['fire_hydrant'], skip=['aged'], tint='#e8d2cf')
    ]


def garden():
    return [
        scanned('street_bench', 'modular_street_seating', phys(70, 'box', 'wood', friction=0.7), parts=['seat', 'seat_back', 'suspended_support_01', 'back_support_l', 'back_support_r', 'crossbar', 'legs_single', 'arm_rest_01'], skip=['seat_bench'], prepare=bench_parts, yaw=math.pi, tris=4200, extrude=0.004),
        scanned('planter_box_01', 'planter_box_01', phys(60, 'box', 'wood', friction=0.8), tris=1500, density=0.9, extrude=0.003),
        scanned('planter_box_02', 'planter_box_02', phys(75, 'box', 'wood', friction=0.8), tris=1500, density=0.9, extrude=0.003)
    ]


run({
    'common_crates': (crates, dict(size=1024)),
    'common_metal': (metal, dict(size=1024)),
    'common_street': (street, dict(size=1024)),
    'common_garden': (garden, dict(size=1024))
})
