from costa_villages import *
from costa_islets import ISLETS

SOUTH = (('leafy_b', 0.55, 0.8), ('fir_a', 0.42, 0.66), ('leafy_a', 0.55, 0.8), ('fir_b', 0.4, 0.62))
EAST = (('fir_a', 0.45, 0.72), ('leafy_a', 0.55, 0.8), ('fir_b', 0.42, 0.7), ('fir_c', 0.55, 0.85))
SNOWY = (('fir_a', 0.5, 0.8), ('fir_b', 0.5, 0.8), ('fir_c', 0.6, 0.9))
GOLD = (('fir_a', 0.45, 0.72), ('fir_b', 0.45, 0.72), ('leafy_b', 0.5, 0.72), ('araucaria_a', 0.5, 0.7))
PALMS = (('palm_a', 0.75, 1.05), ('palm_b', 0.75, 1.05), ('palm_c', 0.75, 1.05))
LOW = (('bush_a', 0.9, 1.7), ('bush_b', 0.9, 1.6), ('bush_a', 1.2, 2.0))


def kind(x, z):
    if z < -200:
        return SNOWY
    if x < -420:
        return GOLD
    if z > 380:
        return SOUTH
    return EAST


class Garden:
    def __init__(self, b, s, spec, rng):
        self.b, self.s, self.rng, self.spec = b, s, rng, spec
        self.busy = list(getattr(s, 'busy', []))
        self.found = []
        away = np.array(s.at, float)
        self.toward = -away / max(np.linalg.norm(away), 1)
        self.reach = max(math.hypot(p['x'], p['z']) + p['r'] * 1.5 + math.hypot(*p.get('lean', (0, 0))) + math.hypot(*p.get('hook', (0, 0))) for p in spec['pillars'])

    def ground(self, x, z, steep=0.72):
        hit = self.s.ray((x, 300, z), (0, -1, 0))
        if not hit or hit[1][1] < steep or hit[0][1] < 2.6:
            return None
        y = hit[0][1]
        around = [self.s.top(x + dx, z + dz) for dx, dz in ((1.2, 0), (-1.2, 0), (0, 1.2), (0, -1.2))]
        return None if any(q is None or abs(q - y) > 2.2 for q in around) else y

    def free(self, x, z, tall):
        for bx, bz, r in self.busy:
            dx, dz = x - bx, z - bz
            if math.hypot(dx, dz) < r + (1.4 if tall else 0.3):
                return False
            ahead = dx * self.toward[0] + dz * self.toward[1]
            if tall and ahead > 0 and abs(dx * self.toward[1] - dz * self.toward[0]) < r and ahead < 40:
                return False
        return all(math.hypot(x - q[0], z - q[1]) > (2.6 if tall else 1.6) for q in self.found)

    def put(self, table, x, z, shrink=1.0):
        tall = table is not LOW
        if not self.free(x, z, tall):
            return False
        y = self.ground(x, z)
        if y is None:
            return False
        species, small, big = self.rng.choice(table)
        self.found.append((x, z))
        self.b.plant(species, self.s.at[0] + x, self.s.at[1] + z, self.rng.uniform(0, 6.28), self.rng.uniform(small, big) * shrink, self.rng.uniform(0.86, 1.06), y=y - 0.25)
        return True

    def clump(self, table, size):
        rng = self.rng
        for _ in range(60):
            x, z = rng.uniform(-self.reach, self.reach), rng.uniform(-self.reach, self.reach)
            if self.put(table, x, z):
                for k in range(size * 4):
                    a, r = rng.uniform(0, 6.28), rng.uniform(2.6, 6.5)
                    if len(self.found) % (size + 1) == 0:
                        break
                    self.put(table if k < size else LOW, x + math.cos(a) * r, z + math.sin(a) * r, rng.uniform(0.55, 0.9))
                return True
        return False


def flora(b, stacks, sites):
    rng = random.Random(911)
    total = 0
    for spec in stacks + ISLETS:
        name = spec['name']
        if name == 'baleia':
            continue
        s = sites.get(name) or Site(b, spec, 1)
        g = Garden(b, s, spec, rng)
        table = PALMS if name in ('ilha_palmas', 'ilha_farol') else kind(*spec['at'])
        want = spec.get('plants', 7 if name in sites else 6 if spec['voxel'] < 0.55 else 9) if 'voxel' in spec else spec.get('plants', 7 if name in sites else 10)
        tries = 0
        while len(g.found) < want and tries < 12:
            tries += 1
            g.clump(table, 2 if name in sites else 3)
        for _ in range(140):
            if len(g.found) >= want + 4:
                break
            g.put(LOW, rng.uniform(-g.reach, g.reach), rng.uniform(-g.reach, g.reach))
        total += len(g.found)
    log(f'{total} plantas nas pedras')


def perches(b, stacks, sites, count=24):
    rng = random.Random(77)
    made = 0
    order = ['vila_a', 'portal', 'vila_b', 'bigorna', 'foz', 'pescador', 'quilha', 'agulhas', 'mirante_mesa', 'torre', 'ponte', 'vela', 'orgao', 'salao', 'moinho', 'arco_oeste', 'noroeste', 'nordeste', 'norte_a', 'gigante_oeste']
    names = {s['name']: s for s in stacks}
    for turn in range(2):
        for name in order:
            if made >= count or name not in names:
                break
            spec = names[name]
            s = sites.get(name) or Site(b, spec, 1)
            to = math.atan2(-spec['at'][0], -spec['at'][1]) + (turn * 1.9 - 0.4) + rng.uniform(-0.3, 0.3)
            best = None
            for r in np.linspace(26, 2, 25):
                cx, cz = s.axis(0, spec['pillars'][0]['h'] * 0.98)
                x, z = cx + math.sin(to) * r, cz + math.cos(to) * r
                hit = s.ray((x, 300, z), (0, -1, 0))
                if hit and hit[1][1] > 0.8 and hit[0][1] > spec['pillars'][0]['h'] * 0.6:
                    best = (x, hit[0][1], z)
                    break
            if best:
                b.point('perch', (s.at[0] + best[0], best[1], s.at[1] + best[2]), facing(math.sin(to), math.cos(to)))
                made += 1
    log(f'{made} poleiros')
