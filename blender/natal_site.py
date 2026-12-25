from natal_parts import *

LEVEL = 36.0
HEART = (0.0, -330.0)
SITES = []


def polar(angle, radius):
    a = math.radians(angle)
    return HEART[0] + math.sin(a) * radius, HEART[1] + math.cos(a) * radius


def facing(x, z, tx=HEART[0], tz=HEART[1]):
    return math.atan2(tx - x, tz - z)


class Site:
    def __init__(self, village, name, at, yaw=0.0, seed=1, y=None, lean=(0.0, 0.0)):
        x, z = at
        self.v, self.name, self.x, self.z = village, name, x, z
        self.y = village.terrain.height(x, z) if y is None else y
        self.yaw = yaw
        self.m = frame(x, self.y, z, yaw)
        self.c, self.d = Clay(seed), Clay(seed + 700)
        self.rng = random.Random(seed + 31)
        self.lean = lean
        self.seed = seed
        SITES.append(self)

    def bend(self, p):
        p = np.array(p, float)
        k = (np.clip(p[..., 1], 0, None) / 12.0) ** 2
        p[..., 0] += self.lean[0] * k
        p[..., 2] += self.lean[1] * k
        return p

    def to(self, x, y, z):
        p = self.bend((x, y, z)) @ self.m[:3, :3].T + self.m[:3, 3]
        return tuple(float(v) for v in p)

    def ground(self, x, z):
        wx, _, wz = self.to(x, 0, z)
        return self.v.terrain.height(wx, wz) - self.y

    def lamp(self, at, power=60.0, color=WARM, size=0.16, aim=None, angle=None, **kw):
        self.v.lamp(self.to(*at), color, power, size, angle=angle, aim=self.to(*aim) if aim else None, **kw)

    def solid(self, size, at=(0, 0, 0), yaw=0.0, surface='wood', pitch=0.0):
        x, y, z = self.to(at[0], at[1] + size[1] / 2, at[2])
        self.v.collider('box', (x, y, z), half=(size[0] / 2, size[1] / 2, size[2] / 2), yaw=self.yaw + yaw, pitch=pitch, surface=surface)

    def drum(self, radius, height, at=(0, 0, 0), surface='stone'):
        x, y, z = self.to(at[0], at[1] + height / 2, at[2])
        self.v.collider('cylinder', (x, y, z), radius=radius, height=height, surface=surface)

    def point(self, name, at, yaw=0.0, **data):
        self.v.point(name, self.to(*at), self.yaw + yaw + math.pi, **data)

    def place(self, name, at, yaw=0.0, scale=1.0, tint=1.0):
        self.v.place(name, self.to(*at), self.yaw + yaw, scale, tint)

    def loose(self, name, at, yaw=0.0, scale=1.0, **kw):
        self.v.loose(name, self.to(*at), self.yaw + yaw, scale, **kw)

    def spot(self, at, yaw, pose, seat=None):
        self.v.spot(self.to(*at), self.yaw + yaw + math.pi, pose, seat)

    def mover(self, name, protos, kind, at, yaw=0.0, **data):
        self.v.mover(name, protos, kind, at=rounded(self.to(*at)), yaw=round(self.yaw + yaw, 4), **data)

    def text(self, body, at, yaw=0.0, **kw):
        self.v.text(body, self.to(*at), self.yaw + yaw + math.pi, **kw)

    def screen(self, name, at, width, height, yaw=0.0, **kw):
        self.v.screen(name, self.to(*at), self.yaw + yaw + math.pi, width, height, **kw)

    def done(self):
        for clay, detail in ((self.c, False), (self.d, True)):
            if not clay.total:
                continue
            clay.warp(self.bend)
            out = Clay(1)
            out.merge(clay, self.m)
            self.v.clay(out, f'{self.name}{":detalhe" if detail else ""}', detail=detail, shadow=not detail)
        self.c, self.d = Clay(self.seed + 1), Clay(self.seed + 2)
        return self
