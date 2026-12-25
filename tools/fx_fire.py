import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fx_fluid import Fluid, Noise, smooth

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, 'blender', 'out', 'fx')
os.makedirs(WORK, exist_ok=True)

SETUPS = {
    'torch': dict(cells=(64, 64, 128), width=0.86, source=0.135, rise=0.55, lift=10.5, burn=1.5, cool=2.4, swirl=7.0, stir=2.6, gate=-0.55, least=0.5, warm=40, frames=80, pace=0.8, seed=4),
    'bonfire': dict(cells=(80, 80, 112), width=2.2, source=0.55, rise=0.6, lift=12.5, burn=1.05, cool=2.0, swirl=8.0, stir=3.6, gate=0.1, least=0.12, warm=45, frames=80, pace=0.85, seed=9),
}


def run(name, **changes):
    setup = {**SETUPS[name], **changes}
    shape = setup['cells']
    cell = setup['width'] / shape[0]
    fluid = Fluid(shape, cell, ('fuel', 'heat'))
    x, y, z = (np.arange(n, dtype=np.float32) * cell for n in shape)
    x, y = x - setup['width'] / 2, y - setup['width'] / 2
    x, y, z = np.meshgrid(x, y, z, indexing='ij', sparse=True)
    radius = np.sqrt(x * x + y * y)
    top = shape[2] * cell
    floor = 4 * cell
    r = setup['source']
    bowl = smooth(1.0, 0.62, radius / r) * smooth(floor + r * 0.75, floor + r * 0.35, z) * (z > floor)
    edge = smooth(0.62, 1.0, np.maximum(np.abs(x), np.abs(y)) / (setup['width'] / 2)) * 5 + smooth(0.84, 1.0, z / top) * 12
    ground = np.asarray(z < floor)
    grain = Noise((shape[0], shape[1], 32), setup['seed'], waves=4 if name == 'torch' else 7, tilt=0.6)
    stir = [Noise(shape, setup['seed'] + 31 + i, waves=6, tilt=0.8) for i in range(3)]
    steps = 2
    dt = setup['pace'] / 30 / steps
    clock = 0.0
    shots = {'fuel': [], 'heat': []}
    start = time.time()
    for frame in range(setup['warm'] + setup['frames']):
        for _ in range(steps):
            clock += dt
            jets = grain.at(clock * 3.1)
            gate = setup['least'] + (1 - setup['least']) * smooth(setup['gate'] - 0.6, setup['gate'] + 0.8, jets)
            feed = bowl.copy()
            feed[:, :, :32] *= gate
            feed[:, :, 32:] = 0
            f = fluid.fields
            f['fuel'] = np.maximum(f['fuel'], feed)
            f['heat'] = np.maximum(f['heat'], feed * 0.72)
            fuel = f['fuel']
            spent = np.minimum(fuel, setup['burn'] * dt * (0.4 + 1.5 * smooth(0.55, 0.0, fuel)) * (fuel > 0))
            f['fuel'] = fuel - spent
            f['heat'] = np.clip(f['heat'] + spent * 1.5, 0, 1.25)
            f['heat'] *= 1 - np.clip(setup['cool'] * dt * (0.35 + 0.75 * f['heat'] ** 2), 0, 1)
            fluid.velocity[2] += dt * (setup['lift'] * f['heat'] + setup['rise'] * 30 * feed)
            swing = [n.at(clock * 2.2) for n in stir]
            live = smooth(0.0, 0.25, f['heat'])
            for axis in range(3):
                fluid.velocity[axis] += dt * setup['stir'] * swing[axis] * live
            fluid.confine(setup['swirl'], dt)
            calm = np.exp(-edge * dt)
            for axis in range(3):
                fluid.velocity[axis] *= calm
                fluid.velocity[axis][:, :, ground[0, 0]] = 0
            fluid.project(swell=spent / dt * 0.55)
            fluid.advance(dt)
            fade = np.exp(-smooth(0.86, 0.98, z / top) * 40 * dt)
            for key in f:
                fluid.fields[key] = np.clip(fluid.fields[key] * fade, 0, 1.3)
        if frame >= setup['warm']:
            shots['fuel'].append(fluid.fields['fuel'].astype(np.float16))
            shots['heat'].append(fluid.fields['heat'].astype(np.float16))
        if frame % 20 == 0:
            peak = float(np.sqrt(sum(v * v for v in fluid.velocity)).max())
            print(f'{name} {frame} vel {peak:.1f} {time.time() - start:.0f}s', flush=True)
    for key, stack in shots.items():
        np.save(os.path.join(WORK, f'{name}_{key}.npy'), np.stack(stack))
    np.save(os.path.join(WORK, f'{name}_cell.npy'), np.array([cell, floor]))
    print(f'{name} pronto em {time.time() - start:.0f}s', flush=True)


if __name__ == '__main__':
    changes = {k: type(SETUPS[sys.argv[1]][k])(float(v)) for k, v in (a.split('=') for a in sys.argv[2:])}
    run(sys.argv[1], **changes)
