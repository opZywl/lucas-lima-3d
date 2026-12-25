import { Ink, type Pen, type Picture, type Rect } from './ink'
import { compose } from './layouts'
import { isPaint, type Panel, type Style } from './panels'

export interface MapSource {
  image: string
  size: number
  roads: { width: number; dirt: boolean; points: number[] }[]
}

export interface Setup {
  font: string
  near: [number, number]
  far: [number, number]
  map: MapSource | null
}

export interface Job {
  id: number
  panel: Panel
  style: Style
  aspect: number
  seed: number
  near: boolean
  far: boolean
  picture: string
}

export interface Painted {
  id: number
  near: ArrayBuffer | null
  far: ArrayBuffer | null
  frame: Rect | null
  pictured: boolean
  glare: number
}

export const isTurned = (aspect: number) => aspect < 0.8

type Sheet = OffscreenCanvas | HTMLCanvasElement

const FACE = 'World Grotesk'
const KEPT = 8

const sheetOf = (w: number, h: number): Sheet => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

const penOf = (sheet: Sheet) => sheet.getContext('2d', { willReadFrequently: true }) as Pen

const INKS: Record<Style, [number, number, number]> = { led: [0, 0, 0], black: [17, 15, 16], paper: [20, 14, 10], wood: [244, 233, 210], stain: [36, 25, 18] }

function bleed(data: Uint8ClampedArray, [r, g, b]: [number, number, number]) {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i]) continue
    data[i - 3] = r
    data[i - 2] = g
    data[i - 1] = b
  }
}

function glareOf(data: Uint8ClampedArray) {
  let sum = 0
  let count = 0
  for (let i = 0; i < data.length; i += 28) {
    const light = (data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722) / 255
    sum += light * light * light * 0.3 + light * light * 0.7
    count++
  }
  return sum / Math.max(1, count)
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

function blurred(source: Float32Array, px: number, reach: number) {
  const across = new Float32Array(source.length)
  const out = new Float32Array(source.length)
  const span = reach * 2 + 1
  for (let y = 0; y < px; y++) {
    let sum = 0
    for (let x = -reach; x <= reach; x++) sum += source[y * px + Math.min(px - 1, Math.max(0, x))]
    for (let x = 0; x < px; x++) {
      across[y * px + x] = sum / span
      sum += source[y * px + Math.min(px - 1, x + reach + 1)] - source[y * px + Math.max(0, x - reach)]
    }
  }
  for (let x = 0; x < px; x++) {
    let sum = 0
    for (let y = -reach; y <= reach; y++) sum += across[Math.min(px - 1, Math.max(0, y)) * px + x]
    for (let y = 0; y < px; y++) {
      out[y * px + x] = sum / span
      sum += across[Math.min(px - 1, y + reach + 1) * px + x] - across[Math.max(0, y - reach) * px + x]
    }
  }
  return out
}

function chartOf(image: ImageBitmap, { size, roads }: MapSource, dark: boolean): Sheet {
  const px = 1024
  const sheet = sheetOf(px, px)
  const pen = penOf(sheet)
  pen.drawImage(image, 0, 0, px, px)
  const picture = pen.getImageData(0, 0, px, px)
  const { data } = picture
  const cells = px * px
  const wet = new Float32Array(cells)
  const gray = new Float32Array(cells)
  for (let i = 0; i < cells; i++) {
    const at = i * 4
    const x = i % px
    const y = (i - x) / px
    const away = Math.hypot(x - px / 2, y - px / 2) / px
    const beyond = smooth(0.455, 0.515, away)
    const blue = Math.min(1, Math.max(0, (Math.min(data[at + 1], data[at + 2]) - data[at] - 14) / 26))
    wet[i] = Math.max(blue, beyond)
    gray[i] = data[at] * 0.3 + data[at + 1] * 0.59 + data[at + 2] * 0.11
  }
  const wide = blurred(gray, px, 9)
  const fine = blurred(gray, px, 1)
  const near = blurred(wet, px, 3)
  const far = blurred(blurred(wet, px, 13), px, 13)
  for (let i = 0; i < cells; i++) {
    const at = i * 4
    const water = smooth(0.35, 0.65, near[i])
    const shore = smooth(0.36, 0.48, near[i]) * smooth(0.66, 0.54, near[i])
    const relief = Math.max(-1, Math.min(1, (fine[i] - wide[i]) / 42))
    const pale = smooth(120, 205, gray[i]) * (1 - smooth(10, 42, Math.abs(data[at] - data[at + 2])))
    if (dark) {
      const depth = Math.max(0, (data[at + 1] + data[at + 2]) / 2 - 104) * (1 - smooth(0.9, 1, far[i]))
      const light = (30 + gray[i] * 0.5 + pale * 46) * (1 + relief * 0.75) * (1 - water)
      const line = shore * 74
      data[at] = 13 + light * 0.98 + depth * 0.1 * water + line
      data[at + 1] = 11 + light * 0.96 + depth * 0.13 * water + line
      data[at + 2] = 12 + light * 1.02 + depth * 0.17 * water + line * 1.06
      continue
    }
    const green = smooth(4, 40, data[at + 1] - Math.max(data[at], data[at + 2]) + 8) * (1 - pale)
    const tone = 1 + relief * 0.44
    const lands = [214 - green * 40 + pale * 26, 194 - green * 22 + pale * 40, 150 - green * 26 + pale * 74]
    const rings = [0.93, 0.83, 0.72].reduce((sum, level) => sum + smooth(0.02, 0.004, Math.abs(far[i] - level)), 0) * water
    const seas = [190 - rings * 74, 199 - rings * 70, 186 - rings * 64]
    for (let k = 0; k < 3; k++) {
      const base = Math.min(250, lands[k] * tone) * (1 - water) + seas[k] * water
      data[at + k] = base * (1 - shore * 0.82) + [46, 33, 24][k] * shore * 0.82
    }
  }
  pen.putImageData(picture, 0, 0)
  const scale = px / size
  pen.lineCap = pen.lineJoin = 'round'
  for (const road of roads) {
    pen.beginPath()
    for (let i = 0; i < road.points.length; i += 2) {
      const x = (road.points[i] + size / 2) * scale
      const y = (road.points[i + 1] + size / 2) * scale
      if (i) pen.lineTo(x, y)
      else pen.moveTo(x, y)
    }
    const wideness = Math.max(4.4, road.width * scale)
    pen.setLineDash([])
    pen.strokeStyle = dark ? '#0d0b0c' : 'rgba(240,230,208,0.95)'
    pen.lineWidth = wideness + 5
    pen.stroke()
    pen.setLineDash(road.dirt ? [7, 9] : [])
    pen.strokeStyle = dark ? (road.dirt ? '#b9b9c0' : '#fafafa') : '#53331f'
    pen.lineWidth = wideness * (road.dirt ? 0.5 : 0.72)
    pen.stroke()
  }
  return sheet
}

export class Painter {
  readonly #setup: Setup
  readonly #near: Sheet
  readonly #far: Sheet
  readonly #pictures = new Map<string, Promise<ImageBitmap | null>>()
  readonly #maps = new Map<boolean, Promise<Sheet | null>>()
  readonly #fonts: Promise<unknown>

  constructor(setup: Setup) {
    this.#setup = setup
    this.#near = sheetOf(...setup.near)
    this.#far = sheetOf(...setup.far)
    const holder = (typeof document === 'undefined' ? (globalThis as unknown as { fonts?: FontFaceSet }).fonts : document.fonts) ?? null
    const face = new FontFace(FACE, `url(${setup.font})`, { weight: '300 700' })
    this.#fonts = holder && ![...holder].some((known) => known.family.replace(/"/g, '') === FACE) ? face.load().then((loaded) => holder.add(loaded)).catch(() => null) : Promise.resolve()
  }

  #open(url: string) {
    const known = this.#pictures.get(url)
    if (known) {
      this.#pictures.delete(url)
      this.#pictures.set(url, known)
      return known
    }
    const job = fetch(url)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
      .then((blob) => createImageBitmap(blob))
      .catch(() => null)
    this.#pictures.set(url, job)
    if (this.#pictures.size > KEPT) {
      const [oldest, old] = this.#pictures.entries().next().value!
      this.#pictures.delete(oldest)
      void old.then((image) => image?.close())
    }
    return job
  }

  #chart(dark: boolean) {
    let job = this.#maps.get(dark)
    if (!job) {
      const { map } = this.#setup
      job = map ? this.#open(map.image).then((image) => (image ? chartOf(image, map, dark) : null)) : Promise.resolve(null)
      this.#maps.set(dark, job)
    }
    return job
  }

  async paint(job: Job): Promise<Painted> {
    await this.#fonts
    const { panel, style, aspect, seed } = job
    const dark = style === 'led' || style === 'black'
    const [picture, map] = await Promise.all([job.picture ? this.#open(job.picture) : null, panel.kind === 'map' ? this.#chart(dark) : null])
    const [nw, nh] = this.#setup.near
    const pen = penOf(this.#near)
    const w = 1000 * Math.sqrt(aspect)
    const h = 1000 / Math.sqrt(aspect)
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, nw, nh)
    pen.save()
    if (isTurned(aspect)) pen.setTransform(0, nh / w, nw / h, 0, 0, 0)
    else pen.setTransform(nw / w, 0, 0, nh / h, 0, 0)
    const frame = compose(new Ink(pen, style, w, h), panel, { picture: picture as Picture | null, map, mapSize: this.#setup.map?.size ?? 1 }, seed)
    pen.restore()
    let glare = 0
    const read = (from: Pen, width: number, height: number) => {
      const { data } = from.getImageData(0, 0, width, height)
      if (style === 'led') glare = glareOf(data)
      if (style === 'paper' || isPaint(style)) bleed(data, INKS[style])
      return data.buffer as ArrayBuffer
    }
    let far: ArrayBuffer | null = null
    if (job.far) {
      const [fw, fh] = this.#setup.far
      const small = penOf(this.#far)
      small.clearRect(0, 0, fw, fh)
      small.imageSmoothingEnabled = true
      small.imageSmoothingQuality = 'high'
      small.drawImage(this.#near, 0, 0, fw, fh)
      far = read(small, fw, fh)
    }
    const near = job.near ? read(pen, nw, nh) : null
    return { id: job.id, near, far, frame, pictured: !job.picture || !!picture, glare }
  }
}
