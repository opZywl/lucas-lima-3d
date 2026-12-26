import os

import numpy as np

F = np.float32
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'blender', 'out', 'toy')
NOTES = os.path.join(ROOT, 'notes', 'car')


def save(folder, name, v, t, n, ao=None):
    where = os.path.join(OUT, folder)
    os.makedirs(where, exist_ok=True)
    ao = np.ones(len(v), F) if ao is None else ao
    with open(os.path.join(where, name + '.bin'), 'wb') as f:
        np.array([len(v), len(t)], np.uint32).tofile(f)
        np.asarray(v, F).tofile(f)
        np.asarray(n, F).tofile(f)
        np.asarray(ao, F).tofile(f)
        np.asarray(t, np.uint32).tofile(f)


def has(folder, name):
    return os.path.exists(os.path.join(OUT, folder, name + '.bin'))


def drop(folder, name):
    if has(folder, name):
        os.remove(os.path.join(OUT, folder, name + '.bin'))


def load(folder, name):
    raw = np.fromfile(os.path.join(OUT, folder, name + '.bin'), np.uint8)
    nv, nt = np.frombuffer(raw, np.uint32, 2)
    nv, nt = int(nv), int(nt)
    at = 8
    v = np.frombuffer(raw, F, nv * 3, at).reshape(-1, 3)
    at += nv * 12
    n = np.frombuffer(raw, F, nv * 3, at).reshape(-1, 3)
    at += nv * 12
    ao = np.frombuffer(raw, F, nv, at)
    at += nv * 4
    t = np.frombuffer(raw, np.uint32, nt * 3, at).reshape(-1, 3).astype(np.int32)
    return v, t, n, ao
