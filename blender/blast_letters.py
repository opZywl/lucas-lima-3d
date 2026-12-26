import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blast_clay import *

TALL = 3.2
DEEP = 1.0
ROUND = 0.13
FRONT, SIDE, EDGE = '#fffaf2', '#a98cf5', '#fff3e6'
SHAPES = {
    'L': [((-0.33, 0.5), (0.17, 0.5)), ((0.1, 0.1), (0.4, 0.1))],
    'U': [((-0.36, 0.56), (0.14, 0.44)), ((0.36, 0.56), (0.14, 0.44)), ((0.0, 0.12), (0.4, 0.12))],
    'C': [((-0.35, 0.5), (0.15, 0.4)), ((0.06, 0.89), (0.38, 0.11)), ((0.06, 0.11), (0.38, 0.11))],
    'A': [((-0.31, 0.27), (0.17, 0.27)), ((0.31, 0.27), (0.17, 0.27)), ((0.0, 0.76), (0.22, 0.24)), ((0.0, 0.3), (0.3, 0.09))],
    'S': [((0.0, 0.89), (0.42, 0.11)), ((0.0, 0.5), (0.38, 0.12)), ((0.0, 0.11), (0.44, 0.11)), ((-0.32, 0.7), (0.16, 0.15)), ((0.32, 0.3), (0.16, 0.15))],
    'I': [((0.0, 0.5), (0.5, 0.5))],
    'M': [((-0.37, 0.5), (0.13, 0.5)), ((0.37, 0.5), (0.13, 0.5)), ((-0.13, 0.62), (0.14, 0.26)), ((0.13, 0.62), (0.14, 0.26))]
}


def outline(char, size, depth, bevel, fat):
    cu = bpy.data.curves.new('glyph', 'FONT')
    cu.body = char
    cu.font = bpy.data.fonts.load(os.path.join(kit.FONTS, 'SpaceGrotesk-Bold.ttf'), check_existing=True)
    cu.size = size
    cu.extrude = depth / 2 - bevel
    cu.bevel_depth = bevel
    cu.bevel_resolution = 1
    cu.offset = fat - bevel
    cu.resolution_u = 5
    cu.align_x = 'CENTER'
    o = bpy.data.objects.new('glyph', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    return me


def span(me):
    co = np.array([v.co[:] for v in me.vertices])
    return co.min(0), co.max(0)


def letter(char, size):
    me = outline(char, size, DEEP, ROUND, 0.035)
    low, high = span(me)
    wide, tall = high[0] - low[0], high[1] - low[1]
    me.transform(Matrix.Translation((-(low[0] + high[0]) / 2, -(low[1] + high[1]) / 2, 0)))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.002)
    bm.normal_update()
    for f in bm.faces:
        lean = abs(f.normal.z)
        f.material_index = 0 if lean > 0.9 else 1 if lean < 0.2 else 2
    parts = [{'at': [round(float(v), 4) for v in (x * wide, (y - 0.5) * tall, 0)], 'half': [round(float(v), 4) for v in (min(hx, 0.5) * wide, hy * tall, DEEP / 2)]} for (x, y), (hx, hy) in SHAPES[char]]
    c = Clay(f'letter_{char}', wide=round(float(wide), 4), tall=round(float(tall), 4), parts=parts)
    c.add(bm, [FRONT, SIDE, EDGE], angle=44)
    return c.bake(reach=1.5, rays=28, power=0.6)


def build():
    kit.reset()
    low, high = span(outline('L', 1, 0.1, 0.01, 0))
    size = TALL / (high[1] - low[1])
    made = [letter(char, size * (TALL - 0.07) / TALL) for char in 'LUCASIM']
    write(os.path.join(OUT, 'letters.glb'), made)
    return made


if __name__ == '__main__':
    made = build()
    if 'shot' in kit.args():
        by = {c.name[-1]: c for c in made}
        row, spots, x = [], [], 0
        for ch in 'LUCAS LIMA':
            if ch == ' ':
                x += 2.2
                continue
            c = by[ch]
            w = c.extras['wide']
            row.append(c)
            spots.append((x + w / 2, c.extras['tall'] / 2, 0))
            x += w + 0.5
        spots = [(a - x / 2, b, z) for a, b, z in spots]
        show(row, 'notes/bombas/m_letters.jpg', spots, (-6, 6.5, 31), (0, 1.4, 0), lens=34, size=(1700, 520))
