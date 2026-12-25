from lucas_parts import *

FLOOR = 14.0
WHITE = '#f2f4ff'
BLACK = 'granite_black'
ROUGH = 'granite_rough'
WARM = '#ffb869'
SITES = []


def heading(angle):
    a = math.radians(angle)
    return math.atan2(-math.cos(a), -math.sin(a))


class Site:
    def __init__(self, hub, name, angle, radius, seed=1, twist=0.0, y=FLOOR, lean=(0.0, 0.0), at=None, yaw=None):
        a = math.radians(angle)
        x, z = at or (math.cos(a) * radius, math.sin(a) * radius)
        self.hub, self.name, self.x, self.y, self.z = hub, name, x, y, z
        self.yaw = (heading(angle) if yaw is None else yaw) + twist
        self.m = frame(x, y, z, self.yaw)
        self.c, self.d = Clay(seed), Clay(seed + 700)
        self.rng = random.Random(seed + 31)
        self.lean = lean
        SITES.append(self)

    def bend(self, p):
        p = np.array(p, float)
        k = (p[..., 1] / 30.0) ** 2
        p[..., 0] += self.lean[0] * k
        p[..., 2] += self.lean[1] * k
        return p

    def to(self, x, y, z):
        p = self.bend((x, y, z)) @ self.m[:3, :3].T + self.m[:3, 3]
        return tuple(float(v) for v in p)

    def lamp(self, at, power=200.0, aim=None, angle=None, color=WHITE, size=0.25, **kw):
        self.hub.lamp(self.to(*at), color, power, size, angle=angle, aim=self.to(*aim) if aim else None, **kw)

    def solid(self, size, at=(0, 0, 0), yaw=0.0, surface='stone'):
        x, y, z = self.to(at[0], at[1] + size[1] / 2, at[2])
        self.hub.collider('box', (x, y, z), half=(size[0] / 2, size[1] / 2, size[2] / 2), yaw=self.yaw + yaw, surface=surface)

    def drum(self, radius, height, at=(0, 0, 0), surface='stone'):
        x, y, z = self.to(at[0], at[1] + height / 2, at[2])
        self.hub.collider('cylinder', (x, y, z), radius=radius, height=height, surface=surface)

    def point(self, name, at, yaw=0.0, **data):
        self.hub.point(name, self.to(*at), self.yaw + yaw, **data)

    def mover(self, name, protos, kind, at, yaw=0.0, **data):
        self.hub.mover(name, protos, kind, at=rounded(self.to(*at)), yaw=round(self.yaw + yaw, 4), **data)

    def text(self, body, at, yaw=0.0, **kw):
        self.hub.text(body, self.to(*at), self.yaw + yaw + math.pi, **kw)

    def screen(self, name, at, width, height, yaw=0.0, **kw):
        self.hub.screen(name, self.to(*at), self.yaw + yaw + math.pi, width, height, **kw)

    def done(self):
        for clay, detail in ((self.c, False), (self.d, True)):
            if not clay.total:
                continue
            clay.warp(self.bend)
            out = Clay(1)
            out.merge(clay, self.m)
            self.hub.clay(out, f'{self.name}{":detalhe" if detail else ""}', detail=detail, shadow=not detail)
        return self
