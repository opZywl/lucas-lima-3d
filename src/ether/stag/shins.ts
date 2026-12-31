import { clamp } from '../../wings/math.ts'
import type { Bones } from '../bones.ts'
import type { Limb } from '../limb.ts'

const RADIUS = 1.15
const DISC = 1.05
const APART = 1.35
const REACH = RADIUS + DISC
const NEAR = 24
const SOFT = 5
const MOST = 14
const REST = 0.5

interface Spot {
  x: number
  y: number
  z: number
}

export interface Hull {
  mass(): number
  linvel(): Spot
  angvel(): Spot
  applyImpulseAtPoint(impulse: Spot, point: Spot, wake: boolean): void
}

export interface Bump {
  x: number
  y: number
  z: number
  force: number
}

export class Shins {
  readonly bump: Bump = { x: 0, y: 0, z: 0, force: 0 }
  #rest = 0
  readonly #push: Spot = { x: 0, y: 0, z: 0 }
  readonly #spot: Spot = { x: 0, y: 0, z: 0 }

  step(dt: number, bones: Bones, limbs: readonly Limb[], car: Spot, ahead: Spot, body: Hull) {
    this.#rest -= dt
    const { wp } = bones
    let struck = false
    for (let i = 0; i < limbs.length; i++) {
      const { ids } = limbs[i]
      const foot = ids[3] * 3
      const knee = ids[2] * 3
      const fx = wp[foot]
      const fz = wp[foot + 2]
      if ((fx - car.x) ** 2 + (fz - car.z) ** 2 > NEAR * NEAR) continue
      const low = wp[foot + 1] - 2.6
      const high = wp[knee + 1]
      if (car.y + 1 < low || car.y - 0.6 > high) continue
      const k = clamp((car.y - low) / Math.max(1, high - low), 0, 1)
      const lx = fx + (wp[knee] - fx) * k
      const lz = fz + (wp[knee + 2] - fz) * k
      for (let n = -1; n <= 1; n++) struck = this.#touch(car.x + ahead.x * APART * n, car.y, car.z + ahead.z * APART * n, car, lx, lz, dt, body) || struck
    }
    return struck
  }

  #touch(x: number, y: number, z: number, car: Spot, lx: number, lz: number, dt: number, body: Hull) {
    const dx = x - lx
    const dz = z - lz
    const far = Math.sqrt(dx * dx + dz * dz)
    if (far >= REACH) return false
    const nx = far > 0.05 ? dx / far : 1
    const nz = far > 0.05 ? dz / far : 0
    const v = body.linvel()
    const w = body.angvel()
    const along = (v.x + w.y * (z - car.z)) * nx + (v.z - w.y * (x - car.x)) * nz
    const wanted = Math.min(MOST, (REACH - far) * SOFT + Math.max(0, -along) * 0.3)
    const lack = wanted - along
    if (lack <= 0) return false
    const mass = body.mass()
    const push = lack * mass * 0.5 * Math.min(1, dt * 30)
    this.#push.x = nx * push
    this.#push.y = clamp(-along - 3, 0, 5) * mass * 0.1
    this.#push.z = nz * push
    this.#spot.x = x
    this.#spot.y = y
    this.#spot.z = z
    body.applyImpulseAtPoint(this.#push, this.#spot, true)
    if (this.#rest > 0 || along > -1.2) return false
    this.#rest = REST
    this.bump.x = x - nx * DISC
    this.bump.y = y
    this.bump.z = z - nz * DISC
    this.bump.force = clamp(-along / 12, 0.2, 1)
    return true
  }
}
