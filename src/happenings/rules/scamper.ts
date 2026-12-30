import { clamp, damp } from '../ease.ts'
import type { Spot3 } from '../reach.ts'

const SIDES = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6]
const THINK = 0.13
const NEAR = 2.4
const FAR = 5.2
const STARTLE = 0.5
const TIRED = 6.5
const FAST = 10.5
const SLOW = 4.6
const STRIDE = 8.6

export type Floor = (x: number, z: number) => number

export class Scamper {
  readonly at: Spot3 = { x: 0, y: 0, z: 0 }
  yaw = 0
  age = 0
  pace = 0
  phase = 0
  #turn = 0
  #think = 0

  start({ x, y, z }: Spot3, from: { x: number; z: number }) {
    Object.assign(this.at, { x, y, z })
    this.yaw = this.#turn = Math.atan2(x - from.x, z - from.z)
    this.age = this.pace = this.phase = this.#think = 0
  }

  get startled() {
    return this.age < STARTLE
  }

  get hop() {
    return this.startled ? Math.sin((this.age / STARTLE) * Math.PI) * 2.4 : Math.abs(Math.sin(this.phase))
  }

  step(dt: number, car: { x: number; z: number }, floor: Floor) {
    this.age += dt
    if (this.startled) return false
    const { at } = this
    this.#think -= dt
    if (this.#think <= 0) {
      this.#think = THINK
      const flee = Math.atan2(at.x - car.x, at.z - car.z)
      let best = -Infinity
      for (const side of SIDES) {
        const angle = this.yaw + side
        const worth = Math.cos(angle - flee) - Math.abs(side) * 0.22
        if (worth <= best) continue
        const s = Math.sin(angle)
        const c = Math.cos(angle)
        if (Number.isNaN(floor(at.x + s * NEAR, at.z + c * NEAR)) || Number.isNaN(floor(at.x + s * FAR, at.z + c * FAR))) continue
        best = worth
        this.#turn = angle
      }
      if (best === -Infinity) this.#turn = this.yaw + Math.PI * 0.7
    }
    this.yaw = damp(this.yaw, this.#turn, 9, dt)
    this.pace = damp(this.pace, this.age > TIRED ? SLOW : FAST, 5, dt)
    at.x += Math.sin(this.yaw) * this.pace * dt
    at.z += Math.cos(this.yaw) * this.pace * dt
    const y = floor(at.x, at.z)
    if (!Number.isNaN(y)) at.y = damp(at.y, y, 14, dt)
    const before = Math.floor(this.phase / Math.PI)
    this.phase += STRIDE * clamp(this.pace / FAST, 0.6, 1) * dt
    return Math.floor(this.phase / Math.PI) > before
  }
}
