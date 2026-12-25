import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST = os.path.join(ROOT, 'assets-src', 'vegetation')
API = 'https://api.polyhaven.com'
AGENT = {'User-Agent': 'asset-fetch/1.0'}


def load(url, tries=4):
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60) as r:
                return r.read()
        except Exception as error:
            if attempt == tries - 1:
                raise
            print(f'[repetir] {url} {error}')
            time.sleep(1.5 * (attempt + 1))


def api(path):
    cache = os.path.join(DEST, 'api', path.strip('/').replace('/', '_').replace('?', '_').replace('=', '_') + '.json')
    if not os.path.exists(cache):
        os.makedirs(os.path.dirname(cache), exist_ok=True)
        with open(cache, 'wb') as f:
            f.write(load(API + path))
    return json.load(open(cache, encoding='utf8'))


def save(url, path, size=None):
    if os.path.exists(path) and (size is None or os.path.getsize(path) == size):
        return 0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = load(url)
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)
    return len(data)


def model(name, res='1k'):
    files = api(f'/files/{name}')
    entry = files['gltf'][res if res in files['gltf'] else sorted(files['gltf'])[0]]['gltf']
    folder = os.path.join(DEST, 'models', name)
    jobs = [(entry['url'], os.path.join(folder, f'{name}.gltf'), entry['size'])]
    jobs += [(info['url'], os.path.join(folder, rel), info['size']) for rel, info in entry['include'].items()]
    return jobs


def maps(name, res='1k', kinds=('Diffuse', 'nor_gl', 'Rough', 'AO')):
    files = api(f'/files/{name}')
    jobs = []
    for kind in kinds:
        block = files.get(kind)
        if not block:
            continue
        level = block.get(res) or block[sorted(block)[0]]
        entry = level.get('jpg') or level.get('png')
        jobs.append((entry['url'], os.path.join(DEST, 'tex', name, f'{kind.lower()}{os.path.splitext(entry["url"])[1]}'), entry['size']))
    return jobs


def plain(name, res, kinds):
    files = api(f'/files/{name}')
    jobs = []
    for kind in kinds:
        level = files[kind].get(res) or files[kind][sorted(files[kind])[-1]]
        entry = level.get('png') if 'alpha' in kind.lower() or 'opacity' in kind.lower() else None
        entry = entry or level.get('jpg') or level.get('png')
        jobs.append((entry['url'], os.path.join(DEST, 'leaves', f'{name}_{kind.lower()}{os.path.splitext(entry["url"])[1]}'), entry['size']))
    return jobs


def run(jobs):
    start = time.time()
    with ThreadPoolExecutor(8) as pool:
        total = sum(pool.map(lambda j: save(*j), jobs))
    print(f'[baixado] {len(jobs)} arquivos, {total / 1e6:.1f} MB em {time.time() - start:.1f}s')


if __name__ == '__main__':
    kind, *names = sys.argv[1:]
    if kind == 'list':
        data = api(f'/assets?type={names[0]}')
        words = names[1:]
        for key, info in sorted(data.items()):
            text = ' '.join([key, info.get('name', ''), *info.get('categories', []), *info.get('tags', [])]).lower()
            if any(w in text for w in words):
                print(key, '|', ','.join(info.get('categories', []))[:60], '|', info.get('polycount', ''))
    elif kind == 'model':
        res = '1k'
        if names[0].endswith('k') and names[0][:-1].isdigit():
            res, *names = names
        run([j for n in names for j in model(n, res)])
    elif kind == 'plain':
        res, name, *kinds = names
        run(plain(name, res, kinds))
    elif kind == 'leaves':
        res = '2k'
        run([j for n in names for j in model(n, res) if not j[1].endswith('.bin')])
    elif kind == 'tex':
        res = '1k'
        if names[0].endswith('k') and names[0][:-1].isdigit():
            res, *names = names
        run([j for n in names for j in maps(n, res)])
    elif kind == 'size':
        for n in names:
            files = api(f'/files/{n}')
            for res, block in files.get('gltf', {}).items():
                e = block['gltf']
                print(n, res, f"{(e['size'] + sum(i['size'] for i in e['include'].values())) / 1e6:.1f} MB", len(e['include']))
