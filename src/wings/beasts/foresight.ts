import { clamp, wrapAngle } from '../math.ts'
import { GAP } from './lanes.ts'
import type { Realm } from './realm.ts'

const BACK = 6.5
const EYE = 3.2
const WIDE = 0.64
const HIGH = 0.33
const LUGGAGE = 0.13
const ROAM = 2.4
const HEAP = -0.01

export class Foresight {
  x = 0
  y = 0
  z = 0
  yaw = 0
  slope = 0
  pace = 0
  #at = -1
  #step = 1
  #realm: Realm

  constructor(realm: Realm) {
    this.#realm = realm
  }

  look() {
    const { ctx, lanes, view } = this.#realm
    const { position, velocity, forward } = ctx.car
    this.pace = Math.hypot(velocity.x, velocity.z)
    this.yaw = this.pace > 3 ? Math.atan2(-velocity.x, -velocity.z) : Number.isFinite(view) ? view : Math.atan2(-forward.x, -forward.z)
    this.#at = this.pace > 3 ? lanes.locate(position.x, position.z, position.y, this.yaw) : -1
    if (this.#at >= 0) this.#step = Math.cos(lanes.yaw[this.#at] - this.yaw) > 0 ? 1 : -1
    this.at(0)
    return this.pace
  }

  after(time: number) {
    return this.#at < 0 && this.#realm.ctx.car.position.y > 1.4 ? ROAM * (1 - Math.exp(-time / ROAM)) : time
  }

  at(time: number) {
    const { ctx, lanes, view } = this.#realm
    const { position, velocity } = ctx.car
    if (this.#at < 0) {
      this.x = position.x + velocity.x * time
      this.y = position.y
      this.z = position.z + velocity.z * time
      this.yaw = this.pace > 3 ? Math.atan2(-velocity.x, -velocity.z) : view
      this.slope = 0
      return this
    }
    const want = this.#at + this.#step * ((this.pace * time) / GAP)
    const at = clamp(Math.round(want), lanes.first[this.#at], lanes.last[this.#at])
    this.yaw = wrapAngle(lanes.yaw[at] + (this.#step < 0 ? Math.PI : 0))
    const next = clamp(at + this.#step, lanes.first[this.#at], lanes.last[this.#at])
    const past = clamp(at - this.#step, lanes.first[this.#at], lanes.last[this.#at])
    this.slope = next === past ? 0 : (lanes.y[next] - lanes.y[past]) / (Math.abs(next - past) * GAP)
    const spare = Math.abs(want - at) > 0.6 ? Math.abs(want - at) * GAP : 0
    this.x = lanes.x[at] - Math.sin(this.yaw) * spare
    this.y = lanes.y[at] + 0.6
    this.z = lanes.z[at] - Math.cos(this.yaw) * spare
    return this
  }

  sees(x: number, y: number, z: number, time: number, far = 80) {
    this.at(time)
    const dx = x - this.x - Math.sin(this.yaw) * BACK
    const dz = z - this.z - Math.cos(this.yaw) * BACK
    const away = Math.hypot(dx, dz)
    if (away > far || away < 9) return 0
    const lean = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - this.yaw))
    const rise = (y - this.y - EYE) / away - this.slope
    if (lean > WIDE || rise > HIGH || rise < -0.5) return 0
    const hidden = lean < LUGGAGE && rise < HEAP ? 0.15 : 1
    return hidden * clamp(34 / away, 0.3, 1.5) * (1 - (0.55 * lean) / WIDE)
  }

  nearest(x: number, z: number, until: number) {
    let least = 1e9
    for (let t = 0; t <= until; t += 0.5) {
      this.at(t)
      least = Math.min(least, Math.hypot(this.x - x, this.z - z))
    }
    return least
  }
}
