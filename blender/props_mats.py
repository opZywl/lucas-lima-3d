import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_lib import *

TURN = {'oak_veneer_01', 'kitchen_wood', 'rough_wood', 'weathered_planks', 'black_painted_planks', 'pine_bark'}
SPAN = {'oak_veneer_01': 1.1, 'coated_pine': 0.74, 'plywood': 0.6, 'wood_table_worn': 0.6, 'kitchen_wood': 0.6, 'rough_wood': 0.7, 'dark_wood': 1.1, 'stained_pine': 0.9}


def once(fn):
    def inner(name, *a, **kw):
        return bpy.data.materials.get(name) or fn(name, *a, **kw)
    return inner


def base_color(g, color):
    return color(g) if callable(color) else color


@once
def wood(name, tex='oak_veneer_01', size=None, color=None, contrast=1.0, value=1.0, vary=0.22, worn=0.5, dirt=0.5, rough=0.62, bump=1.0, grey=0.0, low=0.0):
    g = Graph(name)
    c, r, n, _ = g.tex(tex, size or SPAN.get(tex, 1.0), tex in TURN, bump)
    if color:
        c = g.shade(color, g.relative(c, tex, contrast))
    c = g.shade(c, (g.var() - 0.5) * 2 * vary * value + value)
    c = g.hsv(c, 0.5, 1 - grey, 1.0)
    e = g.edges(0.006) * g.noise(38, 4, 0.6, seed=1.0).step(0.35, 0.62)
    c = g.mix(c, g.hsv(c, 0.5, 0.75, 1.75), e * worn)
    k = g.grime(dirt, 0.06, 12)
    c = g.mix(c, '#15100b', k * 0.72)
    if low:
        k2 = g.low_dirt(low)
        c = g.mix(c, '#3a2f22', k2 * 0.55)
    rr = (r * 0.55 + rough * 0.6 + k * 0.15 - e * 0.05).clamp()
    return g.finish(c, rr, 0.0, n)


@once
def painted(name, color, under='oak_veneer_01', size=0.9, rough=0.4, chips=0.4, dirt=0.4, fade=0.08, bump=0.6, under_color='#a9885f', low=0.0):
    g = Graph(name)
    w, r, n, _ = g.tex(under, size, under in TURN, bump)
    bare = g.shade(under_color, g.relative(w, under))
    big = g.noise(3.1, 4, 0.55, seed=2.0)
    fine = g.noise(46, 5, 0.65, seed=4.0)
    c = g.hsv(base_color(g, color), 0.5, 1.0, (big - 0.5) * 2 * fade + (g.var() - 0.5) * 0.1 + 1)
    c = g.shade(c, g.relative(w, under, 0.18))
    e = g.edges(0.007)
    mask = ((e * 0.95 + (g.noise(17, 5, 0.6, seed=7.0) - 0.5) * 0.9 + (fine - 0.5) * 0.7) * 1.0).step(0.62 - chips * 0.35, 0.7 - chips * 0.35)
    mask = mask * (e * 1.6 + g.noise(5, 3, 0.5, seed=8.0).step(0.62 - chips * 0.12, 0.72)).clamp() * min(1.0, chips * 3)
    c = g.mix(c, bare, mask)
    k = g.grime(dirt, 0.05, 11)
    c = g.mix(c, '#1b1510', k * 0.7)
    if low:
        c = g.mix(c, '#43372a', g.low_dirt(low) * 0.55)
    rr = (g.lerp(rough, 0.82, mask) + (fine - 0.5) * 0.18 + k * 0.25).clamp()
    lift = g.bump(1 - mask, 0.0012, 0.8, n)
    return g.finish(c, rr, 0.0, lift)


@once
def coated(name, color, rough=0.42, metal=0.0, chips=0.3, rust=0.5, dirt=0.35, grain=0.25, bare='#8d8a86', low=0.0, fade=0.06):
    g = Graph(name)
    big = g.noise(2.7, 4, 0.55, seed=2.0)
    fine = g.noise(70, 5, 0.65, seed=4.0)
    e = g.edges(0.006)
    mask = (e * 1.1 + (g.noise(23, 6, 0.65, seed=7.0) - 0.5) * 1.3).step(0.75 - chips * 0.45, 0.82 - chips * 0.45) * min(1.0, chips * 4)
    steel = g.mix(bare, g.ramp(g.noise(31, 6, 0.7, seed=9.0), [(0.3, '#5d2c12'), (0.55, '#8a4a1f'), (0.8, '#3a2013')]), rust)
    c = g.hsv(base_color(g, color), 0.5, 1.0, (big - 0.5) * 2 * fade + 1)
    c = g.mix(c, steel, mask)
    k = g.grime(dirt, 0.05, 10)
    c = g.mix(c, '#17130f', k * 0.75)
    if low:
        c = g.mix(c, '#4a4035', g.low_dirt(low) * 0.5)
    rr = (g.lerp(rough, 0.72, mask) + (fine - 0.5) * grain + (big - 0.5) * 0.15 + k * 0.3).clamp()
    n = g.bump(fine * 0.5 + (1 - mask), 0.0006, grain * 1.6)
    return g.finish(c, rr, g.lerp(metal, 1 - rust, mask), n)


@once
def steel(name, color='#b9babd', rough=0.27, axis=2, streak=0.5, dirt=0.25, scale=1.0):
    g = Graph(name)
    s = [6.0, 6.0, 6.0]
    s[axis] = 420.0
    v = g.stretch(g.loc(), *[x * scale for x in s])
    line = g.noise(1.0, 3, 0.7, vector=v, seed=1.0)
    big = g.noise(2.3, 5, 0.6, seed=3.0)
    smear = g.noise(9, 5, 0.65, seed=6.0)
    k = g.grime(dirt, 0.04, 9)
    c = g.hsv(color, 0.5, 1.0, (line - 0.5) * 0.35 * streak + (big - 0.5) * 0.14 + 1)
    c = g.mix(c, '#2a2520', k * 0.6)
    rr = ((line - 0.5) * 0.3 * streak + rough + (smear - 0.5) * 0.18 + k * 0.3).clamp()
    return g.finish(c, rr, 1.0, g.bump(line, 0.00025, streak * 0.55))


@once
def cast(name, color='#1c1c1d', rough=0.5, metal=0.7, dirt=0.4, worn=0.5):
    g = Graph(name)
    fine = g.noise(150, 4, 0.7, seed=2.0)
    big = g.noise(4, 5, 0.6, seed=5.0)
    e = g.edges(0.005) * g.noise(30, 4, 0.6, seed=8.0).step(0.3, 0.6)
    c = g.hsv(color, 0.5, 1.0, (big - 0.5) * 0.5 + 1)
    c = g.mix(c, '#8f8c88', e * worn)
    k = g.grime(dirt, 0.05, 10)
    c = g.mix(c, '#241a12', k * 0.6)
    return g.finish(c, ((fine - 0.5) * 0.25 + rough + (big - 0.5) * 0.2 - e * 0.15 + k * 0.2).clamp(), g.lerp(metal, 1.0, e * worn), g.bump(fine, 0.0008, 0.5))


def scratches(g):
    total = None
    for k, rot in enumerate(((0.4, 0.9, 0.3), (1.3, 0.2, 1.1), (0.1, 2.0, 0.7), (2.2, 1.1, 0.4))):
        n = g.noise(1.0, 1, 0.3, vector=g.stretch(g.loc(), 4.5, 210, 210, rot=rot), seed=20.0 + k)
        one = n.step(0.745, 0.80)
        total = one if total is None else total + one
    return total.clamp()


@once
def plastic(name, color, rough=0.36, scuff=0.35, dirt=0.35, grain=0.12, fade=0.05, low=0.0, edge=0.25):
    g = Graph(name)
    big = g.noise(2.4, 4, 0.55, seed=2.0)
    fine = g.noise(180, 3, 0.6, seed=4.0)
    lines = scratches(g) * g.noise(6, 4, 0.6, seed=9.0).step(0.46, 0.66)
    e = g.edges(0.005) * edge
    c = g.hsv(base_color(g, color), 0.5, 1.0, (big - 0.5) * 2 * fade + 1)
    c = g.mix(c, g.hsv(c, 0.5, 0.7, 1.5), e)
    c = g.mix(c, g.hsv(c, 0.5, 0.75, 1.9), lines * scuff * 0.30)
    k = g.grime(dirt, 0.05, 9)
    c = g.mix(c, '#241e17', k * 0.7)
    if low:
        c = g.mix(c, '#4a3f31', g.low_dirt(low) * 0.6)
    smear = g.noise(11, 5, 0.65, seed=6.0)
    rr = (rough + (smear - 0.5) * 0.24 * (scuff + 0.3) + lines * scuff * 0.5 + k * 0.35).clamp()
    return g.finish(c, rr, 0.0, g.bump(fine, 0.0004, grain * 3))


@once
def fabric(name, color, tex='rough_linen', size=0.27, rough=0.93, contrast=1.0, bump=1.0, dirt=0.25, folds=0.0, fade=0.08, sheen=0.0, low=0.0):
    g = Graph(name)
    t, r, n, _ = g.tex(tex, size, False, bump)
    big = g.noise(3.3, 4, 0.55, seed=2.0)
    c = g.shade(base_color(g, color), g.relative(t, tex, contrast))
    c = g.shade(c, (big - 0.5) * 2 * fade + 1)
    k = g.grime(dirt, 0.05, 8)
    c = g.mix(c, g.hsv(c, 0.5, 1.05, 0.32), k * 0.8)
    if low:
        c = g.mix(c, '#5b4d3b', g.low_dirt(low) * 0.45)
    if folds:
        h = g.noise(5.5, 4, 0.5, seed=5.0, distort=0.6)
        n = g.bump(h, 0.03 * folds, 0.8, n)
    return g.finish(c, (r * 0.3 + rough * 0.7 - sheen).clamp(), 0.0, n)


@once
def rope(name, color='#b79a6b', strands=3, pitch=0.03, radius=0.01, dirt=0.4, rough=0.95):
    g = Graph(name)
    u, v, _ = g.xyz(g.uv(1.0))
    ph = v / (2 * math.pi * radius) * strands + u / pitch
    prof = g.math('ABSOLUTE', g.math('SINE', ph * math.pi))
    fibre = g.noise(1.0, 4, 0.7, vector=g.vec(ph * 6, u * 220, 0.0), seed=1.0)
    c = g.hsv(color, 0.5, 1.0, (fibre - 0.5) * 0.7 + 1)
    c = g.shade(c, prof.line(0.0, 0.7, 0.35, 1.05))
    k = g.grime(dirt, 0.03, 14)
    c = g.mix(c, '#2a2118', k * 0.5)
    return g.finish(c, rough, 0.0, g.bump(g.math('SQRT', prof) + fibre * 0.25, radius * 0.45, 1.0))


@once
def rubber(name, color='#151515', rough=0.78, dirt=0.4, low=0.0):
    g = Graph(name)
    fine = g.noise(120, 5, 0.7, seed=2.0)
    big = g.noise(5, 5, 0.6, seed=4.0)
    c = g.hsv(color, 0.5, 1.0, (big - 0.5) * 0.8 + 1)
    e = g.edges(0.006)
    c = g.mix(c, '#4a4846', e * 0.35 * g.noise(22, 4, 0.6, seed=6.0))
    k = g.grime(dirt, 0.05, 10)
    c = g.mix(c, '#3f372d', k * 0.35)
    if low:
        c = g.mix(c, '#6a5d4b', g.low_dirt(low) * 0.5)
    return g.finish(c, (rough + (big - 0.5) * 0.25).clamp(), 0.0, g.bump(fine, 0.0006, 0.5))


@once
def leather(name, color='#5a3319', size=0.4, rough=0.55):
    g = Graph(name)
    t, r, n, _ = g.tex('brown_leather', size, False, 1.0)
    c = g.shade(color, g.relative(t, 'brown_leather', 1.2))
    e = g.edges(0.005)
    c = g.mix(c, g.hsv(c, 0.5, 0.8, 1.9), e * 0.5)
    c = g.mix(c, '#140c06', g.grime(0.5, 0.03, 12) * 0.6)
    return g.finish(c, (r * 0.4 + rough * 0.6 - e * 0.1).clamp(), 0.0, n)


@once
def granite(name, polished=True, color='#0b0b0c', fleck='#4b4c50', scale=1.0, dirt=0.12, honed=None, spark=1.0):
    g = Graph(name)
    v = g.loc()
    cells = g.cells(260 * scale, v, 'F1', 'Color')
    tone = g.split(cells)[0]
    fine = g.noise(420 * scale, 3, 0.7, seed=1.0)
    big = g.noise(9 * scale, 5, 0.6, seed=3.0)
    c = g.mix(color, fleck, tone.step(0.80, 0.97) * 0.75)
    c = g.mix(c, '#9a9ba0', tone.step(0.965, 0.985) * fine.step(0.45, 0.6) * spark)
    c = g.hsv(c, 0.5, 1.0, (fine - 0.5) * 0.7 + (big - 0.5) * 0.5 + 1)
    k = g.grime(dirt, 0.05, 8)
    c = g.mix(c, '#2b2825', k * 0.5)
    r = 0.11 if polished else (honed or 0.48)
    smear = g.noise(6, 5, 0.65, seed=6.0)
    rr = (r + (smear - 0.5) * (0.09 if polished else 0.2) + tone.step(0.9, 1.0) * 0.06 + k * 0.4).clamp()
    n = None if polished else g.bump(fine, 0.0008, 0.35)
    return g.finish(c, rr, 0.0, n)


@once
def snow(name, tint='#eef3f8', shadow='#b9cfe4', rough=0.62, lumps=1.0, scale=1.0):
    g = Graph(name)
    c1, r1, n1, h1 = g.triplanar('snow_02', 1.1 * scale, 0.4, 0.02 * lumps)
    lump = g.noise(9 / scale, 6, 0.62, seed=2.0)
    grain_ = g.noise(130 / scale, 4, 0.7, seed=5.0)
    crust = g.noise(28 / scale, 5, 0.6, seed=8.0)
    cav = 1 - g.ao(0.16).step(0.35, 1.0)
    tone = (lump * 0.55 + crust * 0.45)
    c = g.mix(shadow, tint, (tone.step(0.22, 0.56) * 0.9 - cav * 0.55 + 0.1).clamp())
    c = g.shade(c, (grain_ - 0.5) * 0.14 + 0.98)
    glint = g.cells(420 / scale, None, 'F1', 'Color')
    gl = g.split(glint)[1].step(0.93, 0.99)
    crumb = g.cells(34 / scale, g.vmath('ADD', g.loc(), g.vmath('SCALE', g.noise(30, 3, 0.6, seed=11.0, color=True), scale=0.02)), 'SMOOTH_F1').step(0.55, 0.10) * g.noise(7 / scale, 4, 0.6, seed=12.0).step(0.42, 0.62)
    n = g.bump(lump * 0.7 + crust * 0.45 + crumb * 0.45 + grain_ * 0.10, 0.026 * lumps, 0.85, n1)
    return g.finish(c, (rough + (grain_ - 0.5) * 0.3 - gl * 0.4).clamp(), 0.0, n)


@once
def ice(name, tint='#cfe4ec', deep='#6fa3b8', rough=0.12, overlay=None):
    g = Graph(name)
    frost = g.noise(7, 6, 0.65, seed=2.0, distort=0.8)
    vein = g.cells(5.5, g.vmath('ADD', g.loc(), g.vmath('SCALE', g.noise(6, 4, 0.6, seed=3.0, color=True), scale=0.18)), 'DISTANCE_TO_EDGE').step(0.0, 0.035, 1.0, 0.0)
    bub = g.cells(70, None, 'F1').step(0.02, 0.10, 1.0, 0.0) * g.noise(4, 3, 0.5, seed=9.0).step(0.5, 0.62)
    c = g.mix(deep, tint, frost.step(0.28, 0.66))
    c = g.mix(c, '#f4fafc', (vein * 0.65 + bub * 0.8 + g.edges(0.02, 5.0) * 0.5).clamp())
    if overlay:
        c = overlay(g, c)
    rr = (rough + frost.step(0.5, 0.78) * 0.38 + vein * 0.2 + bub * 0.3).clamp()
    n = g.bump(frost * 0.6 + g.noise(26, 4, 0.6, seed=5.0) * 0.3 - vein * 0.35, 0.012, 0.55)
    return g.finish(c, rr, 0.0, n)


@once
def sandy(name, color='#d3b98c', wet=0.0, scale=1.0, bump=1.0):
    g = Graph(name)
    t, r, n, h = g.triplanar('damp_sand', 0.9 * scale, 0.35, 0.012 * bump)
    c = g.shade(color, g.relative(t, 'damp_sand', 0.7))
    grain_ = g.noise(520, 3, 0.75, seed=3.0)
    c = g.shade(c, (grain_ - 0.5) * 0.55 + 1)
    cav = 1 - g.ao(0.06).step(0.3, 0.95)
    c = g.mix(c, g.hsv(c, 0.5, 1.15, 0.42), (cav * 0.8 + wet).clamp())
    return g.finish(c, 0.94 - wet * 0.35, 0.0, g.bump(grain_, 0.0016 * bump, 0.8, n))


@once
def bark(name, tex='pine_bark', size=0.9, color=None, depth=1.0, dirt=0.4):
    g = Graph(name)
    c, r, n, _ = g.tex(tex, size, tex in TURN, 2.2 * depth)
    if color:
        c = g.shade(color, g.relative(c, tex, 1.0))
    c = g.shade(c, (g.var() - 0.5) * 0.35 + 1)
    c = g.mix(c, '#0e0b08', g.grime(dirt, 0.08, 9) * 0.7)
    return g.finish(c, (r * 0.4 + 0.55).clamp(), 0.0, n)


@once
def rings(name, color='#c49a66', center=(0.0, 0.0), radius=0.2, dark='#6b4526', cracks=0.6, layer='UVMap', dirt=0.3):
    g = Graph(name)
    x, y, _ = g.xyz(g.uv(1.0, layer=layer))
    dx, dy = x - center[0], y - center[1]
    wob = g.noise(6.0, 3, 0.5, vector=g.vec(dx, dy, g.var() * 9), seed=2.0)
    d = g.math('SQRT', dx * dx + dy * dy) / radius + (wob - 0.5) * 0.22
    ring = g.math('SINE', d * 95) * 0.5 + 0.5
    ang = g.math('ARCTAN2', dy, dx)
    crack = g.noise(1.0, 3, 0.6, vector=g.vec(ang * 7, d * 0.7, g.var() * 5), seed=4.0).step(0.60, 0.68) * cracks * d.step(0.05, 0.4)
    c = g.mix(color, dark, ring * 0.45 + d.step(0.55, 1.05) * 0.35)
    fine = g.noise(90, 4, 0.7, seed=6.0)
    c = g.shade(c, (fine - 0.5) * 0.5 + 0.98)
    c = g.mix(c, '#20140b', (crack + g.grime(dirt, 0.05, 10) * 0.5).clamp())
    return g.finish(c, 0.82, 0.0, g.bump(ring * 0.25 + fine * 0.4 - crack * 1.5, 0.003, 0.8))


def stripes(a, b, width, axis=0, soft=0.0012, layer='UVMap', offset=0.0):
    def make(g):
        x = g.xyz(g.uv(1.0, layer=layer))[axis] + offset
        t = g.math('PINGPONG', x, width)
        half = width / 2
        return g.mix(a, b, t.step(half - soft, half + soft))
    return make


def pattern(fn):
    return lambda g: fn(g)
