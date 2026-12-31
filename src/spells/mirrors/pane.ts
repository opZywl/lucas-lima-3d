import { BIOMES, type BiomeId } from '../../types.ts'

export type Quirk = 'fat' | 'thin' | 'flip' | 'crack'

export interface PanePoint {
  at: [number, number, number]
  yaw: number
  biome: BiomeId | Quirk
  width: number
  height: number
  deep: number
}

export interface Bend {
  wide: number
  tall: number
}

const BENDS: Record<Quirk, Bend> = { fat: { wide: 1.7, tall: 0.86 }, thin: { wide: 0.5, tall: 1.1 }, flip: { wide: -1, tall: -1 }, crack: { wide: 1, tall: 1 } }
const TRUE: Bend = { wide: 1, tall: 1 }
const ROW = 4

export class Pane {
  readonly at: [number, number, number]
  readonly yaw: number
  readonly wide: number
  readonly tall: number
  readonly deep: number
  readonly biome: BiomeId | null
  readonly quirk: Quirk | null
  readonly bend: Bend
  readonly nx: number
  readonly nz: number
  readonly lift: number
  readonly turn: Float64Array

  constructor({ at, yaw, biome, width, height, deep }: PanePoint) {
    this.at = at
    this.yaw = yaw
    this.wide = width
    this.tall = height
    this.deep = deep
    this.biome = BIOMES.includes(biome as BiomeId) ? (biome as BiomeId) : null
    this.quirk = this.biome ? null : (biome as Quirk)
    this.bend = this.quirk ? BENDS[this.quirk] : TRUE
    this.nx = -Math.sin(yaw)
    this.nz = -Math.cos(yaw)
    this.lift = this.bend.tall < 0 ? height : 0
    const { nx, nz } = this
    const k = this.bend.wide
    this.turn = Float64Array.of(k * nz * nz - nx * nx, -(k + 1) * nx * nz, k * nx * nx - nz * nz)
  }

  ahead(x: number, z: number) {
    return (x - this.at[0]) * this.nx + (z - this.at[2]) * this.nz
  }

  aside(x: number, z: number) {
    return (x - this.at[0]) * this.nz - (z - this.at[2]) * this.nx
  }

  faces(x: number, y: number, z: number, reach: number, loose: number) {
    const far = this.ahead(x, z)
    return far > 0 && far < reach && Math.abs(this.aside(x, z)) < this.wide / 2 + loose && y > this.at[1] - 1 && y < this.at[1] + this.tall
  }

  spot(x: number, y: number, z: number, out: { x: number; y: number; z: number }) {
    const [ax, ay, az] = this.at
    const [a, b, d] = this.turn
    const dx = x - ax
    const dz = z - az
    out.x = ax + a * dx + b * dz
    out.y = ay + this.lift + this.bend.tall * (y - ay)
    out.z = az + b * dx + d * dz
    return out
  }

  rows(from: Float32Array, start: number, to: Float32Array, at: number, bones: number) {
    const [a, b, d] = this.turn
    const { tall } = this.bend
    for (let bone = 0; bone < bones; bone++) {
      for (let i = 0; i < ROW; i++) {
        const o = bone * ROW * 3 + i
        const x = from[start + o]
        const z = from[start + o + ROW * 2]
        to[at + o] = a * x + b * z
        to[at + o + ROW] = tall * from[start + o + ROW]
        to[at + o + ROW * 2] = b * x + d * z
      }
    }
  }
}
