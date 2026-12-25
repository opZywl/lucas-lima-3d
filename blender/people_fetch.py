import json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, 'assets-src', 'people')
REPO = 'microsoft/Microsoft-Rocketbox'
RAW = f'https://raw.githubusercontent.com/{REPO}/master/'
API = f'https://api.github.com/repos/{REPO}/git/trees/'


def fetch(url, tries=4):
    for i in range(tries):
        try:
            request = urllib.request.Request(url, headers={'User-Agent': 'asset-fetch'})
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except Exception as error:
            if i == tries - 1:
                raise
            time.sleep(1.5 * (i + 1))


def tree():
    path = os.path.join(BASE, 'index', 'tree.json')
    if not os.path.exists(path):
        data = json.loads(fetch(API + 'master?recursive=1'))
        files = [(t['path'], t.get('size', 0)) for t in data['tree'] if t['type'] == 'blob']
        json.dump({'truncated': data.get('truncated'), 'files': files}, open(path, 'w', encoding='utf8'))
    return json.load(open(path, encoding='utf8'))


def save(source, target):
    if os.path.exists(target) and os.path.getsize(target) > 0:
        return 0
    os.makedirs(os.path.dirname(target), exist_ok=True)
    data = fetch(RAW + urllib.parse.quote(source))
    with open(target + '.part', 'wb') as f:
        f.write(data)
    os.replace(target + '.part', target)
    return len(data)


def many(pairs, workers=8):
    with ThreadPoolExecutor(workers) as pool:
        sizes = list(pool.map(lambda p: save(*p), pairs))
    print(f'{len(pairs)} arquivos, {sum(sizes) / 1e6:.1f} MB baixados')


def textures(names):
    import io
    from PIL import Image
    jobs = []
    for path, _ in tree()['files']:
        if not (path.startswith('Assets/Avatars/') and path.lower().endswith('.tga') and 'wrinkle' not in path):
            continue
        name = path.split('/')[3]
        found = re.search(r'_(glasses_opacity|glasses|body|head|opacity)_(color|normal|specular)\.tga$', path.lower())
        if name in names and found:
            jobs.append((path, os.path.join(BASE, 'tex', name, f'{found[1].split("_")[0]}_{found[2]}.png')))

    def one(job):
        source, target = job
        if os.path.exists(target):
            return
        os.makedirs(os.path.dirname(target), exist_ok=True)
        image = Image.open(io.BytesIO(fetch(RAW + urllib.parse.quote(source))))
        image.save(target + '.part', 'PNG', compress_level=1)
        os.replace(target + '.part', target)
        print(f'{os.path.relpath(target, BASE)} {image.size} {image.mode}', flush=True)

    with ThreadPoolExecutor(3) as pool:
        list(pool.map(one, jobs))


def files(kind, names):
    where = {}
    for path, _ in tree()['files']:
        base = os.path.basename(path)
        if kind == 'anim' and '/Animations/' in path and base.endswith('.max.fbx'):
            where[base[:-8]] = path
        if kind == 'fbx' and path.startswith('Assets/Avatars/') and base.endswith('.fbx') and not base.endswith('_facial.fbx'):
            where[base[:-4]] = path
    many([(where[n], os.path.join(BASE, kind, n + '.fbx')) for n in names])


if __name__ == '__main__':
    kind, *names = sys.argv[1:] or ['list']
    if kind == 'tex':
        textures(names)
    elif kind in ('anim', 'fbx'):
        files(kind, names)
    else:
        t = tree()
        print('truncado', t['truncated'], 'arquivos', len(t['files']))
