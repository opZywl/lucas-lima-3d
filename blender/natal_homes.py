from natal_life import *
import natal_plan as plan

RED, YELLOW, BLUE, LEAF, WHITE = 'planks_red', 'planks_yellow', 'planks_blue', 'planks_green', 'planks_white'

SPECS = {
    'h1': dict(front='gable', base=0.7, floors=(('log', 3.1, None),), rise=5.4, door_x=0.0, porch_=dict(w=3.2, deep=2.0, high=3.0), windows={0: (-2.75, 2.75)}, bites=((1, -6.0, 1.3, 1.5),), shut=RED, over=1.25),
    'h2': dict(front='gable', base=0.5, floors=(('stone', 2.9, None), ('plaster', 2.7, None)), rise=5.6, shut=LEAF, dormers=((-4.4, 3.2, 1),), box_=LEAF),
    'h3': dict(front='gable', base=0.5, floors=(('plank', 2.9, None),), rise=5.0, door_x=-1.0, windows={0: (1.5,)}, shut=YELLOW, chim=(0.2, 0.55), curve=1.55),
    'h4': dict(front='gable', base=0.6, floors=(('plank', 2.9, RED), ('plank', 2.6, RED)), rise=5.6, door_x=1.6, shut=WHITE, balcony_=dict(x=0, y=3.7, w=6.6, deep=1.35), windows={0: (-1.8,)}),
    'h5': dict(front='eave', base=0.6, floors=(('plank', 3.0, YELLOW),), rise=5.0, door_x=0.0, shut=BLUE, porch_=dict(w=2.9, deep=1.8, high=2.95), dormers=((-3.0, 3.1, -1), (3.0, 3.1, -1)), box_=BLUE, windows={0: (-3.1, 3.1)}),
    'h6': dict(front='gable', base=0.9, floors=(('stone', 2.8, None), ('log', 2.6, None)), rise=5.4, door_x=1.2, shut=BLUE, turrets=(dict(x=-3.75, z=-0.5, r=1.7, y0=0.0, y1=7.0, windows=((0.0, 0.25), (0.0, 0.72), (-0.95, 0.6))),), windows={0: (), 1: (-0.6, 2.1)}),
    'h7': dict(front='gable', base=1.0, floors=(('stone', 2.8, None), ('plank', 2.7, BLUE), ('plank', 2.5, BLUE)), rise=5.8, shut=WHITE, lower=(0.95, 1.2), chim=(0.2, 0.55)),
    'h8': dict(front='gable', base=0.5, floors=(('stone', 3.0, None),), rise=4.9, door_x=1.1, windows={0: (-1.5,)}, shut=RED, bites=((-1, -3.5, 1.2, 1.4),), curve=1.55),
    'h9': dict(front='gable', base=0.6, floors=(('stone', 2.9, None), ('plaster', 2.7, None)), rise=5.8, door_x=-1.7, shut=RED, balcony_=dict(x=0.6, y=3.6, w=5.2, deep=1.3), windows={0: (1.5,)}, chim=(0.22, 0.6)),
    'h10': dict(front='gable', base=0.6, floors=(('plank', 3.0, YELLOW),), rise=5.6, shut=LEAF, porch_=dict(w=3.0, deep=1.9, high=2.95), windows={0: (-2.5, 2.5)}, dormers=((-4.4, 3.4, -1),)),
    'h11': dict(front='gable', base=0.8, floors=(('stone', 2.7, None), ('log', 2.6, None)), rise=5.4, door_x=-1.2, shut=RED, turrets=(dict(x=3.75, z=-0.5, r=1.65, y0=0.0, y1=7.4, windows=((0.0, 0.25), (0.0, 0.72), (0.95, 0.6))),), windows={0: (), 1: (0.4, -2.0)}, chim=(0.25, -0.5)),
    'h12': dict(front='eave', base=0.6, floors=(('plank', 3.0, RED),), rise=5.0, shut=WHITE, porch_=dict(w=2.9, deep=1.8, high=2.95), dormers=((-2.9, 3.0, -1), (2.9, 3.0, -1)), box_=WHITE, windows={0: (-3.0, 3.0)}),
    'h13': dict(front='gable', base=0.6, floors=(('log', 2.9, None),), rise=5.6, door_x=0.0, windows={0: (-2.1, 2.1)}, shut=LEAF, chim=(0.3, 0.5), curve=1.55, over=1.2),
    'h14': dict(front='gable', base=0.6, floors=(('stone', 2.8, None), ('plaster', 2.6, None)), rise=5.6, door_x=1.5, shut=BLUE, windows={0: (-1.6,)}, box_=BLUE, chim=(0.25, -0.6), balcony_=dict(x=0.0, y=3.5, w=4.6, deep=1.2)),
    'h15': dict(front='gable', base=0.6, floors=(('log', 3.0, None),), rise=5.0, porch_=dict(w=2.6, deep=1.7, high=2.9), windows={0: (-2.3, 2.3)}, shut=LEAF, over=1.2, bites=((-1, -5.0, 1.2, 1.4),)),
    'h16': dict(front='gable', base=1.6, floors=(('stone', 2.8, None), ('plank', 2.7, LEAF)), rise=5.8, shut=RED, dormers=((-4.2, 3.2, 1),), windows={0: (-2.5, 2.5)})
}
SOLE = {'h7': 36.45, 'h16': 38.2, 'h8': 35.98}
LIT = {'h1': 0.62, 'h4': 0.6, 'h5': 0.0, 'h9': 0.62, 'h10': 0.6, 'h14': 0.6, 'h6': 0.6}
LEAN = {'h3': (0.5, 0.2), 'h8': (-0.45, 0.0), 'h13': (0.3, 0.1), 'h15': (-0.35, 0.15), 'h2': (0.12, 0), 'h11': (-0.2, 0.0)}


def eave_lights(s, gap=0.62):
    c, r = s.c, s.roof
    if s.turned:
        with c.at(0, 0, -s.depth / 2, yaw=math.pi / 2):
            f = r['fold'](-1)
            a, b = float(r['back'](r['length'])), float(r['front'](r['length']))
            for u in np.arange(a + 0.3, b - 0.2, gap):
                gem(c, f(u, r['length'], -0.24) + (-0.05, 0, 0), 0.06)
        return
    for side in (-1, 1):
        f = r['fold'](side)
        for v in np.arange(0.5, r['length'], gap):
            gem(c, f(float(r['front'](v)) + 0.12, v, -0.42 - 0.05 * math.sin(v * 7)), 0.06)


def yard(s, w, d, rng):
    side = rng.choice((-1, 1))
    x = side * (w / 2 + 0.75)
    kept = []
    for z in (-d * 0.3, -d * 0.3 - 2.3):
        rise = s.ground(x, z)
        k = rng.uniform(0.88, 1.08)
        if abs(rise) < 0.45:
            s.place('lenha', (x, rise, z), side * math.pi / 2, k)
            kept.append(z)
    if kept:
        s.solid((0.62, 1.3, 2.1 + abs(kept[-1] - kept[0])), (x, 0, (kept[0] + kept[-1]) / 2))
    other = -side
    s.place('pa', (other * (w / 2 - 0.35), 0.25, 0.32), rng.uniform(-0.2, 0.2), 1.0)
    if rng.random() < 0.6:
        s.v.prop('sled', s.to(other * (w / 2 + 0.55), 0.05, 0.4), s.yaw + rng.uniform(-0.5, 0.5), 1.1, True)
    for q in range(rng.randint(1, 2)):
        s.loose('barril', (side * (w / 2 - 0.1 + q * 0.95), 0.0, 1.15 + 0.25 * q), rng.uniform(0, 6), rng.uniform(0.85, 1.05))


def homes(v, names=None):
    made = {}
    for q, (name, spec) in enumerate(plan.HOUSES.items()):
        if names and name not in names:
            continue
        w, d = spec['w'], spec['d']
        s = Site(v, name, spec['at'], plan.house_yaw(name), 300 + q * 13, y=SOLE.get(name, LEVEL), lean=LEAN.get(name, (0.0, 0.0)))
        s.depth = d
        house(s, w, d, **SPECS[name])
        snug(s, w, d)
        if name in LIT:
            eave_lights(s)
        yard(s, w, d, random.Random(q * 7 + 3))
        made[name] = s
    return made
