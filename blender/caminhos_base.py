from caminhos_tunnels import *

CAST = {TIMBER, PALE, ROCK, MOSS, 'log_wall', 'cliff'}
FINE = {IRON, 'metal_gold', 'paint_red', 'hedge', 'ice'}


class Paths(Biome):
    def __init__(self):
        super().__init__('caminhos', (0, 0), half=512, chunk=128, lit=False, seed=5)
        self.net = Net(self.terrain)
        self.hang, self.busy, self.sizes = [], [], {}
        self.paint = Clay('linhas', 3)
        self.data['clear'] = []

    def lay(self, clay, cast=CAST, fine=FINE, floor=()):
        if not clay.names:
            return
        for o, shadow, detail in clay.split(cast, fine):
            self.add(o, shadow=shadow, detail=detail, slice=0)

    def glow(self, at, color, power):
        if self.lit:
            self.lamp(at, color, power, 0.12)

    def suspend(self):
        for item in self.hang:
            name, at, yaw = item[:3]
            self.place(name, at, yaw, item[3] if len(item) > 3 else 1.0)

    def real(self, x, z):
        return region(x, z)

    def walk(self, path, count=2, loop=True, pace='stroll'):
        super().walk(path, count, loop, pace)
        x, z = path[0][0], path[0][-1]
        self.data['walks'][-1]['biome'] = region(x, z)

    def spot(self, at, yaw, pose, seat=None):
        super().spot(at, yaw, pose, seat)
        self.data['spots'][-1]['biome'] = region(at[0], at[2])

    def _bake(self, o, kind, layer, samples):
        super()._bake(o, kind, layer, samples)
        me = o.data
        dark = me.attributes.get('escuro')
        if kind != 'AO' or not dark:
            return
        attr = me.color_attributes[layer]
        flat = np.empty(len(attr.data) * 4, 'f4')
        attr.data.foreach_get('color', flat)
        flat = flat.reshape(-1, 4)
        shade = np.zeros(len(dark.data), 'f4')
        dark.data.foreach_get('value', shade)
        flat[:, :3] *= (1 - np.clip(shade, 0, 0.95))[:, None]
        attr.data.foreach_set('color', flat.ravel())
