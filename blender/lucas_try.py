import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lucas_long import *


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


def stage():
    box((130, 0.1, 80), (0, FLOOR - 0.1, 10), 'granite_rough')
    sky('night', 6)
    sun(38, 40, 1.2, '#c9d2ea')


def site(b, name, x, seed, **kw):
    s = Site(b, name, 0, 0, seed, at=(x, 0), yaw=0, **kw)
    for sx in (-4, 4):
        s.lamp((sx, 0.3, 5.5), 6000, (sx * 0.6, 10, -2), 85)
    return s


if __name__ == '__main__':
    b = Hub('lucas', (0, 0), half=128, chunk=64, lit=True)
    what = args()[0] if args() else 'a'
    log('inicio')
    if what == 'a':
        hall(site(b, 'salao', -26, 3), face='lancets')
        stave_tower(site(b, 'torre', 0, 5), [(6.4, 7.0, 1.9, 3.8), (4.8, 5.4, 1.7, 3.2), (3.4, 4.2, 1.5, 2.7), (2.1, 3.4, 1.2, 0)], spire=10.0)
        round_tower(site(b, 'redonda', 20, 7))
        warehouses(site(b, 'armazens', 40, 9), [dict(w=5.4, h=11, rise=6.5, floors=3), dict(w=6.2, h=13.5, rise=7.5, floors=4), dict(w=5.0, h=9.5, rise=6, floors=3)])
    elif what == 'b':
        windmill_sails(b), clock_parts(b), crane_load(b)
        windmill(site(b, 'moinho', -36, 3))
        clock_tower(site(b, 'relogio', -14, 5))
        crane_house(site(b, 'guindaste', 7, 7))
        boat_hall(site(b, 'barco', 33, 9))
    else:
        fan(b)
        longhouse(site(b, 'casa_longa', -28, 3))
        workshop(site(b, 'oficina', 0, 5))
        dome_tower(site(b, 'domo', 22, 7))
    for s in SITES:
        s.done()
    print(b.count, flush=True)
    bpy.context.view_layer.update()
    stage()
    b._stand_ins(True)
    if 'costas' in args():
        reveal()
    for i, lamp in enumerate(b.lamps):
        li = bpy.data.lights.new(f'l{i}', 'SPOT' if lamp['angle'] else 'POINT')
        li.energy, li.color, li.shadow_soft_size = lamp['power'], linear(lamp['color']), lamp['size']
        o = bpy.data.objects.new(li.name, li)
        o.location = P(*lamp['at'])
        if lamp['angle']:
            li.spot_size, li.spot_blend = math.radians(lamp['angle']), 0.6
            o.rotation_euler = (P(*lamp['aim']) - P(*lamp['at'])).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o)
    log('pronto para fotos')
    shot(f'notes/lucas/{what}1.jpg', (0, 17, 78), (0, 30, 0), 30, (1920, 1000), 20, exposure=0.6)
    if 'perto' in args():
        shot(f'notes/lucas/{what}2.jpg', (-22, 16.5, 22), (-30, 22, -4), 26, (1200, 760), 20, exposure=0.6)
        shot(f'notes/lucas/{what}3.jpg', (12, 16.5, 22), (20, 22, -4), 26, (1200, 760), 20, exposure=0.6)
    log('fim')
