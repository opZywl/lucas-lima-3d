import importlib, math, os, sys, time
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K
import car_lib as L

OUT = os.path.join(K.ROOT, 'notes', 'car')
VIEWS = {
    'front34': ((-3.6, 1.35, -4.6), (0, 0.78, -0.15), 50),
    'front34r': ((3.6, 1.35, -4.6), (0, 0.78, -0.15), 50),
    'low': ((-2.7, 0.45, -3.9), (0, 0.80, -0.5), 42),
    'side': ((-7.2, 1.15, 0.02), (0, 0.92, 0.02), 55),
    'sider': ((7.2, 1.15, 0.02), (0, 0.92, 0.02), 55),
    'rear34': ((-3.5, 1.7, 4.5), (0, 0.85, 0.3), 50),
    'rear34r': ((3.5, 1.7, 4.5), (0, 0.85, 0.3), 50),
    'rear': ((0, 1.35, 7.2), (0, 0.95, 0), 58),
    'front': ((0, 1.1, -7.2), (0, 0.90, 0), 58),
    'top': ((0.01, 8.5, 0.0), (0, 0, 0), 55),
    'chase': ((0.0, 2.9, 7.4), (0, 1.0, 0), 40),
    'top34': ((-3.0, 4.6, -3.4), (0, 0.9, 0.1), 50),
    'grille': ((-0.9, 0.98, -3.6), (-0.1, 0.86, -1.9), 60),
    'headlight': ((-1.15, 0.95, -2.75), (-0.58, 0.88, -1.93), 70),
    'door': ((-2.6, 1.15, -0.5), (-0.8, 0.95, 0.05), 50),
    'handle': ((-1.55, 1.10, 0.05), (-0.82, 0.98, 0.28), 60),
    'tail': ((-1.25, 0.98, 2.9), (-0.60, 0.88, 1.85), 55),
    'gate': ((-0.5, 1.15, 4.2), (0.0, 0.95, 1.85), 55),
    'wheel': ((-2.1, 0.55, -1.75), (-0.90, 0.44, -1.30), 60),
    'arch': ((-1.75, 0.30, -0.35), (-0.75, 0.62, -1.25), 40),
    'under': ((-1.9, 0.12, -2.9), (0.1, 0.45, -0.4), 35),
    'under2': ((-1.2, -2.6, 0.2), (0, 0.4, 0.0), 32),
    'cargo_a': ((-2.9, 3.0, -3.3), (0, 1.75, 0.4), 52),
    'cargo_b': ((2.7, 3.1, 4.0), (0, 1.75, 0.5), 52),
    'nose': ((-1.5, 1.35, -4.3), (0, 0.98, -1.6), 62),
    'inside': ((-1.05, 1.50, -0.05), (0.15, 1.05, -0.55), 24),
    'driver': ((-0.38, 1.50, 0.12), (-0.20, 1.18, -0.8), 20),
    'windscreen': ((-0.9, 1.75, -2.5), (0.0, 1.35, -0.6), 45),
    'rack': ((-1.9, 2.5, -1.7), (0, 1.80, 0.3), 40),
    'step': ((-2.0, 0.75, 0.9), (-0.85, 0.50, 0.0), 40),
    'bumper': ((-0.9, 0.85, -3.4), (0.0, 0.62, -2.0), 50),
    'rbumper': ((-0.9, 0.80, 3.4), (0.0, 0.62, 1.9), 50),
    'mirror': ((-1.7, 1.45, -1.6), (-0.93, 1.22, -0.62), 60),
    'snorkel': ((2.3, 1.75, -1.9), (0.85, 1.35, -0.75), 45),
}


def studio(strength=1.0, floor=True):
    scene = bpy.context.scene
    w = scene.world
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputWorld')
    bg = t.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value = (0.36, 0.38, 0.42, 1)
    bg.inputs[1].default_value = 0.55 * strength
    t.links.new(bg.outputs[0], out.inputs[0])

    def area(loc, target, size, power):
        li = bpy.data.lights.new('area', 'AREA')
        li.shape = 'RECTANGLE'
        li.size, li.size_y = size
        li.energy = power
        o = bpy.data.objects.new('area', li)
        scene.collection.objects.link(o)
        o.location = K.P(*loc)
        o.rotation_euler = (K.P(*target) - K.P(*loc)).to_track_quat('-Z', 'Y').to_euler()
    area((0, 5.2, 0), (0, 0, 0), (2.4, 6.0), 420 * strength)
    area((-6, 2.6, -2.5), (0, 0.8, 0), (1.2, 4.5), 330 * strength)
    area((6, 2.4, 2.0), (0, 0.8, 0), (1.0, 5.0), 260 * strength)
    area((-1.5, 2.2, -7), (0, 0.8, 0), (4.0, 1.0), 260 * strength)
    area((1.5, 2.2, 7), (0, 0.8, 0), (4.0, 1.0), 260 * strength)
    if not floor:
        area((0, -4, 0), (0, 0, 0), (5, 7), 500 * strength)
        return
    grey = K.material('floor', '#5a5a5c', 0.55)
    bm = K.bmesh.new()
    K.bmesh.ops.create_circle(bm, cap_ends=True, segments=64, radius=14)
    K.from_bm('floor', bm, grey)


def emitter(name, color, power):
    return K.material(name, color, 0.3, 0, color, power)


LAMPS = {'light_head': ('head', '#ffffff', 30), 'light_ring': ('ring', '#ffffff', 9), 'light_bar': ('bar', '#ffffff', 40), 'light_tail': ('tail', '#ff1408', 6), 'light_brake': ('brake', '#ff1408', 22), 'light_reverse': ('reverse', '#ffffff', 10), 'light_blink_l': ('blink', '#ff7a00', 14), 'light_blink_r': ('blink', '#ff7a00', 14), 'light_plate': ('plate', '#ffffff', 1.2), 'light_interior': ('interior', '#ffffff', 2)}
IDLE = {'light_tail': '#7a0d0a', 'light_brake': '#5c0a08', 'light_blink_l': '#b8560f', 'light_blink_r': '#b8560f'}


def place(name, part, pivot, rot):
    o = L.to_object(part, name)
    if pivot is not None:
        o.location = K.P(*pivot)
    if rot is not None:
        c = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)
        o.rotation_euler = K.Matrix((c @ np.asarray(rot) @ c.T).tolist()).to_euler()
    return o


def place_nodes(on=(), hide=()):
    for name, (part, pivot, rot) in L.NODES.items():
        if name in hide:
            continue
        o = place(name, part, pivot, rot)
        if name in LAMPS:
            key, color, power = LAMPS[name]
            lit = key in on
            o.data.materials.append(emitter('m_' + name, color, power) if lit else K.material('m_' + name, IDLE.get(name, '#d8dadd'), 0.25))
        else:
            L.preview_slots(o)
        print(name, part.tris())


def shoot(names, prefix, samples=40, size=(960, 540)):
    os.makedirs(OUT, exist_ok=True)
    for n in names:
        eye, at, lens = VIEWS[n]
        t = time.time()
        K.shot(os.path.join(OUT, f'{prefix}_{n}.jpg'), eye, at, lens, size, samples, exposure=0.35, look='AgX')
        print(f'{n} {time.time() - t:.1f}s')
