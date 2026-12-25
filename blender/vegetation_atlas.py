import importlib, json, math, os, shutil, subprocess, sys, tempfile
import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vegetation_sprites import ROOT, SRC, Card, preview, read_color, read_gray, read_normal, spread, srgb, tone, unit

CACHE = os.path.join(SRC, 'cards')
LAYOUT = os.path.join(SRC, 'layout.json')
PUBLIC = os.path.join(ROOT, 'public', 'assets', 'vegetation')
SIZE = 2048

RECTS = {
    'conifer': {
        'fir_bough_a': (0, 0, 512, 1024), 'fir_bough_b': (512, 0, 512, 1024), 'fir_bough_c': (1024, 0, 512, 1024),
        'fir_tip_a': (1536, 0, 512, 512), 'fir_tip_b': (1536, 512, 512, 512), 'fir_spray': (0, 1024, 512, 512),
        'fir_leader': (512, 1024, 256, 512), 'fir_dead': (768, 1024, 256, 768),
        'araucaria_fan_a': (1024, 1024, 512, 512), 'araucaria_fan_b': (1536, 1024, 512, 512), 'araucaria_star': (0, 1536, 512, 512),
        'strip_fir': (1024, 1536, 128, 512), 'strip_araucaria': (1152, 1536, 128, 512)
    },
    'broadleaf': {
        'leafy_a1': (0, 0, 512, 512), 'leafy_a2': (512, 0, 512, 512), 'leafy_a3': (1024, 0, 512, 512), 'leafy_b1': (1536, 0, 512, 512),
        'leafy_b2': (0, 512, 512, 512), 'leafy_b3': (512, 512, 512, 512), 'ipe_1': (1024, 512, 512, 512), 'ipe_2': (1536, 512, 512, 512),
        'ipe_3': (0, 1024, 512, 512), 'bush_b': (0, 1536, 512, 512), 'birch': (512, 1024, 512, 1024),
        'bush_a1': (1024, 1024, 384, 384), 'bush_a2': (1408, 1024, 384, 384), 'bush_flower1': (1024, 1408, 384, 384), 'bush_flower2': (1408, 1408, 384, 384),
        'strip_leafy': (1792, 1024, 128, 512), 'strip_ipe': (1920, 1024, 128, 512), 'strip_birch': (1792, 1536, 128, 512)
    },
    'tropical': {
        'palm_a': (0, 0, 512, 1024), 'palm_b': (512, 0, 512, 1024), 'banana_a': (1024, 0, 512, 1024), 'reed': (1536, 0, 512, 1024),
        'banana_b': (0, 1024, 512, 1024), 'agave': (512, 1024, 160, 1024), 'fern_a': (672, 1024, 224, 1024), 'fern_b': (896, 1024, 224, 1024),
        'beach_a': (1120, 1024, 448, 448), 'beach_b': (1568, 1024, 448, 448), 'tuft_a': (1120, 1472, 448, 224), 'tuft_b': (1568, 1472, 448, 224),
        'flower_white': (1120, 1696, 256, 256), 'flower_yellow': (1376, 1696, 256, 256), 'flower_pink': (1632, 1696, 256, 256),
        'coconut': (1888, 1696, 128, 128), 'fibre': (1888, 1824, 128, 128), 'strip_palm': (1120, 1952, 512, 96)
    }
}

BARKS = ['fir', 'araucaria', 'leafy', 'ipe', 'birch', 'palm']
BARK_FILES = {
    'fir': ('models/fir_tree_01/textures/fir_tree_01_bark_diff_2k.jpg', 'models/fir_tree_01/textures/fir_tree_01_bark_nor_gl_2k.jpg'),
    'araucaria': ('tex/bark_platanus/diffuse.jpg', 'tex/bark_platanus/nor_gl.jpg'),
    'leafy': ('tex/bark_willow_02/diffuse.jpg', 'tex/bark_willow_02/nor_gl.jpg'),
    'ipe': ('models/jacaranda_tree/textures/jacaranda_tree_branches_diff_2k.jpg', 'models/jacaranda_tree/textures/jacaranda_tree_branches_nor_gl_2k.jpg'),
    'birch': ('tex/sakura_bark/diffuse.jpg', 'tex/sakura_bark/nor_gl.jpg'),
    'palm': ('tex/palm_tree_bark/diffuse.jpg', 'tex/palm_tree_bark/nor_gl.jpg')
}


def save_card(name, card):
    os.makedirs(CACHE, exist_ok=True)
    np.savez(os.path.join(CACHE, name + '.npz'), rgb=card.rgb.astype(np.float16), a=card.a.astype(np.float16), n=card.n.astype(np.float16), meta=np.array([card.width, card.height, *card.origin]))


def load_card(name):
    d = np.load(os.path.join(CACHE, name + '.npz'))
    w, h, ox, oy = d['meta']
    return Card(d['rgb'].astype(np.float32), d['a'].astype(np.float32), d['n'].astype(np.float32), float(w), float(h), (float(ox), float(oy)))


def compose(group, names):
    module = importlib.import_module(f'vegetation_cards_{group}')
    ready = {}

    class Lazy(dict):
        def __missing__(self, key):
            self[key] = module.SOURCES[key]()
            return self[key]

    sources = Lazy(ready)
    for name in names or module.CARDS:
        save_card(name, module.CARDS[name](sources))
        print('[carta]', name, flush=True)


def birch_bark(rgb, n):
    h, w = rgb.shape[:2]
    rng = np.random.default_rng(5)
    luma = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    wide = cv2.GaussianBlur(luma, (0, 0), 24, borderType=cv2.BORDER_REFLECT)
    detail = np.clip((luma - wide) / np.maximum(wide, 0.02), -1, 1)
    base = tone('#e4e0d8')
    out = base * (0.88 + 0.32 * detail)[..., None]
    peel = cv2.resize(rng.random((12, 5), np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    warm = np.clip(peel - 0.62, 0, 1)[..., None] * 1.6
    out = out * (1 - warm) + tone('#c9a98a') * warm * (0.9 + 0.3 * detail)[..., None]
    mask = np.zeros((h, w), np.float32)
    for _ in range(150):
        cx, cy, L, T = rng.integers(0, w), rng.integers(0, h), rng.uniform(0.02, 0.13) * w, rng.uniform(0.0012, 0.0045) * h
        for dx in (-w, 0, w):
            for dy in (-h, 0, h):
                cv2.ellipse(mask, (int(cx + dx), int(cy + dy)), (max(1, int(L)), max(1, int(T))), rng.uniform(-3, 3), 0, 360, float(rng.uniform(0.45, 1)), -1)
    for _ in range(5):
        cx, cy, L, T = rng.integers(0, w), rng.integers(0, h), rng.uniform(0.08, 0.17) * w, rng.uniform(0.02, 0.045) * h
        for dx in (-w, 0, w):
            for dy in (-h, 0, h):
                pts = np.array([[cx + dx + L * math.cos(t) * rng.uniform(0.7, 1.15), cy + dy + T * abs(math.cos(t * 0.5 + 0.8)) * math.sin(t) * rng.uniform(0.7, 1.3)] for t in np.linspace(0, 6.28, 22)], np.int32)
                cv2.fillPoly(mask, [pts], 1.0)
    mask = cv2.GaussianBlur(mask, (0, 0), w / 700)
    rough = cv2.resize(rng.random((h // 6, w // 14), np.float32), (w, h), interpolation=cv2.INTER_LINEAR)
    mask = np.clip(mask * (0.6 + 0.7 * rough), 0, 1)[..., None]
    return (out * (1 - mask) + tone('#2b2623') * mask).astype(np.float32), n


def bark(name, size=1024):
    color, normal = [os.path.join(SRC, f) for f in BARK_FILES[name]]
    rgb, n = read_color(color), read_normal(normal)
    if name == 'birch':
        rgb, n = birch_bark(rgb, n)
    if name == 'fir':
        rgb = rgb * np.array([1.12, 1.05, 1.0], np.float32)
    if name == 'ipe':
        luma = (rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
        rgb = (rgb * 0.45 + luma * 0.55) * 0.82
    if name == 'araucaria':
        rgb = rgb * np.array([1.0, 0.96, 0.94], np.float32) * 0.95
    rgb = cv2.resize(rgb, (size, size), interpolation=cv2.INTER_AREA)
    n = unit(cv2.resize(n, (size, size), interpolation=cv2.INTER_AREA))
    return rgb, n


def halve(im):
    h, w = im.shape[:2]
    return cv2.resize(im, (max(1, w // 2), max(1, h // 2)), interpolation=cv2.INTER_AREA)


def keep_cover(a, rects, scale, cover):
    out = a.copy()
    for name, (x, y, w, h) in rects.items():
        x0, y0, x1, y1 = x // scale, y // scale, max(x // scale + 1, (x + w) // scale), max(y // scale + 1, (y + h) // scale)
        part = a[y0:y1, x0:x1]
        if part.size == 0 or cover[name] > 0.985:
            continue
        edge = float(np.clip(np.quantile(part, 1 - cover[name]), 0.06, 0.8))
        out[y0:y1, x0:x1] = np.where(part < edge, part * 0.5 / edge, 0.5 + 0.5 * (part - edge) / (1 - edge))
    return out


def crisp(rgb, a, amount, reach):
    weight = np.maximum(cv2.GaussianBlur(a, (0, 0), reach), 1e-3)[..., None]
    soft = cv2.GaussianBlur(rgb * a[..., None], (0, 0), reach) / weight
    return np.clip(rgb + (rgb - soft) * amount * np.clip(a * 1.5, 0, 1)[..., None], rgb * 0.35, rgb * 2.2)


def graded(name, group, rgb):
    rich, gain = (1.0, 1.0) if name.startswith(('strip_', 'ipe')) else (0.64, 0.94) if name.startswith('beach') else GRADE[group]
    grey = (rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
    return np.clip(grey + (rgb - grey) * rich, 0, None) * gain


def redraw(pre, alpha, nor, rect, scale, card):
    x, y, w, h = [v // scale for v in rect]
    fit = lambda im: cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
    a = fit(card.a)
    pre[y:y + h, x:x + w], alpha[y:y + h, x:x + w], nor[y:y + h, x:x + w] = fit(card.rgb * card.a[..., None]), a, fit(card.n * card.a[..., None])
    return float((a > 0.42).mean())


def chain(rgb, a, n, rects, drawn=None, last=4):
    cover = {k: float(a[y:y + h, x:x + w].mean()) for k, (x, y, w, h) in rects.items()}
    levels = []
    pre, alpha, nor, scale = rgb * a[..., None], a, n * a[..., None], 1
    while True:
        fixed = keep_cover(alpha, rects, scale, cover)
        solid = np.maximum(alpha, 1e-5)[..., None]
        plain = pre / solid
        levels.append((spread(crisp(plain, alpha, 0.55 if scale < 16 else 0.25, 1.6), alpha), fixed, unit(spread(nor / solid, alpha) + np.array([0, 0, 1e-3], np.float32))))
        if min(alpha.shape) <= last:
            break
        pre, alpha, nor, scale = halve(pre), halve(alpha), halve(nor), scale * 2
        for name, cards in (drawn or {}).items():
            if len(levels) <= len(cards):
                cover[name] = redraw(pre, alpha, nor, rects[name], scale, cards[len(levels) - 1])
    return levels


def write_png(path, rgb, a=None, gamma=True):
    data = srgb(rgb) if gamma else np.clip(rgb, 0, 1)
    out = (data * 255 + 0.5).astype(np.uint8)[..., ::-1]
    if a is not None:
        out = np.dstack([out, (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)])
    cv2.imwrite(path, out)


def ktx(files, out, fmt, levels, layers=0, codec='basis-lz', quality=160, extra=()):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    cmd = ['ktx', 'create', '--format', fmt, '--levels', str(levels), '--assign-tf', 'srgb' if 'SRGB' in fmt else 'linear', '--encode', codec]
    if layers:
        cmd += ['--layers', str(layers)]
    cmd += ['--clevel', '3', '--qlevel', str(quality)] if codec == 'basis-lz' else ['--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', str(quality), '--zstd', '18']
    subprocess.run([*cmd, *extra, *files, out], check=True)
    print(f'[ktx2] {os.path.relpath(out, ROOT)} {os.path.getsize(out) / 1024:.0f} KB', flush=True)


GRADE = {'conifer': (1.3, 0.94), 'broadleaf': (1.26, 0.88), 'tropical': (1.22, 0.92)}


def pack_group(group, quality=170):
    rects = RECTS[group]
    rgb, a, n = np.zeros((SIZE, SIZE, 3), np.float32), np.zeros((SIZE, SIZE), np.float32), np.zeros((SIZE, SIZE, 3), np.float32)
    n[..., 2] = 1
    layout = json.load(open(LAYOUT, encoding='utf8')) if os.path.exists(LAYOUT) else {}
    for name, (x, y, w, h) in rects.items():
        if name.startswith('strip_'):
            crgb, cn = bark(name[6:], 512)
            crgb, cn = np.concatenate([crgb, crgb]), np.concatenate([cn, cn])
            if h < w:
                crgb = np.rot90(cv2.resize(crgb, (h, w), interpolation=cv2.INTER_AREA))
                cn = np.dstack([np.zeros((h, w)), np.zeros((h, w)), np.ones((h, w))])
            else:
                crgb, cn = cv2.resize(crgb, (w, h), interpolation=cv2.INTER_AREA), unit(cv2.resize(cn, (w, h), interpolation=cv2.INTER_AREA))
            card = Card(crgb, np.ones((h, w), np.float32), cn, 1.2, 4.8)
        else:
            card = load_card(name)
        assert card.a.shape == (h, w), (name, card.a.shape, (h, w))
        rgb[y:y + h, x:x + w], a[y:y + h, x:x + w], n[y:y + h, x:x + w] = graded(name, group, card.rgb), card.a, card.n
        layout[name] = {'group': group, 'rect': [x / SIZE, y / SIZE, (x + w) / SIZE, (y + h) / SIZE], 'size': [round(card.width, 4), round(card.height, 4)], 'origin': [round(card.origin[0], 4), round(card.origin[1], 4)]}
    rgb = np.nan_to_num(rgb)
    json.dump(layout, open(LAYOUT, 'w', encoding='utf8'), indent=1)
    tmp = tempfile.mkdtemp()
    drawn = {}
    if group == 'broadleaf':
        drawn['birch'] = importlib.import_module('vegetation_cards_broadleaf').birch_levels()
        for card in drawn['birch']:
            card.rgb = graded('birch', group, np.nan_to_num(card.rgb))
    levels = chain(rgb, np.nan_to_num(a), np.nan_to_num(n), rects, drawn)
    color, normal = [], []
    for i, (lr, la, ln) in enumerate(levels):
        f = os.path.join(tmp, f'c{i}.png')
        write_png(f, lr, la)
        color.append(f)
        if i >= 1:
            g = os.path.join(tmp, f'n{i}.png')
            v = ln * 0.5 + 0.5
            write_png(g, np.repeat(v[..., :1], 3, 2), v[..., 1], gamma=False)
            normal.append(g)
    cv2.imwrite(os.path.join(SRC, f'atlas_{group}.png'), cv2.imread(color[0], cv2.IMREAD_UNCHANGED))
    write_png(os.path.join(SRC, f'atlas_{group}_normal.png'), levels[0][2] * 0.5 + 0.5, gamma=False)
    ktx(color, os.path.join(PUBLIC, f'{group}_color.ktx2'), 'R8G8B8A8_SRGB', len(color), quality=quality)
    ktx(normal, os.path.join(PUBLIC, f'{group}_normal.ktx2'), 'R8G8B8A8_UNORM', len(normal), quality=110)
    shutil.rmtree(tmp)


def pack_barks(size=1024, normal_size=512, quality=110):
    tmp = tempfile.mkdtemp()
    images = [bark(b, size) for b in BARKS]
    color, normal = [], []
    level = 0
    while size >= 4:
        for i, (rgb, n) in enumerate(images):
            f = os.path.join(tmp, f'b{level}_{i}.png')
            write_png(f, rgb)
            color.append(f)
            if size <= normal_size:
                g = os.path.join(tmp, f'n{level}_{i}.png')
                v = n * 0.5 + 0.5
                write_png(g, np.repeat(v[..., :1], 3, 2), v[..., 1], gamma=False)
                normal.append(g)
        images = [(halve(r), unit(halve(n))) for r, n in images]
        size //= 2
        level += 1
    ktx(color, os.path.join(PUBLIC, 'bark_color.ktx2'), 'R8G8B8_SRGB', level, len(BARKS), quality=quality)
    ktx(normal, os.path.join(PUBLIC, 'bark_normal.ktx2'), 'R8G8B8A8_UNORM', len(normal) // len(BARKS), len(BARKS), quality=110)
    shutil.rmtree(tmp)


if __name__ == '__main__':
    action, group, *names = sys.argv[1:]
    if action == 'cards':
        compose(group, names)
    elif action == 'view':
        preview(os.path.join(SRC, f'view_{group}.jpg'), [load_card(n) for n in names])
    elif action == 'pack':
        pack_barks() if group == 'bark' else pack_group(group)
