import { TAU } from '../mind/dice.ts'
import type { Solids } from '../mind/solids.ts'
import type { Flat, Point } from '../types.ts'

interface Claim {
  x: number
  z: number
  room: number
}

type Test = (x: number, z: number) => boolean

const CELL = 8
const GOLDEN = 2.39996
const STRIDE = 0.8
const RIM = 6
const STEEP = 0.2

export const toward = (x: number, z: number, tx: number, tz: number) => Math.atan2(x - tx, z - tz)
export const ahead = (x: number, z: number, yaw: number, far: number): Flat => [x - Math.sin(yaw) * far, z - Math.cos(yaw) * far]

export class Scout {
  readonly solids: Solids
  readonly #claims = new Map<number, Claim[]>()

  constructor(solids: Solids) {
    this.solids = solids
  }

  floor(x: number, z: number) {
    return this.solids.floor(x, z, this.solids.ground.height(x, z) + 0.3)
  }

  hold(x: number, z: number, room: number) {
    const claim = { x, z, room }
    for (let i = Math.floor((x - room) / CELL); i <= Math.floor((x + room) / CELL); i++) {
      for (let j = Math.floor((z - room) / CELL); j <= Math.floor((z + room) / CELL); j++) {
        const list = this.#claims.get(i * 4096 + j)
        if (list) list.push(claim)
        else this.#claims.set(i * 4096 + j, [claim])
      }
    }
  }

  free(x: number, z: number, room: number) {
    for (let i = Math.floor((x - room) / CELL); i <= Math.floor((x + room) / CELL); i++) {
      for (let j = Math.floor((z - room) / CELL); j <= Math.floor((z + room) / CELL); j++) {
        const list = this.#claims.get(i * 4096 + j)
        if (list) for (const one of list) if ((one.x - x) ** 2 + (one.z - z) ** 2 < (one.room + room) ** 2) return false
      }
    }
    return true
  }

  stands(x: number, z: number, room: number) {
    const { solids } = this
    const y = this.floor(x, z)
    if (solids.paved(x, z) || !solids.roomy(x, y, z, room)) return false
    for (let i = 0; i < RIM; i++) {
      const a = (i / RIM) * TAU
      const px = x + Math.sin(a) * room
      const pz = z + Math.cos(a) * room
      if (solids.paved(px, pz) || solids.wet(px, pz) > 0.12 || solids.hit(px, y, pz) || Math.abs(this.floor(px, pz) - y) > 0.12 + room * STEEP) return false
    }
    return true
  }

  search(x: number, z: number, room: number, far: number, test: Test = () => true): Flat | null {
    const count = Math.ceil(10 + far * 9)
    for (let k = 0; k < count; k++) {
      const r = far * Math.sqrt(k / count)
      const px = x + Math.sin(k * GOLDEN) * r
      const pz = z + Math.cos(k * GOLDEN) * r
      if (this.free(px, pz, room) && test(px, pz) && this.stands(px, pz, room)) return [px, pz]
    }
    return null
  }

  sees([ex, ey, ez]: Point, x: number, z: number, high = 1.2) {
    const dx = x - ex
    const dy = this.floor(x, z) + high - ey
    const dz = z - ez
    const steps = Math.ceil(Math.hypot(dx, dy, dz) / STRIDE)
    for (let i = 1; i < steps; i++) {
      const t = i / steps
      if (this.solids.inside(ex + dx * t, ey + dy * t, ez + dz * t)) return false
    }
    return true
  }
}
