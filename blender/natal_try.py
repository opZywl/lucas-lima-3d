import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from natal_life import *


def reveal():
    for m in bpy.data.materials:
        if not m.use_nodes or m.name.startswith(('brilho', 'camada')):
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


def frosted():
    for m in bpy.data.materials:
        if not m.use_nodes or m.name.startswith(('brilho', 'camada', 'snow', 'window', 'bulb', 'ice', 'cobble')):
            continue
        t = m.node_tree
        p = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not p:
            continue
        geo, sep, ramp, mix = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeMapRange'), t.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        ramp.inputs[1].default_value, ramp.inputs[2].default_value, ramp.inputs[4].default_value = 0.62, 0.9, 0.82
        t.links.new(geo.outputs['Normal'], sep.inputs[0])
        t.links.new(sep.outputs[2], ramp.inputs[0])
        t.links.new(ramp.outputs[0], mix.inputs[0])
        base = p.inputs['Base Color']
        if base.links:
            t.links.new(base.links[0].from_socket, mix.inputs[6])
        else:
            mix.inputs[6].default_value = base.default_value
        mix.inputs[7].default_value = (0.82, 0.88, 0.96, 1)
        t.links.new(mix.outputs[2], base)


def lights(v):
    for i, lamp in enumerate(v.lamps):
        li = bpy.data.lights.new(f'l{i}', 'SPOT' if lamp['angle'] else 'POINT')
        li.energy, li.color, li.shadow_soft_size = lamp['power'], linear(lamp['color']), lamp['size']
        o = bpy.data.objects.new(li.name, li)
        o.location = P(*lamp['at'])
        if lamp['angle']:
            li.spot_size, li.spot_blend = math.radians(lamp['angle']), 0.6
            o.rotation_euler = (P(*lamp['aim']) - P(*lamp['at'])).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o)


def dusk(strength=0.55, warm=1.3):
    box((400, 0.1, 400), (0, -0.1, 0), 'snow_fresh')
    sky('dusk', strength)
    li = sun(14, 0, warm, '#ff9d63', 0.8)
    a, e = math.radians(250), math.radians(14)
    li.rotation_euler = (P(math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e))).to_track_quat('Z', 'Y').to_euler()


def stage(v, shots, samples=24, exposure=0.4, strength=0.55, warm=1.3):
    for s in SITES:
        s.done()
    print(v.count, flush=True)
    bpy.context.view_layer.update()
    dusk(strength, warm)
    v._stand_ins(True)
    if 'costas' in args():
        reveal()
    else:
        frosted()
    lights(v)
    protos = bpy.data.collections.get('protos')
    if protos:
        protos.hide_render = True
    log('pronto para fotos')
    for name, eye, at, lens, size in shots:
        shot(f'notes/natal/{name}.jpg', eye, at, lens, size, samples, exposure=exposure)
        log(name)
