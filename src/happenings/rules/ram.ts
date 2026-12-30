import type { CarState } from '../../types'

export interface Hull {
  approach: number
  cool: number
  readonly ship: {
    readonly mode: string
    readonly rams: number
    readonly half: number
    readonly beam: number
    readonly yaw: number
    readonly y: number
    readonly vx: number
    readonly vz: number
    local(x: number, z: number, out: { x: number; z: number }): { x: number; z: number }
  }
}

export interface Push {
  x: number
  y: number
  z: number
  spin: number
  hit: boolean
}

const PACE = 2.4
const TOUCH = 3
const LEAN = 0.24
const HIT = 14
const OUT = 7.4
const UP = 5.6
const SPIN = 3.1
const SHOVE = 9

export class Ram {
  readonly #hull: Hull
  readonly #side = { x: 0, z: 0 }
  readonly #push: Push = { x: 0, y: 0, z: 0, spin: 0, hit: false }
  #rams: number
  #lean = 0

  constructor(hull: Hull) {
    this.#hull = hull
    this.#rams = hull.ship.rams
  }

  step(dt: number, { position, throttle, brake }: Pick<CarState, 'position' | 'throttle' | 'brake'>): Push | null {
    const { ship } = this.#hull
    const side = ship.local(position.x, position.z, this.#side)
    const dx = Math.abs(side.x) - ship.beam
    const dz = Math.abs(side.z) - ship.half
    const ox = Math.max(dx, 0)
    const oz = Math.max(dz, 0)
    const gap = Math.hypot(ox, oz) + Math.min(Math.max(dx, dz), 0)
    const near = gap < 14 && Math.abs(position.y - ship.y) < 7
    const beaten = ship.rams > this.#rams
    this.#rams = ship.rams
    if (!near) {
      this.#lean = 0
      return null
    }
    const wide = ship.mode === 'wreck' || dx > dz * 0.35
    const lx = wide ? Math.sign(side.x) || 1 : 0
    const lz = wide ? 0 : Math.sign(side.z) || 1
    const c = Math.cos(ship.yaw)
    const s = Math.sin(ship.yaw)
    const nx = lx * c + lz * s
    const nz = lz * c - lx * s
    const push = this.#push
    if (beaten) {
      this.#lean = 0
      push.x = ship.vx / PACE + nx * OUT
      push.y = UP
      push.z = ship.vz / PACE + nz * OUT
      push.spin = SPIN * (lx || lz)
      push.hit = true
      return push
    }
    if (gap > TOUCH || ship.mode === 'away') {
      this.#lean = Math.max(0, this.#lean - dt)
      return null
    }
    if (ship.mode === 'sail' && this.#hull.cool <= 0 && Math.max(throttle, brake) > 0.3) {
      this.#lean += dt
      if (this.#lean < LEAN) return null
      this.#lean = 0
      this.#hull.approach = HIT / Math.max(0.2, 1 - 5 * dt)
      return null
    }
    push.x = nx * SHOVE * dt
    push.y = 0
    push.z = nz * SHOVE * dt
    push.hit = false
    return push
  }
}
