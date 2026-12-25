import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
import re
import time
import serra_site
from serra_site import *
from kit import MATS


def reveal():
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        t = m.node_tree
        out = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not out or not out.inputs[0].links:
            continue
        old = out.inputs[0].links[0].from_socket
        geo, mix, red = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeMixShader'), t.nodes.new('ShaderNodeEmission')
        red.inputs[0].default_value = (1, 0, 0.1, 1)
        red.inputs[1].default_value = 2
        t.links.new(geo.outputs['Backfacing'], mix.inputs[0])
        t.links.new(old, mix.inputs[1])
        t.links.new(red.outputs[0], mix.inputs[2])
        t.links.new(mix.outputs[0], out.inputs[0])


def palette():
    text = open(os.path.join(ROOT, 'src', 'core', 'palette.ts'), encoding='utf8').read()
    tones = dict(re.findall(r"(\w+): \['(#[0-9a-f]{6})', [\d.]+\]", text))
    own = re.search(r"\n  serra: \{\n(.*?)\n  \}", text, re.S)
    tones.update(re.findall(r"(\w+): '(#[0-9a-f]{6})'", own.group(1)))
    return tones


def toon():
    tones = palette()
    for m in bpy.data.materials:
        name = m.name.split('.')[0]
        spec = MATS.get(name)
        if spec is None:
            continue
        hexa = tones.get(name) or spec.get('color') or spec.get('tint') or {'turf': '#8cc63f', 'cliff': '#c88ab0'}.get(name, '#ffffff')
        rgb = [((int(hexa[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5)]
        m.use_nodes = True
        t = m.node_tree
        t.nodes.clear()
        out, face = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeBsdfDiffuse')
        face.inputs[0].default_value = (*rgb, 1)
        t.links.new(face.outputs[0], out.inputs[0])


def light(azimuth=-35, elevation=28):
    sky('day', 0.55)
    li = sun(elevation, 0, 4.2, '#ffd9ae', 0.8)
    a, e = math.radians(azimuth), math.radians(elevation)
    li.rotation_euler = P(math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)).to_track_quat('Z', 'Y').to_euler()


if __name__ == '__main__':
    what = args()[0]
    module = importlib.import_module(f'serra_{what}')
    start = time.time()
    b = Serra()
    shots = module.sample(b)
    b.flush()
    print({k: v for k, v in b.count.items()}, 'total', sum(b.count.values()), {k: triangles([v['object']]) for k, v in b.protos.items()}, f'{time.time() - start:.1f}s', flush=True)
    bpy.context.view_layer.update()
    box((260, 0.1, 200), (0, -0.1, 0), 'turf')
    b._stand_ins(True)
    protos = bpy.data.collections.get('protos')
    if protos:
        protos.hide_render = True
    light()
    toon()
    world = bpy.context.scene.world
    world.node_tree.nodes.clear()
    back_, glow = world.node_tree.nodes.new('ShaderNodeOutputWorld'), world.node_tree.nodes.new('ShaderNodeBackground')
    glow.inputs[0].default_value = (0.42, 0.36, 0.85, 1)
    glow.inputs[1].default_value = 0.75
    world.node_tree.links.new(glow.outputs[0], back_.inputs[0])
    back = 'costas' in args()
    if back:
        reveal()
    only = [a for a in args()[1:] if a != 'costas']
    for name, eye, target, lens in shots:
        if only and name not in only:
            continue
        shot(f'notes/serra/try_{what}_{name}{"_verso" if back else ""}.jpg', eye, target, lens, (1500, 900), 12 if back else 24)
