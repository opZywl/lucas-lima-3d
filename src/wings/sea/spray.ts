import type { Ctx } from '../../core/context'
import type { Tier } from '../../types'
import { blankShot, type Burst } from '../../weather/burst'
import type { Crowns } from '../../weather/crown'
import { FOAM, WATER, type Tone } from '../../weather/kits'
import type { Ripples } from '../../weather/ripples'
import { SHAPE } from '../../weather/shapes'
import { TAU, seeded } from '../math'
import type { Splash } from './splash'

export interface Water {
  burst: Burst
  ripples: Ripples
  crowns: Crowns
}

const SHARE: Record<Tier, number> = { low: 0.4, medium: 0.7, high: 1, ultra: 1.2 }
const FINE = 95

export class Spray implements Splash {
  readonly share: number
  time = 0
  #ctx: Ctx
  #water: () => Water | null
  #random = seeded(60203)
  #shot = blankShot()

  constructor(ctx: Ctx, water: () => Water | null) {
    this.#ctx = ctx
    this.#water = water
    this.share = SHARE[ctx.quality.tier]
  }

  near(x: number, z: number, reach: number) {
    const { position } = this.#ctx.camera
    return this.#water() !== null && Math.hypot(x - position.x, z - position.z) < reach
  }

  #aim(x: number, y: number, z: number, vx: number, vy: number, vz: number, tones: Tone[], life: number, wait: number) {
    const shot = this.#shot
    const [r, g, b] = tones[Math.floor(this.#random() * tones.length)]
    Object.assign(shot, { x, y, z, vx, vy, vz, r, g, b, life, wait })
    return shot
  }

  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait = 0) {
    if (!this.near(x, z, FINE)) return
    const shot = this.#aim(x, y, z, vx, vy, vz, WATER, life, wait)
    shot.from = size
    shot.to = size * 0.9
    shot.drag = 0.7
    shot.fall = 9.8
    shot.cell = SHAPE.drop
    shot.glow = 0
    this.#water()!.burst.bit(shot, this.time)
  }

  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait = 0) {
    const water = this.#water()
    if (!water) return
    const shot = this.#aim(x, y, z, vx, vy, vz, FOAM, life, wait)
    shot.from = size * 0.4
    shot.to = size
    shot.drag = 1.7
    shot.fall = 2.4
    shot.glow = 0.2
    water.burst.puff(shot, this.time)
  }

  crown(x: number, y: number, z: number, radius: number, height: number, life: number, wait = 0) {
    this.#water()?.crowns.add(x, y, z, radius, height, life, this.#random(), this.time + wait)
  }

  ring(x: number, y: number, z: number, from: number, to: number, life: number, wait = 0) {
    this.#water()?.ripples.add(x, y, z, from, to, life, 0.12 + to * 0.035, this.time + wait)
  }

  burst(x: number, y: number, z: number, power: number, vx = 0, vz = 0) {
    const random = this.#random
    const { share } = this
    this.crown(x, y, z, 0.55 + power * 0.62, 0.5 + power * 0.95, 0.7 + power * 0.16)
    const drops = Math.round((5 + 6 * power) * share)
    for (let i = 0; i < drops; i++) {
      const turn = (i / drops + random() * 0.06) * TAU
      const out = 1 + random() * 1.7 * power
      this.drop(x + Math.cos(turn) * 0.4 * power, y + 0.1, z + Math.sin(turn) * 0.4 * power, vx + Math.cos(turn) * out, 2.6 + random() * 3.4 * Math.sqrt(power), vz + Math.sin(turn) * out, 0.09 + random() * 0.07 * (0.7 + power * 0.4), 0.9 + power * 0.15)
    }
    const balls = Math.round((2 + 3 * power) * share)
    for (let i = 0; i < balls; i++) {
      const turn = (i / balls + random() * 0.12) * TAU
      const out = 1 + random() * 1.3 * power
      this.puff(x + Math.cos(turn) * 0.35 * power, y + 0.1, z + Math.sin(turn) * 0.35 * power, vx * 0.7 + Math.cos(turn) * out, 1.2 + random() * 1.7 * power, vz * 0.7 + Math.sin(turn) * out, 0.24 + power * 0.26 + random() * 0.16, 0.62 + power * 0.12, random() * 0.06)
    }
    for (let i = 0; i < 2; i++) this.ring(x, y, z, 0.4 + power * 0.4, 1.3 + power * (1.05 + i * 0.6), 1 + i * 0.45, i * 0.16)
  }
}
