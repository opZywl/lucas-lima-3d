import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_sdf import *
from props_mats import *


EYE = (0.0695, 0.0385, -0.048)
EYE_R = 0.0130


def head(f, at, yaw=0.0, pitch=0.0, roll=0.0, scale=1.0, lids=0.35, ball=True):
    f.at(at, turn(yaw, pitch, roll), scale)
    ex, ey, ez = EYE
    f.ell((0, 0.0, 0.0), (0.082, 0.082, 0.112), 0.05)
    f.ell((0, 0.030, 0.045), (0.072, 0.060, 0.075), 0.04)
    f.box((0, -0.009, -0.116), (0.057, 0.069, 0.106), 0.036, 0.045)
    f.ell((0, 0.043, -0.090), (0.050, 0.034, 0.110), 0.035)
    f.ell((0, 0.033, -0.190), (0.047, 0.029, 0.036), 0.022)
    f.ell((0.0245, -0.026, -0.202), (0.0355, 0.049, 0.029), 0.012, True)
    f.ell((0, -0.071, -0.150), (0.037, 0.020, 0.062), 0.020)
    f.ell((0.045, -0.026, -0.038), (0.047, 0.062, 0.082), 0.035, True)
    f.ell((0.0560, 0.0580, -0.040), (0.020, 0.012, 0.038), 0.022, True)
    f.ell((ex + 0.0085, ey, ez), (0.0150, 0.0140, 0.0190), 0.009, True, op='cut')
    if ball:
        f.ell((ex, ey, ez), (EYE_R,) * 3, 0.0012, True)
    f.ell((ex - 0.0005, ey + 0.0170 - 0.0135 * lids, ez - 0.0005), (0.0150, 0.0080, 0.0185), 0.0030, True)
    f.ell((ex - 0.0015, ey - 0.0150, ez), (0.0150, 0.0055, 0.0170), 0.0035, True)
    f.chain([f.snap(q) for q in ((0, 0.004, -0.240), (0, -0.028, -0.240), (0, -0.058, -0.236))], [0.0030, 0.0036, 0.0036], 0.006, op='cut')
    lips = [(0.0, -0.0590, -0.236), (0.013, -0.0625, -0.234), (0.028, -0.0665, -0.224), (0.044, -0.0680, -0.200), (0.055, -0.0650, -0.165), (0.062, -0.0590, -0.130), (0.068, -0.0520, -0.100), (0.071, -0.0500, -0.085)]
    f.chain([f.snap(q) for q in lips], [0.0036, 0.0038, 0.0040, 0.0040, 0.0038, 0.0034, 0.0026, 0.0014], 0.006, True, op='cut')
    tilt = turn(-0.62, 0.30, 0.50)
    f.ell((0.0300, 0.0290, -0.2245), (0.0110, 0.0050, 0.0110), 0.005, True, rot=tilt, op='cut')
    f.ell((0.0315, 0.0400, -0.2120), (0.0135, 0.0055, 0.0110), 0.009, True, rot=tilt)
    ear = turn(0.95, -0.12, -0.38)
    f.ell((0.0690, 0.0870, 0.050), (0.0125, 0.0285, 0.0285), 0.014, True, rot=ear)
    f.ell((0.0780, 0.0925, 0.0400), (0.0075, 0.0200, 0.0190), 0.005, True, rot=ear, op='cut')
    eyes = [f._world((side * ex, ey, ez)) for side in (1, -1)]
    f.at()
    return eyes


def paw(f, wrist, front, out=0.0, toes=4, size=1.0, mirror=False, side=1, k=0.012):
    w, p = np.array(wrist, float), np.array(front, float)
    f.ell((p[0], p[1] + 0.004 * size, p[2] + 0.012 * size), (0.034 * size, 0.022 * size, 0.040 * size), k * 1.6, mirror)
    spread = np.linspace(-1, 1, toes)
    for i, s in enumerate(spread):
        reach = 0.040 - 0.008 * abs(s) - (0.004 if toes == 4 and i in (0, 3) else 0)
        a = (p[0] + s * 0.021 * size, p[1] + 0.004 * size, p[2] - 0.006 * size)
        b = (p[0] + s * 0.031 * size + out, p[1] - 0.006 * size, p[2] - reach * size)
        f.cone(a, b, 0.0125 * size, 0.0095 * size, 0.005, mirror)
        f.cone((b[0], b[1] + 0.001, b[2]), (b[0] + s * 0.003, b[1] - 0.004 * size, b[2] - 0.013 * size), 0.0072 * size, 0.0042 * size, 0.003, mirror)


def standing(voxel=0.005, ball=True):
    f = Field((-0.27, -0.012, -0.84), (0.27, 0.72, 0.60), voxel)
    f.ell((0, 0.350, 0.10), (0.176, 0.186, 0.36), 0.06)
    f.ell((0, 0.362, 0.30), (0.160, 0.178, 0.215), 0.08)
    f.ell((0, 0.300, 0.05), (0.158, 0.150, 0.28), 0.08)
    f.ell((0, 0.355, -0.19), (0.140, 0.165, 0.20), 0.08)
    f.cone((0, 0.392, -0.26), (0, 0.470, -0.42), 0.146, 0.112, 0.09)
    f.ell((0, 0.345, -0.355), (0.100, 0.100, 0.105), 0.08)
    f.eyes = head(f, (0, 0.503, -0.505), pitch=-0.05, lids=0.25, ball=ball)
    for sx, dz in ((1, 0.0), (-1, 0.055)):
        f.ell((sx * 0.090, 0.315, -0.205), (0.062, 0.105, 0.090), 0.05)
        f.chain([(sx * 0.098, 0.250, -0.200), (sx * 0.101, 0.165, -0.190 + dz * 0.5), (sx * 0.096, 0.070, -0.218 + dz), (sx * 0.096, 0.030, -0.232 + dz)], [0.056, 0.041, 0.030, 0.029], 0.025)
        paw(f, None, (sx * 0.097, 0.018, -0.252 + dz), out=sx * 0.003)
    for sx, dz in ((1, 0.0), (-1, -0.07)):
        f.ell((sx * 0.098, 0.300, 0.330), (0.074, 0.145, 0.135), 0.05)
        f.chain([(sx * 0.112, 0.235, 0.290 + dz * 0.4), (sx * 0.112, 0.160, 0.330 + dz * 0.8), (sx * 0.106, 0.100, 0.385 + dz), (sx * 0.104, 0.045, 0.352 + dz)], [0.066, 0.045, 0.031, 0.029], 0.028)
        f.cone((sx * 0.104, 0.040, 0.372 + dz), (sx * 0.106, 0.022, 0.300 + dz), 0.028, 0.026, 0.02)
        paw(f, None, (sx * 0.107, 0.017, 0.285 + dz), toes=3, size=1.05)
    f.ell((0, 0.405, 0.490), (0.022, 0.020, 0.020), 0.03)
    f.box((0, -0.10, 0), (2, 0.1, 2), 0.0, 0.004, op='cut')
    return f


def lying(voxel=0.005, ball=True):
    f = Field((-0.33, -0.012, -0.80), (0.33, 0.56, 0.62), voxel)
    f.ell((0, 0.182, 0.13), (0.205, 0.172, 0.40), 0.06)
    f.ell((0.012, 0.190, 0.33), (0.182, 0.170, 0.20), 0.07)
    f.ell((0, 0.105, 0.12), (0.225, 0.105, 0.36), 0.08)
    f.ell((0, 0.190, -0.15), (0.158, 0.165, 0.21), 0.08)
    f.cone((0, 0.225, -0.22), (0.004, 0.292, -0.360), 0.142, 0.110, 0.09)
    f.ell((0, 0.165, -0.29), (0.110, 0.100, 0.105), 0.08)
    f.eyes = head(f, (0.012, 0.322, -0.445), yaw=-0.20, pitch=-0.10, roll=0.03, lids=1.0, ball=ball)
    for sx, dz, dx in ((1, 0.0, 0.0), (-1, 0.03, 0.012)):
        f.ell((sx * 0.120, 0.120, -0.115), (0.066, 0.090, 0.105), 0.05)
        f.chain([(sx * (0.140 + dx), 0.060, -0.080 + dz), (sx * (0.128 + dx), 0.040, -0.210 + dz), (sx * (0.112 + dx), 0.034, -0.330 + dz)], [0.052, 0.037, 0.030], 0.028)
        paw(f, None, (sx * (0.108 + dx), 0.020, -0.362 + dz), out=sx * 0.004)
    for sx, dz in ((1, 0.0), (-1, -0.03)):
        f.ell((sx * 0.150, 0.135, 0.270), (0.074, 0.122, 0.165), 0.045)
        f.ell((sx * 0.182, 0.085, 0.160 + dz), (0.052, 0.070, 0.080), 0.04)
        f.cone((sx * 0.192, 0.036, 0.260 + dz), (sx * 0.200, 0.024, 0.130 + dz), 0.031, 0.027, 0.024)
        paw(f, None, (sx * 0.203, 0.018, 0.112 + dz), toes=3, size=1.05, out=sx * 0.006)
    f.box((0, -0.10, 0), (2, 0.1, 2), 0.0, 0.004, op='cut')
    return f


def sitting(voxel=0.005, ball=True):
    f = Field((-0.30, -0.012, -0.55), (0.30, 0.86, 0.46), voxel)
    f.ell((0, 0.178, 0.190), (0.182, 0.176, 0.195), 0.06)
    f.ell((0, 0.300, 0.085), (0.164, 0.200, 0.172), 0.09, rot=turn(0, 0.45, 0))
    f.ell((0, 0.420, -0.020), (0.142, 0.165, 0.140), 0.09, rot=turn(0, 0.35, 0))
    f.ell((0, 0.330, -0.055), (0.118, 0.140, 0.110), 0.07)
    f.cone((0, 0.460, -0.025), (0, 0.578, -0.095), 0.146, 0.116, 0.09)
    f.ell((0, 0.500, -0.115), (0.100, 0.100, 0.085), 0.07)
    f.eyes = head(f, (0, 0.630, -0.170), pitch=0.01, lids=0.45, ball=ball)
    f.ell((0.088, 0.385, -0.070), (0.062, 0.105, 0.080), 0.05, True)
    f.chain([(0.094, 0.310, -0.085), (0.095, 0.200, -0.095), (0.088, 0.085, -0.120), (0.086, 0.034, -0.130)], [0.056, 0.042, 0.032, 0.031], 0.026, True)
    paw(f, None, (0.087, 0.019, -0.152), out=0.003, mirror=True)
    f.ell((0.128, 0.165, 0.110), (0.076, 0.130, 0.160), 0.045, True, rot=turn(0, -0.35, 0))
    f.ell((0.158, 0.145, 0.010), (0.056, 0.085, 0.075), 0.035, True)
    f.cone((0.160, 0.040, 0.110), (0.166, 0.028, -0.040), 0.034, 0.029, 0.026, True)
    paw(f, None, (0.168, 0.019, -0.060), toes=3, size=1.08, out=0.005, mirror=True)
    f.box((0, -0.10, 0), (2, 0.1, 2), 0.0, 0.004, op='cut')
    return f


def low_of(high, tris, inflate=0.0):
    o = high.copy()
    o.data = high.data.copy()
    bpy.context.scene.collection.objects.link(o)
    if inflate:
        co = np.empty(len(o.data.vertices) * 3, 'f4')
        nor = np.empty(len(o.data.vertices) * 3, 'f4')
        o.data.vertices.foreach_get('co', co)
        o.data.vertices.foreach_get('normal', nor)
        o.data.vertices.foreach_set('co', co + nor * inflate)
        o.data.update()
    return decimate(o, tris)


def scaled(o, k, lift=0.0):
    o.data.transform(Matrix.Translation((0, 0, lift)) @ Matrix.Scale(k, 4))
    o.data.update()
    return o


def statue():
    stone = granite('statue_stone', True, '#0a0a0b', '#222327', scale=0.95, dirt=0.25, spark=0.22)
    base = granite('statue_base', False, '#151516', '#2f3033', scale=0.95, honed=0.62, spark=0.3)
    k, h = 1.60, 0.10
    high = scaled(relax(sitting(0.0042).mesh('statue_high', stone), 1), k, h)
    low = low_of(high, 5200)
    block = box((0.80, h, 1.10), (0, 0, 0.0), base, bevel=0)
    bm = bmesh.new()
    bm.from_mesh(block.data)
    kit._bevel(bm, 0.012, 2)
    bm.to_mesh(block.data)
    bm.free()
    uv_meters(block)
    block2 = copy(block, linked=False)
    return [Item('capybara_statue', [low, block], join([high, block2], 'statue_all'), uv='box', extrude=0.02, sharp=75, weighted=False, **phys(780, 'hull', 'stone', dynamic=False, friction=0.5, biomes=['lucas']))]


def strands(skin, count, flow, length, zone, m, seed=1, width=0.0034):
    rng = np.random.default_rng(seed)
    me = skin.data
    nv, nf = len(me.vertices), len(me.polygons)
    co, vn = np.empty(nv * 3, 'f4'), np.empty(nv * 3, 'f4')
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', vn)
    co, vn = co.reshape(-1, 3), vn.reshape(-1, 3)
    q = np.empty(len(me.loops), 'i4')
    me.loops.foreach_get('vertex_index', q)
    q = q.reshape(nf, 4)
    area = np.empty(nf, 'f4')
    me.polygons.foreach_get('area', area)
    pick = rng.choice(nf, count, p=area / area.sum())
    a, b = rng.random((2, count, 1)).astype('f4')
    mix = lambda x: (x[q[pick, 0]] * (1 - a) + x[q[pick, 1]] * a) * (1 - b) + (x[q[pick, 3]] * (1 - a) + x[q[pick, 2]] * a) * b
    p, n = mix(co), mix(vn)
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    three = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
    f = flow(three)
    f = np.stack([f[:, 0], -f[:, 2], f[:, 1]], 1)
    t = f - n * (f * n).sum(1, keepdims=True)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-5)
    side = np.cross(t, n)
    ang = rng.normal(0, 0.20, (count, 1))
    t = t * np.cos(ang) + side * np.sin(ang)
    side = np.cross(t, n)
    L = (length(three) * rng.uniform(0.7, 1.25, count))[:, None]
    keep = L[:, 0] > 0.003
    p, n, t, side, L, three = p[keep], n[keep], t[keep], side[keep], L[keep], three[keep]
    count = len(p)
    lift = rng.uniform(0.05, 0.17, (count, 1))
    W = np.minimum(L * 0.13, width) * rng.uniform(0.6, 1.3, (count, 1))
    wave = rng.normal(0, 0.05, (count, 1)) * L
    rows = []
    for s, h, w in ((0.0, -0.02, 1.0), (0.35, 0.75, 0.95), (0.72, 1.0, 0.62)):
        c = p + t * L * s + n * L * lift * h + side * wave * s * s
        rows += [c - side * W * w / 2, c + side * W * w / 2]
    rows.append(p + t * L + n * L * lift * 0.8 + side * wave)
    verts = np.stack(rows, 1).reshape(-1, 3).astype('f4')
    base = (np.arange(count) * 7)[:, None]
    quads = np.concatenate([base + np.array([0, 1, 3, 2]), base + np.array([2, 3, 5, 4])], 1).reshape(-1)
    tris = (base + np.array([4, 5, 6])).reshape(-1)
    o = bpy.data.objects.new('fur', bpy.data.meshes.new('fur'))
    bpy.context.scene.collection.objects.link(o)
    me = o.data
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', verts.ravel())
    loops = np.concatenate([quads, tris]).astype('i4')
    me.loops.add(len(loops))
    me.loops.foreach_set('vertex_index', loops)
    starts = np.concatenate([np.arange(count * 2) * 4, count * 8 + np.arange(count) * 3]).astype('i4')
    me.polygons.add(len(starts))
    me.polygons.foreach_set('loop_start', starts)
    me.update(calc_edges=True)
    me.materials.append(m)
    tilt = rng.normal(0, 0.42, (count, 1))
    nn = n + side * tilt + t * rng.normal(0.06, 0.10, (count, 1))
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    me.normals_split_custom_set_from_vertices(np.repeat(nn, 7, 0).astype('f4').tolist())
    a = me.attributes.new('var', 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.repeat(rng.random(count), 7).astype('f4'))
    a = me.attributes.new('tip', 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.tile(np.array([0, 0, 0.35, 0.35, 0.72, 0.72, 1.0], 'f4'), count))
    a = me.attributes.new('zone', 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.repeat(zone(three), 7).astype('f4'))
    return o


def fur_material():
    g = Graph('capy_fur')
    v, tip, zone = g.var(), g.attr('tip'), g.attr('zone')
    patch = g.noise(6.5, 4, 0.6, seed=2.0)
    c = g.ramp((v * 0.55 + patch * 0.55 + 0.0).clamp(), [(0.12, '#33241a'), (0.38, '#5a4029'), (0.62, '#7b5c3a'), (0.92, '#a5845a')])
    c = g.mix(c, '#ab8a60', g.xyz(g.geo('Normal'))[2].step(-0.1, -0.8) * 0.45)
    c = g.mix(c, '#271a12', zone * 0.62)
    c = g.shade(c, tip.line(0.0, 0.85, 0.42, 1.14))
    c = g.shade(c, g.ao(0.012, 6).step(0.05, 0.75, 0.55, 1.0))
    return g.finish(c, g.lerp(0.92, 0.76, tip), 0.0, None, g.ao(0.14).line(0.0, 1.0))


def skin_material():
    g = Graph('capy_skin')
    n = g.noise(240, 4, 0.7, seed=2.0)
    c = g.mix('#1d130d', '#3d291b', n)
    return g.finish(c, 0.62, 0.0, g.bump(n, 0.001, 0.6))


def eye_material():
    g = Graph('capy_eye')
    return g.finish('#0b0705', 0.06, 0.0, None, 1.0)


def animal(name, make, flow, length, zone, tris, count, meta, seed):
    skin = relax(make(0.0045, ball=False).mesh(f'{name}_skin', skin_material()), 1)
    eyes = make.eyes
    spots = np.array(eyes)

    def bare(p):
        near = np.min(np.linalg.norm(p[:, None, :] - spots[None], axis=2), axis=1)
        return length(p) * smooth_step(near, 0.015, 0.042)

    fur = strands(skin, count, flow, bare, zone, fur_material(), seed)
    low = low_of(skin, tris, 0.0028)
    balls = [ball(EYE_R, tuple(e), eye_material(), seg=14) for e in eyes]
    small = [ball(EYE_R, tuple(e), eye_material(), seg=10) for e in eyes]
    for o in balls + small:
        freeze(o)
    high = join([skin, fur] + balls, f'{name}_high')
    return Item(name, [low] + small, high, uv='box', extrude=0.011, sharp=80, weighted=False, **meta)


def smooth_step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def living():
    keep = {}

    def wrap(make, key):
        def run_(voxel, ball):
            f = make(voxel, ball)
            run_.eyes = f.eyes
            keep[key] = f
            return f
        return run_

    def flow_stand(p):
        down = 0.30 + 2.2 * (1 - smooth_step(p[:, 1], 0.10, 0.27)) + 0.5 * smooth_step(np.abs(p[:, 0]), 0.08, 0.17)
        head_ = smooth_step(-p[:, 2], 0.42, 0.52)
        down = down * (1 - head_) + 0.12 * head_
        return np.stack([p[:, 0] * 0.6, -down, np.ones(len(p))], 1)

    def flow_lie(p):
        down = 0.30 + 0.6 * smooth_step(np.abs(p[:, 0]), 0.08, 0.20)
        head_ = smooth_step(-p[:, 2], 0.36, 0.46)
        down = down * (1 - head_) + 0.12 * head_
        return np.stack([p[:, 0] * 0.7 - 0.20 * head_, -down, np.ones(len(p))], 1)

    def lengths(muzzle, base, feet):
        def fn(p):
            body = 0.044
            face = smooth_step(-p[:, 2], base, muzzle)
            L = body * (1 - face) + 0.013 * face
            low_ = 1 - smooth_step(p[:, 1], feet * 0.25, feet)
            return L * (1 - low_) + 0.011 * low_
        return fn

    def zones(muzzle, base, feet):
        def fn(p):
            return np.clip(smooth_step(-p[:, 2], base + (muzzle - base) * 0.45, muzzle + 0.10) * 0.9 + (1 - smooth_step(p[:, 1], 0.01, feet * 0.8)) * 0.8, 0, 1)
        return fn

    return [
        animal('capybara_stand', wrap(standing, 'stand'), flow_stand, lengths(0.62, 0.36, 0.20), zones(0.62, 0.36, 0.20), 5200, 150000, phys(52, 'capsule', 'soft', dynamic=False, friction=0.8, biomes=['serra', 'lucas']), 3),
        animal('capybara_lie', wrap(lying, 'lie'), flow_lie, lengths(0.55, 0.30, 0.06), zones(0.55, 0.30, 0.06), 4600, 140000, phys(52, 'box', 'soft', dynamic=False, friction=0.8, biomes=['serra', 'lucas']), 5)
    ]


if __name__ == '__main__' and '-shape' in args():
    clay = None
    for name, make in (('stand', standing), ('lie', lying), ('sit', sitting)):
        if args()[0] not in (name, 'all'):
            continue
        reset()
        clay = material('clay', '#7a5a3e', 0.55)
        o = make(0.006).mesh(name, clay)
        relax(o, 2)
        print(name, len(o.data.polygons), [np.round(v, 3).tolist() for v in bounds([o])])
        lo, hi = bounds([o])
        face = (0, hi[1] - 0.10, lo[2] + 0.17)
        for tag_, angle, at, zoom in (('q', (0.62, 0.30, -0.78), None, 1), ('s', (1.0, 0.08, 0.0), None, 1), ('f', (0.0, 0.12, -1.0), None, 1), ('h', (0.70, 0.22, -0.70), face, 2.9)):
            portrait(o, os.path.join(VIEW, 'capybara', f'{name}_{tag_}.jpg'), angle=angle, size=(560, 460), samples=12, at=at, zoom=zoom)


if __name__ == '__main__' and '-shape' not in args():
    run({
        'lucas_statue': (statue, dict(size=1024)),
        'lucas_capybara': (living, dict(size=1024, samples=32))
    })
