import re

from lucas_site import *

VIVID, LIFT = 1.22, 0.8


def palette():
    source = open(os.path.join(ROOT, 'src', 'core', 'palette.ts'), encoding='utf8').read()
    tones = dict(re.findall(r"(\w+): \['(#[0-9a-fA-F]{6})'", source))
    own = re.search(r'lucas: \{(.*?)\}', source[source.index('export const OWN'):], re.S)
    tones.update(dict(re.findall(r"(\w+): '(#[0-9a-fA-F]{6})'", own.group(1))))
    return tones


def enliven(rgb):
    grey = max(0.0004, float(np.dot(rgb, (0.2126, 0.7152, 0.0722))))
    lifted = grey ** LIFT
    return [min(0.96, max(0.0, lifted + (v * lifted / grey - lifted) * VIVID)) for v in rgb]


def plain(m, color, glow=None, power=0.0):
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial')
    if glow:
        n = t.nodes.new('ShaderNodeEmission')
        n.inputs[0].default_value = (*linear(glow), 1)
        n.inputs[1].default_value = power
    else:
        n = t.nodes.new('ShaderNodeBsdfDiffuse')
        n.inputs[0].default_value = (*enliven(linear(color)), 1)
    side, gone, mix = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeBsdfTransparent'), t.nodes.new('ShaderNodeMixShader')
    t.links.new(side.outputs['Backfacing'], mix.inputs[0])
    t.links.new(n.outputs[0], mix.inputs[1])
    t.links.new(gone.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])


def ramp(t, socket, stops, target):
    n = t.nodes.new('ShaderNodeValToRGB')
    while len(n.color_ramp.elements) < len(stops):
        n.color_ramp.elements.new(0.5)
    for e, (at, color, gain) in zip(n.color_ramp.elements, stops):
        e.position, e.color = at, (*[v * gain for v in linear(color)], 1)
    t.links.new(socket, n.inputs[0])
    t.links.new(n.outputs[0], target)


def heavens():
    w = bpy.context.scene.world
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputWorld')
    co, sep = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ')
    half = t.nodes.new('ShaderNodeMath')
    half.operation = 'MULTIPLY_ADD'
    half.inputs[1].default_value = half.inputs[2].default_value = 0.5
    t.links.new(co.outputs['Generated'], sep.inputs[0])
    t.links.new(sep.outputs[2], half.inputs[0])
    shade, seen, mix, path = t.nodes.new('ShaderNodeBackground'), t.nodes.new('ShaderNodeBackground'), t.nodes.new('ShaderNodeMixShader'), t.nodes.new('ShaderNodeLightPath')
    ramp(t, half.outputs[0], [(0.0, '#4a2fc4', 0.62), (1.0, '#8f7bff', 0.62)], shade.inputs[0])
    ramp(t, half.outputs[0], [(0.49, '#3a2468', 1), (0.52, '#ff8f98', 1), (0.68, '#5b35b0', 1), (1.0, '#1b1259', 1)], seen.inputs[0])
    t.links.new(path.outputs['Is Camera Ray'], mix.inputs[0])
    t.links.new(shade.outputs[0], mix.inputs[1])
    t.links.new(seen.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])


def dress():
    tones = palette()
    for m in bpy.data.materials:
        spec = MATS.get(m.name)
        if not spec or not m.use_nodes:
            continue
        if spec.get('emissive'):
            plain(m, '#000000', spec['emissive'], min(spec.get('power', 1), 1.7))
        else:
            plain(m, tones.get(m.name, spec.get('color', '#9a9a9a')))


def light_up(hub, gain=1.0):
    for q, lamp in enumerate(hub.lamps):
        spot = lamp['angle'] is not None
        li = bpy.data.lights.new(f'ver{q}', 'SPOT' if spot else 'POINT')
        li.energy, li.color, li.shadow_soft_size = lamp['power'] * gain, linear(lamp['color']), lamp['size']
        o = bpy.data.objects.new(li.name, li)
        o.location = P(*lamp['at'])
        if spot:
            li.spot_size, li.spot_blend = math.radians(lamp['angle']), 0.6
            o.rotation_euler = (P(*lamp['aim']) - P(*lamp['at'])).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o)


def sunset(elevation=38, azimuth=140, strength=3.6):
    li = sun(elevation, 0, strength, '#ffa872', 0.8)
    a, e = math.radians(azimuth), math.radians(elevation)
    li.rotation_euler = P(math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)).to_track_quat('Z', 'Y').to_euler()


def look(hub, shots, size=(1280, 720), samples=12, ground=True, lamps=True):
    bpy.context.view_layer.update()
    if ground and not bpy.data.objects.get('previa'):
        g = hub.terrain.patch(hub.center, hub.half * 1.6, 2.0, 0.3, 'previa')
        g.data.materials.append(material('camada', '#5cb084', 0.9))
        plain(bpy.data.materials['camada'], '#5cb084')
    dress()
    heavens()
    sunset()
    if lamps:
        light_up(hub)
    hub._stand_ins(True)
    protos = bpy.data.collections.get('protos')
    if protos:
        protos.hide_render = True
    for path, eye, target, lens in shots:
        shot(path, eye, target, lens, size, samples, look='Standard')


def sheet(paths, out, columns=2):
    images = [bpy.data.images.load(os.path.join(ROOT, p), check_existing=False) for p in paths]
    w, h = images[0].size
    rows = math.ceil(len(images) / columns)
    whole = np.zeros((rows * h, columns * w, 4), 'f4')
    whole[..., 3] = 1
    for q, img in enumerate(images):
        flat = np.empty(w * h * 4, 'f4')
        img.pixels.foreach_get(flat)
        r, k = divmod(q, columns)
        whole[(rows - 1 - r) * h:(rows - r) * h, k * w:(k + 1) * w] = flat.reshape(h, w, 4)
    img = bpy.data.images.new('folha', columns * w, rows * h)
    img.pixels.foreach_set(whole.ravel())
    img.filepath_raw = os.path.join(ROOT, out)
    img.file_format = 'JPEG'
    img.save(quality=86)
    for p in paths:
        os.remove(os.path.join(ROOT, p))
    print(f'[folha] {out}', flush=True)
