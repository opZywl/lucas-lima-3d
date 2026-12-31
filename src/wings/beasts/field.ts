import type { Assets } from '../../core/assets.ts'
import { rest } from '../../core/rest.ts'
import type { Ground } from '../../types.ts'
import { inflate } from '../draw/packs.ts'

export const CELL = 4
export const WIDE = 552
export const HALF = (WIDE * CELL) / 2
export const LAYERS = 40
export const LOW_CELL = 2
export const LOW_WIDE = 512
export const LOW_HALF = 512
export const LOW_STEP = 0.25
const FAR = 1e4
const ROOF = LAYERS * CELL - 4
const SKY = 220

type Floor = Pick<Ground, 'height' | 'water'>

export class Field {
  readonly low: Uint32Array
  readonly high: Uint8Array
  readonly roof: Uint8Array
  readonly rest: Uint8Array
  tower: ((x: number, z: number) => number) | null = null
  #ground: Floor

  static async open(assets: Pick<Assets, 'binary'>, ground: Floor) {
    const raw = await inflate(await assets.binary('sky/zoo.air.bin'))
    await rest()
    return new Field(raw, ground)
  }

  constructor(raw: Uint8Array, ground: Floor) {
    const cells = WIDE * WIDE
    this.#ground = ground
    this.low = new Uint32Array(cells)
    this.high = raw.slice(cells * 4, cells * 5)
    for (let i = 0; i < cells; i++) this.low[i] = (raw[i] | (raw[i + cells] << 8) | (raw[i + cells * 2] << 16) | (raw[i + cells * 3] << 24)) >>> 0
    this.roof = raw.slice(cells * 5, cells * 5 + LOW_WIDE * LOW_WIDE)
    this.rest = raw.slice(cells * 5 + LOW_WIDE * LOW_WIDE)
  }

  floor(x: number, z: number) {
    const land = this.#ground.height(x, z)
    return land < 0 ? 0 : land
  }

  #towers(x: number, low: number, z: number, radius: number) {
    const { tower } = this
    return !!tower && (tower(x, z) > low || tower(x + radius, z) > low || tower(x - radius, z) > low || tower(x, z + radius) > low || tower(x, z - radius) > low)
  }

  hits(x: number, y: number, z: number, radius: number, above = radius) {
    if (y - above < this.floor(x, z) || (y + above > ROOF && this.#towers(x, y - above, z, radius))) return true
    const i0 = Math.max(0, Math.floor((x - radius + HALF) / CELL))
    const i1 = Math.min(WIDE - 1, Math.floor((x + radius + HALF) / CELL))
    const j0 = Math.max(0, Math.floor((z - radius + HALF) / CELL))
    const j1 = Math.min(WIDE - 1, Math.floor((z + radius + HALF) / CELL))
    const k0 = Math.max(0, Math.floor((y - above) / CELL))
    const k1 = Math.min(LAYERS - 1, Math.floor((y + above) / CELL))
    if (k0 > k1) return false
    const low = k0 > 31 ? 0 : ((k1 > 30 ? 0xffffffff : (1 << (k1 + 1)) - 1) & ~((1 << k0) - 1)) >>> 0
    const high = k1 < 32 ? 0 : ((1 << (k1 - 31)) - 1) & ~((1 << Math.max(0, k0 - 32)) - 1)
    for (let j = j0; j <= j1; j++) {
      const dz = Math.max(0, j * CELL - HALF - z, z - (j + 1) * CELL + HALF)
      for (let i = i0; i <= i1; i++) {
        const at = j * WIDE + i
        if (!(this.low[at] & low) && !(this.high[at] & high)) continue
        const dx = Math.max(0, i * CELL - HALF - x, x - (i + 1) * CELL + HALF)
        if (dx * dx + dz * dz < radius * radius) return true
      }
    }
    return false
  }

  cover(x: number, z: number, radius: number) {
    const i0 = Math.floor((x - radius + LOW_HALF) / LOW_CELL)
    const i1 = Math.floor((x + radius + LOW_HALF) / LOW_CELL)
    const j0 = Math.floor((z - radius + LOW_HALF) / LOW_CELL)
    const j1 = Math.floor((z + radius + LOW_HALF) / LOW_CELL)
    let most = 0
    if (i0 < 0 || j0 < 0 || i1 >= LOW_WIDE || j1 >= LOW_WIDE) return this.hits(x, 6, z, radius, 5) ? FAR : 0
    for (let j = j0; j <= j1; j++) {
      const dz = Math.max(0, j * LOW_CELL - LOW_HALF - z, z - (j + 1) * LOW_CELL + LOW_HALF)
      for (let i = i0; i <= i1; i++) {
        const value = this.roof[j * LOW_WIDE + i]
        if (value <= most) continue
        const dx = Math.max(0, i * LOW_CELL - LOW_HALF - x, x - (i + 1) * LOW_CELL + LOW_HALF)
        if (dx * dx + dz * dz < radius * radius) most = value
      }
    }
    return most === 255 ? FAR : most * LOW_STEP
  }

  shuts(x: number, y: number, z: number) {
    return this.hits(x, y, z, 0.3, 0.3) && y - this.floor(x, z) < this.cover(x, z, 0.3)
  }

  open(x: number, y: number, z: number, tx: number, ty: number, tz: number, stride = CELL) {
    const n = Math.floor(Math.hypot(tx - x, ty - y, tz - z) / stride)
    for (let i = 2; i < n - 1; i++) {
      const t = i / n
      if (this.shuts(x + (tx - x) * t, y + (ty - y) * t, z + (tz - z) * t)) return false
    }
    return true
  }

  lowest(x: number, z: number, radius: number, room: number, from = 0) {
    let y = Math.max(this.floor(x, z) + room, from)
    while (y < SKY && this.hits(x, y, z, radius, room)) y += CELL / 2
    return y
  }
}
