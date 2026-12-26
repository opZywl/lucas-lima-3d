import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blast_clay import *

WORLD = 1.444
SIZE, DEEP, THICK, RIM = 1.44 * WORLD, 0.46 * WORLD, 0.03 * WORLD, 0.02 * WORLD
BEND = 6
TONE = '#fff7fb'
GLYPHS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'letters.json')))


def contours(char):
    marks = GLYPHS[char].split()
    scale = SIZE / GLYPHS['resolution']
    out, i = [], 0

    def point(k):
        return np.array([float(marks[k]), float(marks[k + 1])]) * scale

    while i < len(marks):
        kind = marks[i]
        if kind == 'm':
            out.append([point(i + 1)])
            i += 3
        elif kind == 'l':
            out[-1].append(point(i + 1))
            i += 3
        elif kind == 'q':
            a, end, bend = out[-1][-1], point(i + 1), point(i + 3)
            for k in range(1, BEND + 1):
                t = k / BEND
                out[-1].append(a * (1 - t) ** 2 + bend * 2 * t * (1 - t) + end * t * t)
            i += 5
        elif kind == 'b':
            a, end, b, c = out[-1][-1], point(i + 1), point(i + 3), point(i + 5)
            for k in range(1, BEND + 1):
                t = k / BEND
                out[-1].append(a * (1 - t) ** 3 + b * 3 * t * (1 - t) ** 2 + c * 3 * t * t * (1 - t) + end * t ** 3)
            i += 7
        else:
            i += 1
    loops = []
    for loop in out:
        kept = [p for k, p in enumerate(loop) if np.linalg.norm(p - loop[k - 1]) > 1e-4]
        loops.append(np.array(kept))
    return loops


def solid(loops):
    cu = bpy.data.curves.new('glyph', 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    cu.extrude = DEEP / 2
    cu.bevel_depth = THICK
    cu.bevel_resolution = 1
    cu.offset = RIM - THICK
    for loop in loops:
        line = cu.splines.new('POLY')
        line.points.add(len(loop) - 1)
        for spot, (x, y) in zip(line.points, loop):
            spot.co = (x, y, 0, 1)
        line.use_cyclic_u = True
    o = bpy.data.objects.new('glyph', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    return me


def inside(loops, x, y):
    hit = np.zeros(x.shape, bool)
    for loop in loops:
        for (ax, ay), (bx, by) in zip(loop, np.roll(loop, -1, 0)):
            if ay == by:
                continue
            crossed = ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
            hit ^= crossed
    return hit


def boxes(loops, low, high, columns=18, rows=22, most=6):
    xs = low[0] + (np.arange(columns) + 0.5) / columns * (high[0] - low[0])
    ys = low[1] + (np.arange(rows) + 0.5) / rows * (high[1] - low[1])
    full = inside(loops, *np.meshgrid(xs, ys))
    left = full.copy()
    out = []

    def area(grid):
        return np.pad(grid.astype(int).cumsum(0).cumsum(1), ((1, 0), (1, 0)))

    solid_sum = area(full)
    while len(out) < most and left.sum() > full.sum() * 0.04:
        fresh = area(left)
        best, pick = 0, None
        for j0 in range(rows):
            for j1 in range(j0 + 2, rows + 1):
                for i0 in range(columns):
                    i1 = np.arange(i0 + 2, columns + 1)
                    if not len(i1):
                        continue
                    count = lambda s: s[j1, i1] - s[j0, i1] - s[j1, i0] + s[j0, i0]
                    worth = count(fresh) - 2.2 * ((i1 - i0) * (j1 - j0) - count(solid_sum))
                    k = int(worth.argmax())
                    if worth[k] > best:
                        best, pick = worth[k], (j0, j1, i0, int(i1[k]))
        if pick is None or best < 3:
            break
        j0, j1, i0, i1 = pick
        left[j0:j1, i0:i1] = False
        out.append((i0 / columns, i1 / columns, j0 / rows, j1 / rows))
    return out


def letter(char):
    loops = contours(char)
    me = solid(loops)
    co = np.array([v.co[:] for v in me.vertices])
    low, high = co.min(0), co.max(0)
    size = high - low
    me.transform(Matrix.Translation(-Vector((low + high) / 2)))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.001)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts = []
    for a, b, c, d in boxes(loops, low, high):
        at = ((a + b) / 2 - 0.5) * size[0], ((c + d) / 2 - 0.5) * size[1], 0
        half = (b - a) / 2 * size[0], (d - c) / 2 * size[1], size[2] / 2
        parts.append({'at': [round(float(v), 4) for v in at], 'half': [round(float(v), 4) for v in half]})
    clay = Clay(f'letter_{char}', wide=round(float(size[0]), 4), tall=round(float(size[1]), 4), deep=round(float(size[2]), 4), parts=parts)
    clay.add(bm, TONE, angle=44)
    return clay.bake(reach=0.9, rays=28, power=0.5)


def build():
    kit.reset()
    made = [letter(char) for char in 'LUCASIM']
    for clay in made:
        print('[letra]', clay.name, clay.extras['wide'], clay.extras['tall'], clay.extras['deep'], len(clay.extras['parts']))
    write(os.path.join(OUT, 'letters.glb'), made)
    return made


if __name__ == '__main__':
    build()
