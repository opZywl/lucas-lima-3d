import hashlib
import json
import os
import numpy as np
import costa_field
import costa_rock
import costa_turf
from costa_rock import Sculpt
from costa_turf import prune

FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'costa')
MESH = 3
LOOSE = ('at', 'tris', 'village', 'plants', 'perch', 'lived', 'rock')


def _version(kind):
    text = b'' if kind == 'field' else str(MESH).encode()
    for module in (costa_field, costa_rock) if kind == 'field' else (costa_field, costa_rock, costa_turf):
        with open(module.__file__, 'rb') as f:
            text += f.read()
    return hashlib.sha1(text).hexdigest()[:8]


def key(spec, kind):
    skip = LOOSE + (('prune',) if kind == 'field' else ())
    shape = json.dumps({k: v for k, v in spec.items() if k not in skip}, sort_keys=True)
    return hashlib.sha1((shape + _version(kind)).encode()).hexdigest()[:12]


def path(spec, kind):
    os.makedirs(FOLDER, exist_ok=True)
    return os.path.join(FOLDER, f'{spec["name"]}-{key(spec, kind)}-{kind}.npz')


def forget(spec, kind):
    for old in os.listdir(FOLDER):
        if old.startswith(spec['name'] + '-') and old.endswith(f'-{kind}.npz'):
            os.remove(os.path.join(FOLDER, old))


def raw(spec):
    file, bare = path(spec, 'field'), {**spec, 'turf': False}
    if os.path.exists(file):
        return Sculpt(bare, np.load(file)['field'].astype('f4'))
    forget(spec, 'field')
    if spec.get('form'):
        from costa_forms import FORMS
        made = FORMS[spec['form']](bare)
    else:
        made = Sculpt(bare)
    np.savez_compressed(file, field=np.clip(made.field, -30, 30).astype('f2'))
    return made


def sculpt(spec):
    made = raw(spec)
    thin = spec.get('prune', 0 if spec.get('form') or spec.get('voxel', 0.6) < 0.45 else 1.15)
    return Sculpt(spec, prune(made.g, made.field, thin) if thin else made.field)
