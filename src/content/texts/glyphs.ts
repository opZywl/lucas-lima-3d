import * as THREE from 'three/webgpu'
import { assetUrl } from '../../core/assets'
import type { Rest } from '../surface/survey'
import { distances } from './edt'
import { Shelf } from './shelf'

export interface Glyph {
  left: number
  top: number
  width: number
  height: number
  advance: number
  u0: number
  v0: number
  u1: number
  v1: number
}

const EM = 128
const PAD = 16
const WIDTH = 2048
const HEIGHT = 1024
const FACE = 'World Grotesk'
const STACK = `"${FACE}", "Space Grotesk", system-ui, sans-serif`

export const SPREAD = (2 * PAD) / EM

export async function loadFace() {
  if (![...document.fonts].some((face) => face.family.replace(/"/g, '') === FACE)) {
    const face = new FontFace(FACE, `url(${assetUrl('fonts/space-grotesk.woff2')})`, { weight: '300 700' })
    document.fonts.add(face)
  }
  await document.fonts.load(`700 40px "${FACE}"`).catch(() => null)
}

export class Glyphs {
  readonly texture: THREE.DataTexture
  #data = new Uint8Array(WIDTH * HEIGHT)
  #shelf = new Shelf(WIDTH, HEIGHT)
  #pen: CanvasRenderingContext2D
  #known = new Map<string, Glyph>()
  #pairs = new Map<string, number>()

  static async create() {
    await loadFace()
    return new Glyphs()
  }

  private constructor() {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = EM * 2 + PAD * 2
    this.#pen = canvas.getContext('2d', { willReadFrequently: true })!
    this.#pen.font = `700 ${EM}px ${STACK}`
    this.#pen.fontKerning = 'normal'
    this.texture = new THREE.DataTexture(this.#data, WIDTH, HEIGHT, THREE.RedFormat, THREE.UnsignedByteType)
    this.texture.colorSpace = THREE.NoColorSpace
    this.texture.minFilter = THREE.LinearMipmapLinearFilter
    this.texture.magFilter = THREE.LinearFilter
    this.texture.generateMipmaps = true
    this.texture.anisotropy = 8
    this.texture.needsUpdate = true
  }

  get(char: string): Glyph {
    return this.#known.get(char) ?? this.#make(char)
  }

  kern(a: string, b: string) {
    const pair = a + b
    let value = this.#pairs.get(pair)
    if (value === undefined) {
      const pen = this.#pen
      value = (pen.measureText(pair).width - pen.measureText(a).width - pen.measureText(b).width) / EM
      this.#pairs.set(pair, value)
    }
    return value
  }

  measure = (text: string) => {
    let width = 0
    let last = ''
    for (const char of text) {
      width += this.get(char).advance + (last ? this.kern(last, char) : 0)
      last = char
    }
    return width
  }

  async prepare(texts: Iterable<string>, rest: Rest) {
    const chars = new Set<string>()
    for (const text of texts) for (const char of text) if (!this.#known.has(char)) chars.add(char)
    for (const char of chars) {
      this.get(char)
      const pause = rest()
      if (pause) await pause
    }
  }

  #make(char: string): Glyph {
    const pen = this.#pen
    const m = pen.measureText(char)
    const left = Math.ceil(m.actualBoundingBoxLeft)
    const ascent = Math.ceil(m.actualBoundingBoxAscent)
    const width = Math.max(0, left + Math.ceil(m.actualBoundingBoxRight))
    const height = Math.max(0, ascent + Math.ceil(m.actualBoundingBoxDescent))
    const glyph: Glyph = { left: -(left + PAD) / EM, top: (ascent + PAD) / EM, width: 0, height: 0, advance: m.width / EM, u0: 0, v0: 0, u1: 0, v1: 0 }
    this.#known.set(char, glyph)
    if (!width || !height || !char.trim()) return glyph
    const w = width + PAD * 2
    const h = height + PAD * 2
    const spot = this.#shelf.take(w, h)
    if (!spot) return glyph
    pen.clearRect(0, 0, w + 4, h + 4)
    pen.fillStyle = '#fff'
    pen.fillText(char, PAD + left, PAD + ascent)
    const field = distances(pen.getImageData(0, 0, w, h).data, 4, 3, w, h, PAD)
    for (let row = 0; row < h; row++) this.#data.set(field.subarray(row * w, row * w + w), (spot[1] + row) * WIDTH + spot[0])
    glyph.width = w / EM
    glyph.height = h / EM
    glyph.u0 = spot[0] / WIDTH
    glyph.v0 = spot[1] / HEIGHT
    glyph.u1 = (spot[0] + w) / WIDTH
    glyph.v1 = (spot[1] + h) / HEIGHT
    this.texture.needsUpdate = true
    return glyph
  }

  get fill() {
    return this.#shelf.used / HEIGHT
  }

  dispose() {
    this.texture.dispose()
  }
}
