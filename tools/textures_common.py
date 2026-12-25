import hashlib
import json
import os
import time
import urllib.request
from collections import deque
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, ThreadPoolExecutor, wait

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, 'assets-src', 'tex')
CACHE = os.path.join(ROOT, 'assets-src', 'tex', '_cache')
PUBLIC = os.path.join(ROOT, 'public', 'assets')
TABLE = os.path.join(ROOT, 'shared', 'materials.json')
API = 'https://api.polyhaven.com'
AGENT = {'User-Agent': 'texture-pipeline/1.0'}
WORKERS = 5
CLOCK = {'end': None}


def request(url, attempts=4):
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as response:
                return response.read()
        except Exception:
            if attempt == attempts - 1:
                raise
            time.sleep(1.5 * (attempt + 1))


def api(path):
    file = os.path.join(CACHE, 'api', path.strip('/').translate(str.maketrans('/?=&', '____')) + '.json')
    if not os.path.exists(file):
        os.makedirs(os.path.dirname(file), exist_ok=True)
        with open(file, 'wb') as out:
            out.write(request(API + path))
    with open(file, encoding='utf8') as source:
        return json.load(source)


def download(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    partial = f'{path}.{os.getpid()}.part'
    with open(partial, 'wb') as out:
        out.write(request(url))
    os.replace(partial, path)
    return True


def table():
    with open(TABLE, encoding='utf8') as source:
        return json.load(source)


def tex_ids():
    return sorted({spec['tex'] for spec in table().values() if spec.get('tex')})


def load(path, flags=cv2.IMREAD_COLOR):
    image = cv2.imdecode(np.fromfile(path, np.uint8), flags)
    if image is None:
        raise FileNotFoundError(path)
    return image[..., ::-1] if image.ndim == 3 and image.shape[2] == 3 else image


def save(path, image, quality=95):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = image
    if data.ndim == 3 and data.shape[2] == 3:
        data = data[..., ::-1]
    elif data.ndim == 3 and data.shape[2] == 4:
        data = data[..., [2, 1, 0, 3]]
    extension = os.path.splitext(path)[1]
    options = {'.jpg': [cv2.IMWRITE_JPEG_QUALITY, quality], '.webp': [cv2.IMWRITE_WEBP_QUALITY, quality]}.get(extension, [])
    ok, buffer = cv2.imencode(extension, np.ascontiguousarray(data), options)
    if not ok:
        raise ValueError(path)
    partial = f'{path}.{os.getpid()}.part'
    buffer.tofile(partial)
    os.replace(partial, path)


def to_linear(value):
    value = np.asarray(value, np.float32)
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def to_srgb(value):
    value = np.clip(np.asarray(value, np.float32), 0, None)
    return np.where(value <= 0.0031308, value * 12.92, 1.055 * value ** (1 / 2.4) - 0.055)


def quantize(value):
    return np.clip(np.round(np.asarray(value) * 255), 0, 255).astype(np.uint8)


def hex_linear(color):
    code = color.lstrip('#')
    return to_linear(np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)]))


def digest(*parts):
    code = hashlib.sha1()
    for part in parts:
        if isinstance(part, str) and os.path.exists(part):
            with open(part, 'rb') as source:
                code.update(source.read())
        else:
            code.update(json.dumps(part, sort_keys=True).encode())
    return code.hexdigest()


def fresh(output, stamp):
    note = os.path.join(CACHE, 'stamps', os.path.relpath(output, ROOT).replace(os.sep, '_') + '.txt')
    if os.path.exists(output) and os.path.exists(note):
        with open(note, encoding='utf8') as source:
            return source.read() == stamp
    return False


def remember(output, stamp):
    note = os.path.join(CACHE, 'stamps', os.path.relpath(output, ROOT).replace(os.sep, '_') + '.txt')
    os.makedirs(os.path.dirname(note), exist_ok=True)
    with open(note, 'w', encoding='utf8') as out:
        out.write(stamp)


class Paused(Exception):
    pass


def late():
    return CLOCK['end'] is not None and time.time() > CLOCK['end']


def pool(function, items, workers=WORKERS, threads=False):
    items = list(items)
    if len(items) < 2:
        return [function(item) for item in items]
    kind = ThreadPoolExecutor if threads else ProcessPoolExecutor
    waiting, running, results = deque(enumerate(items)), {}, {}
    with kind(min(workers, len(items))) as executor:
        while waiting or running:
            while waiting and len(running) < workers and not late():
                place, item = waiting.popleft()
                running[executor.submit(function, item)] = place
            if not running:
                raise Paused(f'{len(waiting)} of {len(items)} jobs left')
            for job in wait(running, return_when=FIRST_COMPLETED).done:
                results[running.pop(job)] = job.result()
    return [results[place] for place in range(len(items))]
