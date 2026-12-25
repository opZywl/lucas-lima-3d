import * as THREE from 'three/webgpu'
import { MATTERS, sample, type Seat } from '../surface/field'
import type { Glyphs } from './glyphs'
import type { Block } from './words'

export type Align = 'left' | 'center' | 'right'

export interface Lettering {
  block: Block
  size: number
  align: Align
  seat: Seat
  ink: THREE.Color
  glow: number
  seed: number
}

export const LEADING = 1.08
const CAPITALS = 0.7
const LIFT = 0.005
const ROUGH = 0.012
const probe = new Float32Array(5)
const beside = new Float32Array(5)

export class Sheet {
  readonly #position: number[] = []
  readonly #normal: number[] = []
  readonly #uv: number[] = []
  readonly #ink: number[] = []
  readonly #place: number[] = []
  readonly #shade: number[] = []
  readonly #index: number[] = []

  get empty() {
    return !this.#index.length
  }

  add(glyphs: Glyphs, { block, size, align, seat, ink, glow, seed }: Lettering) {
    const em = size * block.scale
    const kind = MATTERS.indexOf(seat.matter) + Math.min(0.99, seed)
    const uneven = seat.relief > ROUGH
    const step = Math.max(0.045, em * 0.085)
    block.lines.forEach((line, row) => {
      const width = glyphs.measure(line) * em
      const base = ((block.lines.length - 1) / 2 - row) * LEADING * em - (CAPITALS / 2) * em
      let x = align === 'center' ? -width / 2 : align === 'right' ? -width : 0
      let last = ''
      for (const char of line) {
        const glyph = glyphs.get(char)
        if (last) x += glyphs.kern(last, char) * em
        last = char
        if (glyph.width) this.#quad(seat, glyph, x + glyph.left * em, base + (glyph.top - glyph.height) * em, em, uneven ? step : Infinity, ink, glow, kind)
        x += glyph.advance * em
      }
    })
  }

  #quad(seat: Seat, glyph: ReturnType<Glyphs['get']>, x: number, y: number, em: number, step: number, ink: THREE.Color, glow: number, kind: number) {
    const w = glyph.width * em
    const h = glyph.height * em
    const across = Math.min(14, Math.max(1, Math.ceil(w / step)))
    const down = Math.min(18, Math.max(1, Math.ceil(h / step)))
    const first = this.#position.length / 3
    const { right, up, front } = seat.axes
    const even = step === Infinity
    for (let j = 0; j <= down; j++) {
      for (let i = 0; i <= across; i++) {
        const s = i / across
        const t = j / down
        const px = x + w * s
        const py = y + h * t
        sample(seat, px, py, probe)
        const lift = (even ? seat.top : probe[0]) + LIFT
        for (let k = 0; k < 3; k++) this.#position.push(seat.origin[k] + right[k] * px + up[k] * py + front[k] * lift)
        let nx = front[0]
        let ny = front[1]
        let nz = front[2]
        if (!even) {
          const dx = this.#slope(seat, px, py, 0.03, 0)
          const dy = this.#slope(seat, px, py, 0, 0.03)
          nx -= right[0] * dx + up[0] * dy
          ny -= right[1] * dx + up[1] * dy
          nz -= right[2] * dx + up[2] * dy
        }
        const size = Math.hypot(nx, ny, nz)
        this.#normal.push(nx / size, ny / size, nz / size)
        this.#uv.push(glyph.u0 + (glyph.u1 - glyph.u0) * s, glyph.v1 + (glyph.v0 - glyph.v1) * t)
        this.#ink.push(ink.r, ink.g, ink.b, glow)
        this.#place.push(px, py, em, kind)
        this.#shade.push(probe[1], probe[2], probe[3], probe[4])
      }
    }
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        const a = first + j * (across + 1) + i
        const c = a + across + 1
        this.#index.push(a, a + 1, c + 1, a, c + 1, c)
      }
    }
  }

  #slope(seat: Seat, x: number, y: number, dx: number, dy: number) {
    sample(seat, x + dx, y + dy, beside)
    const ahead = beside[0]
    sample(seat, x - dx, y - dy, beside)
    return Math.max(-1.6, Math.min(1.6, (ahead - beside[0]) / (2 * (dx + dy))))
  }

  build() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.#position, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.#normal, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.#uv, 2))
    geometry.setAttribute('ink', new THREE.Float32BufferAttribute(this.#ink, 4))
    geometry.setAttribute('place', new THREE.Float32BufferAttribute(this.#place, 4))
    geometry.setAttribute('shade', new THREE.Float32BufferAttribute(this.#shade, 4))
    geometry.setIndex(this.#index)
    geometry.computeBoundingSphere()
    return geometry
  }
}
