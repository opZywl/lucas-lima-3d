import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import trilhos_arches as arches
import trilhos_bits as bits
import trilhos_gate as gate
import trilhos_portals as portals
import trilhos_track as track
import trilhos_yard as yard
from trilhos_form import *

LAMP = '#ffb95a'
VIEWS = {
    'cartao': ((191.7, 20.6, 3.9), (262, 30, 118), 24),
    'ponte': ((176, 21, 60), (226, 24, 118), 30),
    'portico': ((112, 19, 6), (150, 22, 4), 32),
    'castelo': ((212, 24, 112), (258, 29, 131), 40),
    'coruja': ((222, 31, -101), (199, 33, -90), 30),
    'cara': ((158, 29, -50), (171, 33, -71), 30),
    'travessia': ((262, 31, -86), (251, 27, -98), 28),
    'leste': ((372, 34, 40), (346, 27, 10), 26),
    'rua_leste': ((374, 27, 17), (345, 27.5, 13), 26),
    'poente': ((226, 26, 96), (256, 28, 131), 30),
    'lagoa': ((372, 24, 108), (336, 27, 128), 28),
    'cancela': ((262, 30.5, -84), (251.5, 28.5, -98), 30),
    'sobre': ((158, 29.5, 20), (150, 25, -4), 24),
    'remendo': ((363, 25.5, 9), (343, 27.8, 0), 28),
    'cochilo': ((298, 30.6, -64), (312, 28.6, -77), 22),
    'carvao': ((284, 30.2, -80), (294, 28.6, -94), 24),
    'grou': ((229, 31.0, -90), (235, 29.8, -101.6), 24),
}


def lights(b, made):
    r = random.Random(4)
    for part in made:
        for k, one in enumerate(part['feet']):
            s, lit = one['s'], k % 2 == 0
            if abs(abs(s - arches.GATE) - arches.REACH) < 0.1:
                continue
            for side in (-1, 1):
                at = LINE.at(s, side * 2.55, 0)
                yaw = LINE.yaw(s) + (0 if side > 0 else math.pi)
                b.place('candeia' if lit else 'torre', at, yaw if lit else r.uniform(0, TAU))
                if lit:
                    b.lamp(LINE.at(s, side * 2.55, 2.0), LAMP, 130, 0.25)
                    b.lamp(LINE.at(s, side * 4.4, -1.6), LAMP, 210, 0.5)
        for span, spring in part['spans']:
            mid = (span['a'] + span['b']) / 2
            crown = spring + span['rise']
            if span['rise'] < 5:
                continue
            drop = 1.0 if span['b'] - span['a'] > 14 else 1.25
            b.place('pendente', LINE.at(mid, 0, level=crown - 0.1), LINE.yaw(mid), drop)
            b.lamp(LINE.at(mid, 0, level=crown - 0.1 - 1.7 * drop), LAMP, 230 if drop == 1.0 else 320, 0.3)


def vines(b, made):
    r = random.Random(12)
    for part in made:
        wild = part['run']['name'] == 'nascente'
        for span, spring in part['spans']:
            for side in (-1, 1):
                if r.random() > (0.62 if wild else 0.22):
                    continue
                s = lerp(span['a'], span['b'], r.uniform(0.12, 0.88))
                yaw = LINE.yaw(s) + (math.pi / 2 if side > 0 else -math.pi / 2)
                b.place('cipo' if r.random() < (0.6 if wild else 0.2) else 'ramo', LINE.at(s, side * 2.6, 0.62), yaw, r.uniform(0.8, 1.15))


VISTA = (288.0, 377.0, 7.0)


LENS = ((16, 0.8, 8), (59, 6.7, 4), (261, 0, 5), (283.5, 12.4, 5), (380.5, 7.4, 6.5), (391.5, 6.3, 5), (403.5, 7.7, 8),
        (413.5, 8.9, 4), (420, 7.1, 5), (434.5, 7.1, 5), (445.5, 6.4, 6.5), (461, 7.4, 8), (489.5, 6.6, 6.5), (510, 7.9, 8),
        (521.5, 7.6, 8), (529, 7.7, 6.5), (536.5, 6.6, 4), (562.5, -7.6, 5), (571, -6.8, 4), (694.5, -0.4, 5))


def glade(b):
    b.data['clear'] = []
    for s in np.arange(*VISTA):
        for u, r in ((8.5, 6.0), (18.5, 6.5)):
            x, _, z = LINE.at(float(s), u)
            b.data['clear'].append(rounded((x, z, r)))
    for s in np.arange(0, LINE.long, 9.0):
        x, y, z = LINE.spot(float(s))
        if max(MERE + 0.6, y - 13) < b.terrain.height(x, z):
            b.data['clear'].append(rounded((x, z, 7.5)))
    for s, u, r in (yard.GLADE, (501.0, 10.0, 8.5), (yard.TENDER, 6.0, 4.0), (398.4, 0.0, 9.0), (284.4, 5.5, 2.0), (284.4, -5.5, 2.0), (429.8, 5.9, 2.0), (429.8, -5.9, 2.0), (427.0, 9.1, 2.2), (458.5, 8.3, 2.2), (489.5, 11.5, 2.2), (12.0, -6.0, 1.2), *LENS):
        x, _, z = LINE.at(s, u)
        b.data['clear'].append(rounded((x, z, r)))


class Rails(Biome):
    def _light_scene(self, glow):
        for m in bpy.data.materials:
            for node in m.node_tree.nodes if m.use_nodes else ():
                if node.type == 'BSDF_PRINCIPLED':
                    node.inputs['Metallic'].default_value = 0
        super()._light_scene(glow)


def build():
    b = Rails('trilhos', center=(248, 20), half=136, chunk=4096, lit=True, mood='mistico')
    bits.protos(b)
    made = arches.build(b, yard.mend)
    lights(b, made)
    vines(b, made)
    track.build(b)
    gate.build(b)
    portals.build(b)
    yard.build(b)
    glade(b)
    count = {n: len(v) for n, v in b.data['instances'].items()}
    log(f"{len(b.lamps)} luzes, {len(b.data['colliders'])} colisores, {count}")
    return b


if __name__ == '__main__':
    asked = args()
    b = build()
    if asked and asked[0] == 'previa':
        folder = os.path.join(ROOT, 'notes', 'trilhos', 'ver')
        os.makedirs(folder, exist_ok=True)
        for name in asked[1:] or VIEWS:
            eye, target, lens = VIEWS[name]
            b.preview(os.path.join(folder, f'previa_{name}.jpg'), eye, target, lens, (960, 540), 12, exposure=0.6)
            log(name)
    else:
        b.finish(samples=48, map_size=1024)
