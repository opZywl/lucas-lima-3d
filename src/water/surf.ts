import type { Texture } from 'three/webgpu'
import { ramp } from '../content/random.ts'
import { SURF_LENGTH, SURF_PERIOD, SURF_RISE, SWASH } from './waves.ts'

export interface Pixels {
  width: number
  height: number
  data: ArrayLike<number>
  flipped: boolean
}

export function pixelsOf(texture: Texture): Pixels {
  const image = texture.image as HTMLImageElement & { data?: ArrayLike<number> }
  const { width, height, data } = image
  if (data) return { width, height, data, flipped: texture.flipY }
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
  pen.drawImage(image, 0, 0)
  return { width, height, data: pen.getImageData(0, 0, width, height).data, flipped: texture.flipY }
}

const WIDE = 70

export function draw(seed: number) {
  const state = (Math.imul(seed >>> 0, 747796405) + 2891336453) >>> 0
  const word = Math.imul(((state >>> ((state >>> 28) + 4)) ^ state) >>> 0, 277803737) >>> 0
  return (((word >>> 22) ^ word) >>> 0) / 4294967296
}

function halved({ width, height, data, flipped }: Pixels) {
  const w = width >> 1
  const h = height >> 1
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const row = flipped ? height - 2 - y * 2 : y * 2
    for (let x = 0; x < w; x++) {
      const at = (row * width + x * 2) * 4
      out[y * w + x] = (data[at] + data[at + 4] + data[at + width * 4] + data[at + width * 4 + 4]) / 1020
    }
  }
  return { w, h, out }
}

export class Surf {
  readonly #shore: Pixels
  readonly #size: number
  readonly #cloud: { w: number; h: number; out: Float32Array }
  #away = 0
  #open = 0

  constructor(shore: Pixels, noise: Pixels, size: number) {
    this.#shore = shore
    this.#size = size
    this.#cloud = halved(noise)
  }

  #soft(x: number, z: number, period: number) {
    const { w, h, out } = this.#cloud
    const u = x / period
    const v = z / period
    const px = (u - Math.floor(u)) * w - 0.5
    const py = (v - Math.floor(v)) * h - 0.5
    const x0 = Math.floor(px)
    const y0 = Math.floor(py)
    const s = px - x0
    const t = py - y0
    const a = (x0 + w) % w
    const b = (x0 + 1) % w
    const c = ((y0 + h) % h) * w
    const d = ((y0 + 1) % h) * w
    return (out[c + a] * (1 - s) + out[c + b] * s) * (1 - t) + (out[d + a] * (1 - s) + out[d + b] * s) * t
  }

  #read(x: number, z: number) {
    const half = this.#size / 2
    const kx = Math.min(half - 1, Math.max(1 - half, x))
    const kz = Math.min(half - 1, Math.max(1 - half, z))
    const { width, height, data } = this.#shore
    const px = Math.min(width - 1.001, Math.max(0, (kx / this.#size + 0.5) * width - 0.5))
    const py = Math.min(height - 1.001, Math.max(0, (kz / this.#size + 0.5) * height - 0.5))
    const x0 = Math.floor(px)
    const y0 = Math.floor(py)
    const s = px - x0
    const t = py - y0
    const a = (y0 * width + x0) * 4
    const c = a + width * 4
    const wa = (1 - s) * (1 - t)
    const wb = s * (1 - t)
    const wc = (1 - s) * t
    const wd = s * t
    const near = (data[a] * wa + data[a + 4] * wb + data[c] * wc + data[c + 4] * wd) / 255
    this.#away = near * near * 120 + (x === kx && z === kz ? 0 : Math.sqrt((x - kx) * (x - kx) + (z - kz) * (z - kz)))
    this.#open = (data[a + 1] * wa + data[a + 5] * wb + data[c + 1] * wc + data[c + 5] * wd) / 255
  }

  height(x: number, z: number, time: number) {
    this.#read(x, z)
    const away = this.#away
    if (away > WIDE || this.#open < 0.004) return 0
    const wobble = this.#soft(x, z, 310) * 2.4 + this.#soft(x, z, 96) * 0.55
    const phase = away / SURF_LENGTH + time / SURF_PERIOD + wobble
    const whole = Math.floor(phase)
    const turn = phase - whole
    const swell = this.#open * ramp(70, 34, away) * ramp(1, 13, away)
    const crest = ramp(0.3, 0.5, turn) * ramp(0.98, 0.5, turn) * swell * (draw(whole + 4096) * 0.5 + 0.6)
    const swash = Math.sin((time / SURF_PERIOD + away / SURF_LENGTH) * Math.PI * 2 + x * 0.021) * SWASH * ramp(24, 0, away) * this.#open
    return crest * SURF_RISE + swash
  }
}
