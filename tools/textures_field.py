import numpy as np
from scipy.spatial import cKDTree

LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


def rng(seed):
    return np.random.default_rng(seed)


def luminance(rgb):
    return rgb @ LUMA


def smoothstep(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def frequencies(shape):
    fy = np.fft.fftfreq(shape[0])[:, None]
    fx = np.fft.rfftfreq(shape[1])[None]
    return fx.astype(np.float32), fy.astype(np.float32)


def blur(image, sigma):
    if sigma <= 0:
        return image
    fx, fy = frequencies(image.shape[:2])
    kernel = np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    if image.ndim == 2:
        return np.fft.irfft2(np.fft.rfft2(image) * kernel, s=image.shape).astype(np.float32)
    return np.dstack([blur(image[..., i], sigma) for i in range(image.shape[2])])


def spectral(size, seed, low, high, power=1.0, stretch=(1.0, 1.0)):
    random = rng(seed)
    fx, fy = frequencies((size, size))
    f = np.hypot(fx * size * stretch[0], fy * size * stretch[1])
    amplitude = np.where((f >= low) & (f <= high), np.maximum(f, 1e-6) ** -power, 0)
    phase = np.fft.rfft2(random.standard_normal((size, size)))
    field = np.fft.irfft2(phase * amplitude, s=(size, size)).astype(np.float32)
    return field / field.std()


def normalized(field):
    low, high = np.percentile(field, [0.2, 99.8])
    return np.clip((field - low) / (high - low), 0, 1).astype(np.float32)


def perlin(size, cells, seed):
    random = rng(seed)
    angle = random.uniform(0, 2 * np.pi, (cells, cells))
    gx, gy = np.cos(angle), np.sin(angle)
    axis = np.arange(size) * cells / size
    cell = axis.astype(int)
    frac = (axis - cell).astype(np.float32)
    fade = frac ** 3 * (frac * (frac * 6 - 15) + 10)
    x0, y0 = np.meshgrid(cell, cell)
    fx, fy = np.meshgrid(frac, frac)
    ux, uy = np.meshgrid(fade, fade)

    def corner(ix, iy):
        kx, ky = (x0 + ix) % cells, (y0 + iy) % cells
        return gx[ky, kx] * (fx - ix) + gy[ky, kx] * (fy - iy)

    top = mix(corner(0, 0), corner(1, 0), ux)
    bottom = mix(corner(0, 1), corner(1, 1), ux)
    return (mix(top, bottom, uy) * 1.414).astype(np.float32)


def fbm(size, cells, octaves, seed, gain=0.5, ridged=False):
    total = np.zeros((size, size), np.float32)
    amplitude, weight = 1.0, 0.0
    for octave in range(octaves):
        layer = perlin(size, cells * 2 ** octave, seed + octave * 17)
        total += amplitude * ((1 - np.abs(layer) * 2) if ridged else layer)
        weight += amplitude
        amplitude *= gain
    return total / weight


def grid_points(size=1.0, pixels=2048):
    axis = (np.arange(pixels, dtype=np.float32) + 0.5) * size / pixels
    x, y = np.meshgrid(axis, axis)
    return x, y


def jittered(count, seed, jitter=0.5, size=1.0, brick=0.0):
    random = rng(seed)
    axis = (np.arange(count) + 0.5) / count
    x, y = np.meshgrid(axis, axis)
    x = x + (np.arange(count)[:, None] % 2) * brick / count
    points = np.stack([x, y], -1).reshape(-1, 2) + random.uniform(-jitter, jitter, (count * count, 2)) / count
    return np.mod(points, 1.0) * size


def cells(points, x, y, size=1.0, k=2, workers=5):
    tree = cKDTree(np.mod(points, size), boxsize=size)
    query = np.stack([x.ravel(), y.ravel()], -1)
    distance, index = tree.query(np.mod(query, size), k=k, workers=workers)
    shape = x.shape + (k,)
    return distance.reshape(shape).astype(np.float32), index.reshape(shape)


def edge_distance(points, x, y, index, size=1.0):
    here = np.stack([x, y], -1)

    def delta(target):
        d = points[target] - here
        return d - size * np.round(d / size)

    first = delta(index[..., 0])
    nearest = np.full(x.shape, np.inf, np.float32)
    for other in range(1, index.shape[-1]):
        second = delta(index[..., other])
        axis = second - first
        length = np.maximum(np.hypot(axis[..., 0], axis[..., 1]), 1e-9)
        middle = (first + second) / 2
        nearest = np.minimum(nearest, (middle[..., 0] * axis[..., 0] + middle[..., 1] * axis[..., 1]) / length)
    return nearest


def normal_from_height(height, texel):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * texel)
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * texel)
    return pack_normal(-dx, dy)


def pack_normal(x, y):
    z = np.ones_like(x)
    length = np.sqrt(x * x + y * y + 1)
    return np.dstack([x / length, y / length, z / length]).astype(np.float32)


def slopes(normal):
    z = np.maximum(normal[..., 2], 0.08)
    return normal[..., 0] / z, normal[..., 1] / z


def decode_normal(image):
    vector = image.astype(np.float32) / 127.5 - 1
    vector[..., 2] = np.sqrt(np.clip(1 - vector[..., 0] ** 2 - vector[..., 1] ** 2, 0.0004, 1))
    return vector / np.linalg.norm(vector, axis=2, keepdims=True)


def encode_normal(normal):
    return np.clip(np.round((normal * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8)


def height_from_normal(normal, texel=1.0):
    sx, sy = slopes(normal)
    gx, gy = -sx, sy
    size = normal.shape[:2]
    fx = np.fft.rfftfreq(size[1])[None] * 2 * np.pi
    fy = np.fft.fftfreq(size[0])[:, None] * 2 * np.pi
    denominator = fx ** 2 + fy ** 2
    denominator[0, 0] = 1
    spectrum = (-1j * fx * np.fft.rfft2(gx) - 1j * fy * np.fft.rfft2(gy)) / denominator
    spectrum[0, 0] = 0
    return (np.fft.irfft2(spectrum, s=size) * texel).astype(np.float32)


def occlusion(height, texel, radii=(4, 12, 36), strength=1.0):
    total = np.zeros_like(height)
    for radius in radii:
        total += np.clip((blur(height, radius) - height) / (radius * texel), -0.2, 1.5)
    return np.clip(1 - strength * np.clip(total / len(radii), 0, 1), 0, 1)


def random_phase(source, size, seed):
    height, width, channels = source.shape
    mean = source.reshape(-1, channels).mean(0)
    window = np.outer(edge_window(height), edge_window(width)).astype(np.float32)[..., None]
    centred = (source - mean) * window
    centred *= np.sqrt(size * size / (window ** 2).sum())
    canvas = np.zeros((size, size, channels), np.float32)
    canvas[:height, :width] = centred
    white = np.fft.rfft2(rng(seed).standard_normal((size, size)))
    phase = white / np.maximum(np.abs(white), 1e-9)
    out = np.empty_like(canvas)
    for channel in range(channels):
        out[..., channel] = np.fft.irfft2(np.fft.rfft2(canvas[..., channel]) * phase, s=(size, size)) + mean[channel]
    return out


def edge_window(length, fraction=0.12):
    ramp = max(1, int(length * fraction))
    window = np.ones(length, np.float32)
    fade = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, ramp))
    window[:ramp], window[-ramp:] = fade, fade[::-1]
    return window
