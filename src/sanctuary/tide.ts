import { PACE } from '../physics/pace.ts'
import type { Giant } from './giant.ts'
import { CENTRE, clamp, damp, smooth, type Plan } from './plan.ts'

const PERIOD = 20
const BURST = 3.4
const TALL = 9.5
const push = { x: 0, y: 0, z: 0 }

export interface Basket {
  x: number
  z: number
  vx: number
  vz: number
  spin: number
  turn: number
  sunk: number
  home: [number, number]
}

export type TideCue = (cue: 'warm' | 'burst' | 'wave' | 'lifted' | 'feed', index: number, x: number, z: number) => void

export class Tide {
  readonly geysers = new Float32Array(3)
  readonly baskets: Basket[]
  time = 0
  cue: TideCue = () => {}
  #plan: Pick<Plan, 'geysers' | 'pools' | 'isle'>
  #passed = [false, false]
  #warm = [false, false, false]
  #lifting = -1
  #dives: [number, number][]

  constructor(plan: Pick<Plan, 'geysers' | 'pools' | 'isle' | 'baskets'>, dives: [number, number][]) {
    this.#plan = plan
    this.#dives = dives
    this.baskets = plan.baskets.map(([deg, r]) => {
      const a = (deg * Math.PI) / 180
      const home: [number, number] = [Math.cos(a) * (r - 7), Math.sin(a) * (r - 7)]
      return { x: home[0], z: home[1], vx: 0, vz: 0, spin: 0, turn: deg, sunk: 0, home }
    })
  }

  #height(i: number) {
    const t = (this.time + i * (PERIOD / 3)) % PERIOD
    if (t < PERIOD - BURST - 1.6) return 0
    const k = t - (PERIOD - BURST - 1.6)
    if (k < 1.6) return 0.5 * smooth(0, 1.6, k) * (0.7 + 0.3 * Math.sin(k * 14))
    const b = (k - 1.6) / BURST
    return TALL * smooth(0, 0.16, b) * (1 - smooth(0.62, 1, b)) * (0.94 + 0.06 * Math.sin(k * 21)) + 0.5 * (1 - b)
  }

  step(dt: number, giant: Giant, body: any, afloat: boolean, live: boolean) {
    this.time += dt
    const { geysers } = this.#plan
    const at = body.translation()
    const x = at.x - CENTRE.x
    const z = at.z - CENTRE.z
    for (let i = 0; i < 3; i++) {
      const before = this.geysers[i]
      const now = this.#height(i)
      this.geysers[i] = now
      if (!live) continue
      if (now > 0.05 && !this.#warm[i]) {
        this.#warm[i] = true
        this.cue('warm', i, geysers[i][0], geysers[i][1])
      }
      if (now > 2 && before <= 2) this.cue('burst', i, geysers[i][0], geysers[i][1])
      if (now < 0.05) this.#warm[i] = false
      if (now < 1) continue
      const dx = x - geysers[i][0]
      const dz = z - geysers[i][1]
      const off = Math.hypot(dx, dz)
      if (off > 3.1 || at.y > now + 1.4) continue
      const v = body.linvel()
      const want = clamp((now + 0.6 - at.y) * 3.2, 0, 12.5) / PACE
      push.x = v.x - dx * 0.5 * dt * PACE
      push.y = v.y + Math.max(0, want - v.y) * damp(14, dt)
      push.z = v.z - dz * 0.5 * dt * PACE
      body.setLinvel(push, true)
      if (this.#lifting !== i) {
        this.#lifting = i
        this.cue('lifted', i, geysers[i][0], geysers[i][1])
      }
    }
    if (this.#lifting >= 0 && this.geysers[this.#lifting] < 0.6) this.#lifting = -1
    const far = Math.hypot(x, z)
    giant.rings.forEach((ring, i) => {
      if (!ring.live) {
        this.#passed[i] = false
        return
      }
      if (this.#passed[i] || ring.radius < far || far < 40) return
      this.#passed[i] = true
      if (far - ring.radius < -6 || at.y > 5) return
      const mass = body.mass()
      const force = clamp(ring.tall * (1.15 - 0.6 * (far / ring.reach)), 0, 2.4)
      const v = body.linvel()
      const inward = -(v.x * x + v.z * z) / far
      const outward = (force * 2.6 + Math.max(0, inward) * 0.5 * Math.min(1, force)) / PACE
      push.x = (x / far) * outward * mass
      push.y = afloat ? 0 : ((force * 0.6) / PACE) * mass
      push.z = (z / far) * outward * mass
      body.applyImpulse(push, true)
      this.cue('wave', i, at.x, at.z)
    })
  }

  drift(dt: number, x: number, y: number, z: number, vx: number, vz: number) {
    const { geysers, pools, isle } = this.#plan
    this.baskets.forEach((basket, index) => {
      if (basket.sunk > 0) {
        basket.sunk -= dt
        if (basket.sunk <= 0) {
          basket.x = basket.home[0]
          basket.z = basket.home[1]
          basket.vx = basket.vz = 0
        }
        return
      }
      const dx = basket.x - x
      const dz = basket.z - z
      const off = Math.hypot(dx, dz)
      if (off < 2.5 && y < 2.4) {
        const k = (2.5 - off) / Math.max(off, 0.01)
        basket.x += dx * k
        basket.z += dz * k
        const along = (vx * dx + vz * dz) / Math.max(off, 0.01)
        if (along > 0) {
          basket.vx += (dx / Math.max(off, 0.01)) * along * 0.7 - basket.vx * 0.4
          basket.vz += (dz / Math.max(off, 0.01)) * along * 0.7 - basket.vz * 0.4
        }
        basket.spin += (vx * dz - vz * dx) * 0.02
      }
      const slow = Math.exp(-dt * 0.55)
      basket.vx *= slow
      basket.vz *= slow
      basket.spin *= Math.exp(-dt * 0.8)
      basket.turn += basket.spin * dt
      basket.x += basket.vx * dt
      basket.z += basket.vz * dt
      const keep = (cx: number, cz: number, r: number) => {
        const ex = basket.x - cx
        const ez = basket.z - cz
        const e = Math.hypot(ex, ez) || 1
        if (e >= r) return
        basket.x = cx + (ex / e) * r
        basket.z = cz + (ez / e) * r
        const into = (basket.vx * ex + basket.vz * ez) / e
        if (into < 0) {
          basket.vx -= (ex / e) * into * 1.6
          basket.vz -= (ez / e) * into * 1.6
        }
      }
      for (const [deg, r, size] of pools) keep(Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r, size + 2.2)
      keep(Math.cos((isle[0] * Math.PI) / 180) * isle[1], Math.sin((isle[0] * Math.PI) / 180) * isle[1], isle[2] + 1.5)
      for (const [gx, gz] of geysers) keep(gx, gz, 1.4)
      const r = Math.hypot(basket.x, basket.z)
      const a = (Math.atan2(basket.z, basket.x) * 180) / Math.PI
      const edge = a > 44 && a < 165 ? 20.5 : 32.6
      if (r > edge) {
        const nx = basket.x / r
        const nz = basket.z / r
        basket.x = nx * edge
        basket.z = nz * edge
        const out = basket.vx * nx + basket.vz * nz
        if (out > 0) {
          basket.vx -= nx * out * 1.5
          basket.vz -= nz * out * 1.5
        }
      }
      this.#dives.forEach(([ax, az], nest) => {
        if (basket.sunk <= 0 && Math.hypot(basket.x - ax, basket.z - az) < 4.6) {
          basket.sunk = 26
          this.cue('feed', nest, basket.x, basket.z)
        }
      })
    })
  }
}
