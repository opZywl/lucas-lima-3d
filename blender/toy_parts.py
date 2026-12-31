from collections import namedtuple

import toy_body as B
import toy_cargo as C
import toy_gear as G
import toy_inside as I
import toy_wheel as W
from toy_shape import *

Part = namedtuple('Part', 'name f lo hi h ink bone keep')
PARTS = []

INKS = {
    'main': '#fff4e4', 'trim': '#8a36ff', 'dark': '#352c54', 'rubber': '#3b3359', 'tread': '#463d68', 'steel': '#c9c0ea',
    'hook': '#ff5a2a', 'soft': '#8f7cc8', 'seat': '#5b4a92', 'panel': '#4a3d7a', 'hoodie': '#352b52', 'skin': '#e9a878',
    'white': '#fff8f0', 'lens': '#fff0cf', 'red': '#ff3a34', 'amber': '#ffab24', 'glass': '#40346e', 'shine': '#b9a8ff', 'soot': '#241c38',
    'leaf': '#2fb07a', 'wood': '#c07a48', 'cut': '#f6cf94', 'gold': '#ffc83c', 'gift': '#ff4a4a', 'mint': '#48d6a0', 'sun': '#ffd046', 'sea': '#2fc4e8', 'tent': '#ff8a35', 'nose': '#ff3636', 'bulb': '#ffd884', 'dial': '#ffe9b8', 'emblem': '#fff8f0',
}


def part(name, f, lo, hi, h, ink, bone='body', keep=None):
    PARTS.append(Part(name, f, lo, hi, h, ink, bone, keep))


def pair(name, f, lo, hi, h, ink, bone='body', keep=None):
    part(name + '_r', f, lo, hi, h, ink, bone.replace('?', 'r'), keep)
    flip = None if f is None else (lambda p: f((-p[0], p[1], p[2])))
    hold = None if keep is None else (lambda p: keep((-p[0], p[1], p[2])))
    part(name + '_l', flip, (-hi[0], lo[1], lo[2]), (-lo[0], hi[1], hi[2]), h, ink, bone.replace('?', 'l'), hold)


def right(f):
    return lambda p: np.maximum(f(p), F(0.02) - p[0])


part('shell', B.shell, (-0.95, 0.4, -1.8), (0.95, 2.0, 1.75), 0.0145, 'main')
pair('door', B.door, (0.55, 0.5, -0.72), (0.95, 2.0, 0.55), 0.013, 'main', 'door_?')
part('hood', B.hood, (-0.68, 1.1, -1.75), (0.68, 1.5, -0.75), 0.013, 'main', 'hood')
part('roof', roof, (-0.95, 1.83, -0.95), (0.95, 2.18, 1.45), 0.017, 'main', 'roof')
part('stripe', B.stripe_body, (-0.95, 1.14, -1.5), (0.95, 1.33, 1.75), 0.0125, 'trim')
pair('stripe_door', B.stripe_door, (0.7, 1.14, -0.72), (0.95, 1.33, 0.55), 0.0125, 'trim', 'door_?')
pair('seam_door', None, (0.7, 0.55, -0.72), (0.95, 1.98, 0.56), 0.01, 'dark')
part('seam_hood', None, (-0.7, 1.05, -1.66), (0.7, 1.35, -0.8), 0.01, 'dark')
part('flares', B.flare, (-1.1, 0.5, -2.1), (1.1, 1.35, 2.1), 0.0165, 'dark')
part('plate', B.plate, (-0.95, 0.35, -1.45), (0.95, 0.75, 1.55), 0.018, 'dark')
part('engine', B.engine, (-0.3, 0.82, -1.5), (0.3, 1.25, -0.9), 0.0135, 'steel')
for name in ('windscreen', 'backlight'):
    lo, hi = ((-0.75, 1.35, -1.0), (0.75, 1.95, -0.5)) if name == 'windscreen' else ((-0.7, 1.4, 1.1), (0.7, 1.95, 1.7))
    part(f'seal_{name}', B.gasket(name), lo, hi, 0.0125, 'dark')
    part(f'glass_{name}', B.glass(name), lo, hi, 0.02, 'glass', 'body', B.glass_keep(name))
pair('seal_door', B.gasket('door_window'), (0.6, 1.35, -0.66), (0.95, 1.95, 0.5), 0.0125, 'dark', 'door_?')
pair('glass_door', B.glass('door_window'), (0.6, 1.35, -0.66), (0.95, 1.95, 0.5), 0.02, 'glass', 'door_?', B.glass_keep('door_window'))
pair('seal_porthole', B.gasket('porthole'), (0.6, 1.35, 0.6), (0.95, 1.95, 1.2), 0.0125, 'dark')
pair('glass_porthole', B.glass('porthole'), (0.6, 1.35, 0.6), (0.95, 1.95, 1.2), 0.02, 'glass', 'body', B.glass_keep('porthole'))

part('mask', B.mask, (-0.75, 0.78, -1.85), (0.75, 1.26, -1.5), 0.0125, 'dark')
part('badge', B.badge, (-0.25, 0.85, -1.85), (0.25, 1.2, -1.6), 0.0075, 'white')
part('lamp_rings', G.lamp_ring, (-0.72, 0.8, -1.82), (0.72, 1.24, -1.6), 0.0115, 'main')
part('lens_head', G.lamp_lens, (-0.68, 0.85, -1.85), (0.68, 1.2, -1.62), 0.0125, 'lens')
part('bumper', G.front_bumper, (-0.72, 0.5, -2.05), (0.72, 1.02, -1.55), 0.014, 'dark', 'bumper')
part('bumper_rear', G.rear_bumper, (-0.72, 0.48, 1.45), (0.72, 0.8, 1.9), 0.014, 'dark')
part('hooks', G.hooks, (-0.55, 0.46, -2.06), (0.55, 0.72, 1.95), 0.0105, 'hook')
part('skid', G.skid, (-0.48, 0.4, -1.88), (0.48, 0.75, -1.35), 0.013, 'steel')
part('tail_pods', G.tail_pod, (-0.85, 0.72, 1.55), (0.85, 1.26, 1.78), 0.0115, 'dark')
part('lens_tail', G.tail_red, (-0.82, 0.96, 1.66), (0.82, 1.22, 1.8), 0.0095, 'red')
part('lens_blink_rear', G.tail_amber, (-0.8, 0.85, 1.66), (0.8, 1.04, 1.8), 0.0085, 'amber')
part('lens_reverse', G.tail_white, (-0.78, 0.77, 1.66), (0.78, 0.92, 1.8), 0.0075, 'lens')
part('lens_blink_front', G.turn_front, (-0.92, 1.08, -1.7), (0.92, 1.25, -1.42), 0.0095, 'amber')
part('lens_stop', G.stop_lamp, (-0.22, 1.89, 1.31), (0.22, 2.02, 1.44), 0.009, 'red', 'roof')
part('bar', G.bar, (-0.72, 1.95, -0.85), (0.72, 2.3, -0.45), 0.012, 'dark', 'roof')
part('lens_bar', G.bar_lens, (-0.56, 2.04, -0.78), (0.56, 2.28, -0.62), 0.0095, 'lens', 'roof')
part('rack', G.rack, (-0.8, 1.95, -0.32), (0.8, 2.3, 1.42), 0.0125, 'dark', 'roof')
part('snorkel', G.snorkel, (0.7, 1.02, -1.16), (1.04, 2.3, -0.62), 0.0125, 'dark')
part('snorkel_mouth', G.snorkel_mouth, (0.84, 2.1, -0.91), (1.0, 2.25, -0.85), 0.007, 'steel')
pair('mirror', G.mirror, (0.76, 1.36, -0.62), (1.16, 1.7, -0.4), 0.0105, 'dark', 'mirror_?')
pair('mirror_face', G.mirror_face, (0.93, 1.4, -0.48), (1.12, 1.68, -0.42), 0.0075, 'shine', 'mirror_?')
pair('handle', G.handle, (0.82, 1.08, 0.18), (0.92, 1.17, 0.4), 0.0075, 'dark', 'door_?')
part('steps', G.step, (-1.02, 0.36, -0.6), (1.02, 0.62, 0.6), 0.0125, 'dark')
part('tailpipe', G.tailpipe, (0.3, 0.28, 1.34), (0.72, 0.58, 2.08), 0.009, 'steel', 'tailpipe')
part('carrier', G.carrier, (-0.25, 0.8, 1.6), (0.25, 1.22, 1.76), 0.014, 'dark', 'spare')
part('cover', G.cover, (-0.4, 0.6, 1.87), (0.4, 1.4, 2.06), 0.0125, 'trim', 'spare')
part('cover_mark', G.cover_mark, (-0.24, 0.78, 1.95), (0.24, 1.24, 2.08), 0.0075, 'emblem', 'spare')
part('whip_base', G.whip_base, (-0.8, 1.3, 1.38), (-0.64, 1.59, 1.54), 0.0065, 'steel')
part('whip', G.whip, (-0.76, 1.49, 1.42), (-0.68, 2.95, 1.5), 0.0075, 'dark', 'whip')
part('whip_tip', G.whip_tip, (-0.78, 2.87, 1.4), (-0.66, 2.99, 1.52), 0.009, 'hook', 'whip')
part('flag', G.flag, (-0.75, 2.56, 1.44), (-0.69, 2.94, 2.02), 0.0085, 'hook', 'flag')
pair('flap_front', G.flap_front, (0.66, 0.31, -0.71), (1.06, 0.75, -0.62), 0.0095, 'rubber', 'flap_f?')
pair('flap_rear', G.flap_rear, (0.66, 0.55, 1.86), (1.06, 0.93, 1.94), 0.0095, 'rubber', 'flap_r?')
pair('flap_panel_front', None, (0.66, 0.31, -0.71), (1.06, 0.75, -0.6), 0.0095, 'trim', 'flap_f?')
pair('flap_panel_rear', None, (0.66, 0.55, 1.86), (1.06, 0.93, 1.96), 0.0095, 'trim', 'flap_r?')
part('wiper_l', G.wiper(0), (-0.62, 1.36, -0.95), (-0.18, 1.78, -0.76), 0.0065, 'dark', 'wiper_l')
part('wiper_r', G.wiper(1), (-0.06, 1.36, -0.95), (0.38, 1.78, -0.76), 0.0065, 'dark', 'wiper_r')

RIM = (-0.26, -0.6, -0.6), (0.26, 0.6, 0.6)
SPARE_SIZE = (0.72, 0.82, 0.82)
part('tyre', W.tyre, *RIM, 0.013, 'rubber', 'wheel')
part('tread', W.tread, *RIM, 0.0125, 'tread', 'wheel')
part('rim', W.rim, (-0.2, -0.32, -0.32), (0.22, 0.32, 0.32), 0.0095, 'main', 'wheel')
part('rim_well', W.well, (-0.05, -0.3, -0.3), (0.1, 0.3, 0.3), 0.014, 'dark', 'wheel')
part('rim_back', W.back_plate, (-0.18, -0.26, -0.26), (0.0, 0.26, 0.26), 0.015, 'dark', 'wheel')
part('cap', W.cap, (0.06, -0.12, -0.12), (0.2, 0.12, 0.12), 0.009, 'trim', 'wheel')
part('bolts', W.bolts, (0.06, -0.16, -0.16), (0.18, 0.16, 0.16), 0.0075, 'steel', 'wheel')
part('coil', W.coil, (-0.17, -0.3, -0.17), (0.17, 0.3, 0.17), 0.0125, 'hook', 'coil')
part('damper', W.damper, (-0.18, -0.34, -0.18), (0.18, 0.34, 0.18), 0.013, 'dark', 'coil')
part('axle', W.axle, (-0.66, -0.2, -0.2), (0.66, 0.2, 0.2), 0.016, 'dark', 'axle')

part('dash', I.dash, (-0.75, 1.02, -0.78), (0.75, 1.62, -0.38), 0.0135, 'panel')
part('lens_dial', I.dials, (-0.46, 1.36, -0.53), (0.06, 1.58, -0.4), 0.0085, 'dial')
part('knobs', I.knobs, (-0.46, 1.29, -0.53), (0.49, 1.58, -0.39), 0.0062, 'hook')
part('steering', I.steering, (-0.21, -0.21, -0.06), (0.21, 0.21, 0.05), 0.0085, 'dark', 'steering')
part('column', I.column, (-0.42, 1.18, -0.62), (-0.3, 1.42, -0.27), 0.011, 'dark')
part('seats', I.seats, (-0.64, 0.64, -0.2), (0.64, 1.58, 0.62), 0.0175, 'seat')
part('seat_trim', I.seat_trim, (-0.5, 0.88, 0.2), (0.5, 1.5, 0.6), 0.0145, 'soft')
part('bench', I.bench, (-0.05, 0.66, 0.8), (0.5, 1.12, 1.3), 0.0165, 'wood')
part('bench_lid', I.bench_lid, (-0.06, 1.02, 0.8), (0.52, 1.18, 1.3), 0.0145, 'cut')
part('rear_mirror', I.rear_mirror, (-0.14, 1.74, -0.66), (0.14, 1.9, -0.52), 0.0085, 'dark')
part('charm', I.charm, (-0.02, 1.73, -0.53), (0.02, 1.85, -0.47), 0.004, 'dark', 'charm')
part('charm_mark', I.charm_mark, (-0.07, 1.62, -0.52), (0.07, 1.76, -0.48), 0.0042, 'white', 'charm')
part('torso', I.torso, (-0.6, 0.86, -0.3), (-0.12, 1.48, 0.36), 0.0135, 'hoodie', 'torso')
part('strings', I.strings, (-0.43, 1.18, -0.03), (-0.29, 1.38, 0.06), 0.0052, 'white', 'torso')
part('hood_cloth', I.hood_cloth, (-0.6, 1.35, -0.14), (-0.12, 1.88, 0.34), 0.0115, 'hoodie', 'head')
part('face', I.face, (-0.53, 1.46, -0.1), (-0.19, 1.82, 0.28), 0.0125, 'skin', 'head')
part('phones', I.phones, (-0.64, 1.5, -0.08), (-0.08, 1.9, 0.22), 0.0115, 'hook', 'head')
part('phones_cap', None, (-0.64, 1.5, -0.08), (-0.08, 1.9, 0.22), 0.01, 'white', 'head')
part('eyes', I.eyes, (-0.45, 1.6, -0.08), (-0.27, 1.7, -0.01), 0.0052, 'soot', 'eyes')
part('glints', None, (-0.45, 1.6, -0.09), (-0.27, 1.7, -0.01), 0.005, 'white', 'eyes')
part('brows', None, (-0.47, 1.66, -0.09), (-0.25, 1.76, 0.02), 0.005, 'soot', 'head')
part('smile', None, (-0.43, 1.53, -0.09), (-0.29, 1.62, 0.02), 0.005, 'soot', 'head')
part('sleeve', I.sleeve, (-0.08, -0.35, -0.08), (0.08, 0.08, 0.08), 0.0125, 'hoodie', 'sleeve')
part('forearm', I.forearm, (-0.08, -0.3, -0.08), (0.08, 0.07, 0.08), 0.0115, 'hoodie', 'forearm')
part('hand', I.hand, (-0.07, -0.09, -0.08), (0.08, 0.06, 0.07), 0.0095, 'skin', 'hand')

part('cargo_lucas_box', C.speakers, (-0.7, 2.08, 0.6), (0.7, 2.72, 1.12), 0.014, 'dark', 'load_0')
part('cargo_lucas_cone', C.cones, (-0.56, 2.12, 0.62), (0.56, 2.66, 1.1), 0.0105, 'trim', 'beat')
part('cargo_lucas_dust', C.dust_caps, (-0.45, 2.24, 0.62), (0.45, 2.44, 1.1), 0.0105, 'emblem', 'beat')
part('cargo_lucas_pole', C.pole, (-0.06, 2.06, 0.24), (0.06, 3.13, 0.4), 0.0095, 'steel', 'load_1')
part('cargo_lucas_pennant', C.pennant, (-0.03, 2.58, 0.3), (0.03, 3.06, 1.1), 0.0105, 'trim', 'banner')
part('cargo_lucas_mark', C.pennant_mark, (-0.035, 2.68, 0.36), (0.035, 2.97, 0.68), 0.0065, 'emblem', 'banner')

pair('cargo_natal_antler', C.antler, (0.52, 1.95, -0.44), (1.22, 2.74, 0.0), 0.0135, 'wood', 'horn_?')
part('cargo_natal_nose', C.nose, (-0.18, 0.8, -2.04), (0.18, 1.17, -1.68), 0.016, 'nose', 'load_0')
part('cargo_natal_tree', C.tree, (-0.72, 2.2, 0.2), (0.12, 3.26, 1.04), 0.0155, 'leaf', 'load_1')
part('cargo_natal_pot', C.tree_pot, (-0.48, 2.1, 0.44), (-0.12, 2.36, 0.8), 0.013, 'gift', 'load_1')
part('cargo_natal_balls', C.tree_balls, (-0.72, 2.25, 0.2), (0.12, 3.1, 1.04), 0.0095, 'bulb', 'load_1')
part('cargo_natal_star', C.star, (-0.46, 3.06, 0.56), (-0.14, 3.38, 0.68), 0.0085, 'gold', 'load_1')
part('cargo_natal_big', C.gift_big, (-0.02, 2.1, 0.38), (0.7, 2.6, 1.06), 0.0155, 'gift', 'load_2')
part('cargo_natal_bow', C.bow_big, (-0.02, 2.1, 0.38), (0.7, 2.76, 1.06), 0.0115, 'white', 'load_2')
part('cargo_natal_small', C.gift_small, (0.02, 2.55, 0.46), (0.58, 2.9, 1.02), 0.0135, 'mint', 'load_3')
part('cargo_natal_tie', C.bow_small, (0.02, 2.55, 0.46), (0.58, 3.02, 1.02), 0.0095, 'gold', 'load_3')

part('cargo_praia_board_a', C.board_a, (-0.85, 2.0, -0.62), (0.2, 3.2, 1.5), 0.0125, 'sun', 'load_0')
part('cargo_praia_line_a', C.board_line(C.BOARD_A), (-0.85, 2.0, -0.62), (0.2, 3.2, 1.5), 0.0105, 'trim', 'load_0')
part('cargo_praia_board_b', C.board_b, (-0.4, 2.0, -0.62), (0.62, 3.0, 1.55), 0.0125, 'sea', 'load_1')
part('cargo_praia_line_b', C.board_line(C.BOARD_B), (-0.4, 2.0, -0.62), (0.62, 3.0, 1.55), 0.0105, 'white', 'load_1')
part('cargo_praia_ring', C.ring_float, (0.15, 2.08, 0.75), (0.85, 2.82, 1.3), 0.0145, 'white', 'load_2')
part('cargo_praia_bands', C.ring_bands, (0.15, 2.08, 0.75), (0.85, 2.82, 1.3), 0.0125, 'hook', 'load_2')
part('cargo_praia_cooler', C.cooler, (0.05, 2.1, -0.04), (0.67, 2.46, 0.44), 0.0145, 'sea', 'load_3')
part('cargo_praia_lid', C.cooler_lid, (0.04, 2.38, -0.05), (0.68, 2.65, 0.45), 0.0125, 'white', 'load_3')

part('cargo_serra_roll', C.bedroll, (-0.65, 2.08, -0.13), (0.65, 2.58, 0.37), 0.016, 'tent', 'load_0')
part('cargo_serra_curl', C.bedroll_ends, (-0.65, 2.1, -0.1), (0.65, 2.55, 0.34), 0.0085, 'cut', 'load_0')
part('cargo_serra_straps', C.straps, (-0.4, 2.06, -0.14), (0.4, 2.58, 0.38), 0.0115, 'dark', 'load_0')
part('cargo_serra_logs', C.logs, (-0.65, 2.1, 0.38), (-0.1, 2.62, 1.34), 0.015, 'wood', 'load_1')
part('cargo_serra_cuts', C.log_ends, (-0.63, 2.12, 0.38), (-0.12, 2.6, 1.34), 0.0115, 'cut', 'load_1')
part('cargo_serra_lantern', C.lantern, (0.18, 2.1, 0.72), (0.58, 2.75, 1.12), 0.011, 'dark', 'load_2')
part('cargo_serra_flame', C.flame, (0.26, 2.2, 0.8), (0.5, 2.5, 1.04), 0.013, 'bulb', 'load_2')

part('cargo_mistico_broom', C.broom, (0.6, 2.16, -0.8), (0.8, 2.34, 1.22), 0.0105, 'wood', 'load_0')
part('cargo_mistico_band', C.broom_band, (0.6, 2.18, 1.1), (0.8, 2.36, 1.28), 0.0085, 'trim', 'load_0')
part('cargo_mistico_brush', C.broom_brush, (0.5, 2.08, 1.1), (0.9, 2.46, 1.88), 0.0115, 'sun', 'load_0')
part('cargo_mistico_trunk', C.trunk, (-0.68, 2.1, 0.44), (0.06, 2.56, 1.0), 0.0145, 'wood', 'load_1')
part('cargo_mistico_bands', C.trunk_bands, (-0.68, 2.1, 0.4), (0.06, 2.57, 1.04), 0.0115, 'gold', 'load_1')
part('cargo_mistico_hat', C.hat, (-0.76, 2.42, 0.28), (0.18, 3.32, 1.16), 0.0145, 'trim', 'load_1')
part('cargo_mistico_ribbon', C.hat_band, (-0.6, 2.54, 0.42), (-0.02, 2.72, 1.02), 0.0095, 'gold', 'load_1')
part('cargo_mistico_star', C.hat_stars, (-0.56, 2.62, 0.7), (0.26, 3.16, 1.0), 0.0085, 'bulb', 'load_1')
part('cargo_mistico_cage', C.cage, (0.08, 2.1, 0.58), (0.66, 2.88, 1.14), 0.0085, 'gold', 'load_2')
part('cargo_mistico_owl', C.owl, (0.18, 2.14, 0.7), (0.56, 2.68, 1.04), 0.0125, 'white', 'load_2')
part('cargo_mistico_wings', C.owl_wings, (0.17, 2.19, 0.72), (0.57, 2.46, 0.98), 0.0105, 'soft', 'load_2')
part('cargo_mistico_eyes', C.owl_eyes, (0.22, 2.42, 0.94), (0.52, 2.59, 1.02), 0.0065, 'amber', 'load_2')
part('cargo_mistico_pupils', C.owl_pupils, (0.26, 2.45, 0.96), (0.48, 2.56, 1.03), 0.0055, 'soot', 'load_2')
part('cargo_mistico_beak', C.owl_beak, (0.32, 2.4, 0.95), (0.42, 2.52, 1.04), 0.0065, 'hook', 'load_2')
part('cargo_mistico_tome_a', C.tome_a, (-0.04, 2.11, -0.12), (0.52, 2.26, 0.36), 0.0105, 'gift', 'load_3')
part('cargo_mistico_tome_b', C.tome_b, (-0.02, 2.22, -0.1), (0.5, 2.35, 0.34), 0.0105, 'mint', 'load_3')
part('cargo_mistico_tome_c', C.tome_c, (0.02, 2.31, -0.08), (0.46, 2.42, 0.34), 0.0105, 'trim', 'load_3')
part('cargo_mistico_pages', C.pages, (-0.04, 2.11, -0.12), (0.52, 2.42, 0.36), 0.0105, 'white', 'load_3')

PLACES = {
    'radius': R, 'axle': AXLE, 'seat': SEAT, 'arch': ARCH,
    'spare': list(G.SPARE), 'spareSize': list(SPARE_SIZE), 'whip': list(G.WHIP),
    'steering': list(I.WHEEL), 'steeringLean': I.LEAN, 'arm': I.ARM, 'sit': list(I.SIT), 'neck': list(I.NECK), 'charm': list(I.HANG),
    'lamp': list(G.LAMP), 'tail': list(G.TAIL), 'bar': [list(b) for b in G.BAR], 'rack': C.TOP,
    'pennant': [0.0, 2.82, 0.32], 'tree': list(C.TREE), 'ring': list(C.RING), 'lantern': list(C.LANTERN),
}
