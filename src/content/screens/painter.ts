import { canvasOf, penOf, type Canvas, type Pen } from '../../core/canvas'
import { Ink, type Picture, type Rect } from './ink'
import { compose } from './layouts'
import { isPaint, type Panel, type Style } from './panels'

export interface MapSource {
  image: string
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

const FACE = 'World Grotesk'
const KEPT = 8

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

const bitmap = (url: string) =>
  fetch(url)
    .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
    .then((blob) => createImageBitmap(blob))
    .catch(() => null)

export class Painter {
  readonly #setup: Setup
  readonly #near: Canvas
  readonly #far: Canvas
  readonly #pictures = new Map<string, Promise<ImageBitmap | null>>()
  #map: Promise<ImageBitmap | null> | null = null
  readonly #fonts: Promise<unknown>

  constructor(setup: Setup) {
    this.#setup = setup
    this.#near = canvasOf(...setup.near)
    this.#far = canvasOf(...setup.far)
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
    const job = bitmap(url)
    this.#pictures.set(url, job)
    if (this.#pictures.size > KEPT) {
      const [oldest, old] = this.#pictures.entries().next().value!
      this.#pictures.delete(oldest)
      void old.then((image) => image?.close())
    }
    return job
  }

  #chart() {
    const { map } = this.#setup
    this.#map ??= map ? bitmap(map.image) : Promise.resolve(null)
    return this.#map
  }

  async paint(job: Job): Promise<Painted> {
    await this.#fonts
    const { panel, style, aspect, seed } = job
    const dark = style === 'led' || style === 'black'
    const [picture, map] = await Promise.all([job.picture ? this.#open(job.picture) : null, panel.kind === 'map' ? this.#chart() : null])
    const [nw, nh] = this.#setup.near
    const pen = penOf(this.#near)
    const w = 1000 * Math.sqrt(aspect)
    const h = 1000 / Math.sqrt(aspect)
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.clearRect(0, 0, nw, nh)
    pen.save()
    if (isTurned(aspect)) pen.setTransform(0, nh / w, nw / h, 0, 0, 0)
    else pen.setTransform(nw / w, 0, 0, nh / h, 0, 0)
    const frame = compose(new Ink(pen, style, w, h), panel, { picture: picture as Picture | null, map: map as Picture | null }, seed)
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
