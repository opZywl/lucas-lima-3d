from lucas_toon import *

FLOOR = 14.0
GLARE, SPOT = 2.2, 1.4
SITES = []


def heading(angle):
    a = math.radians(angle)
    return math.atan2(-math.cos(a), -math.sin(a))


def on(x, z, lift=0.0):
    return (x, FLOOR + lift, z)


class Site:
    def __init__(self, hub, name, angle=0.0, radius=0.0, seed=1, twist=0.0, y=FLOOR, lean=(0.0, 0.0), at=None, yaw=None, flare=0.0, spin=0.0, wave=0.0, pivot=0.0, shadow=True):
        a = math.radians(angle)
        x, z = at or (math.cos(a) * radius, math.sin(a) * radius)
        self.hub, self.name, self.x, self.y, self.z = hub, name, x, y, z
        self.yaw = (heading(angle) if yaw is None else yaw) + twist
        self.m = frame(x, y, z, self.yaw)
        self.c, self.flat = Clay(seed), Clay(seed + 700)
        self.rng = random.Random(seed + 31)
        self.lean, self.flare, self.spin, self.wave, self.pivot, self.seed, self.shadow = lean, flare, spin, wave, pivot, seed, shadow
        SITES.append(self)

    def bend(self, p):
        p = np.array(p, float)
        t = np.maximum(p[..., 1], 0) / 10
        k = 1 + self.flare * np.minimum(t, 1.5) ** 1.2
        x, z = p[..., 0] * k, (p[..., 2] - self.pivot) * k
        a = self.spin * t
        cs, sn = np.cos(a), np.sin(a)
        p[..., 0] = x * cs + z * sn + self.lean[0] * t * t + self.wave * np.sin(p[..., 1] * 0.5 + self.seed) * np.minimum(t, 1)
        p[..., 2] = z * cs - x * sn + self.pivot + self.lean[1] * t * t
        return p

    def to(self, x, y, z):
        p = self.bend((x, y, z)) @ self.m[:3, :3].T + self.m[:3, 3]
        return tuple(float(v) for v in p)

    def lamp(self, at, power=200.0, aim=None, angle=None, color=WARM, size=0.3, **kw):
        self.hub.lamp(self.to(*at), color, power * (SPOT if angle else GLARE), size, angle=angle, aim=self.to(*aim) if aim else None, **kw)

    def pool(self, x, z, power=900.0, high=4.2, spread=128.0, color=WARM):
        self.lamp((x, high, z), power, (x, 0, z), spread, color)

    def solid(self, size, at=(0, 0, 0), yaw=0.0, surface='stone', pitch=0.0):
        x, y, z = self.to(at[0], at[1] + size[1] / 2, at[2])
        self.hub.collider('box', (x, y, z), half=(size[0] / 2, size[1] / 2, size[2] / 2), yaw=self.yaw + yaw, pitch=pitch, surface=surface)

    def drum(self, radius, height, at=(0, 0, 0), surface='stone'):
        x, y, z = self.to(at[0], at[1] + height / 2, at[2])
        self.hub.collider('cylinder', (x, y, z), radius=radius, height=height, surface=surface)

    def hull(self, points, surface='stone', **extra):
        flat = [round(v, 3) for p in points for v in self.to(*p)]
        self.hub.data['colliders'].append({'shape': 'hull', 'points': flat, 'surface': surface, **extra})

    def point(self, name, at, yaw=0.0, **data):
        self.hub.point(name, self.to(*at), self.yaw + yaw, **data)

    def mover(self, name, protos, kind, at, yaw=0.0, **data):
        self.hub.mover(name, protos, kind, at=rounded(self.to(*at)), yaw=round(self.yaw + yaw, 4), **data)

    def place(self, name, at, yaw=0.0, scale=1.0, tint=1.0):
        self.hub.place(name, self.to(*at), self.yaw + yaw, scale, tint)

    def loose(self, name, at, yaw=0.0, scale=1.0, tint=1.0, group=None):
        self.hub.loose(name, self.to(*at), self.yaw + yaw, scale, tint, group)

    def text(self, body, at, yaw=0.0, **kw):
        self.hub.text(body, self.to(*at), self.yaw + yaw + math.pi, **kw)

    def screen(self, name, at, width, height, yaw=0.0, **kw):
        self.hub.screen(name, self.to(*at), self.yaw + yaw + math.pi, width, height, **kw)

    def done(self):
        for clay, floor in ((self.c, False), (self.flat, True)):
            if not clay.total:
                continue
            clay.warp(self.bend)
            out = Clay(1)
            out.merge(clay, self.m)
            if floor:
                self.hub.clay(out, f'{self.name}:chao', shadow=False, floor=True)
            else:
                self.hub.clay(out, self.name, shadow=self.shadow)
        return self
