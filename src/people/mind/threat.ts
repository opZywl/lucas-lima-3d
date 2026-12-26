import type { CarState } from '../../types.ts'
import { clamp, span, wrap } from './dice.ts'

export const HALF_WIDTH = 1.0
export const HALF_LENGTH = 2.15
export const SKIN = 0.3

export class Threat {
  x = 0
  y = 0
  z = 0
  fx = 0
  fz = -1
  vx = 0
  vz = 0
  tx = 0
  tz = -1
  speed = 0
  bend = 0
  still = 0
  wide = HALF_WIDTH
  long = HALF_LENGTH
  lateral = 0
  along = 0
  wait = 9
  #heading = 0

  update(car: CarState, dt: number) {
    const { position, velocity, forward } = car
    this.x = position.x
    this.y = position.y
    this.z = position.z
    const size = span(forward.x, forward.z)
    if (size > 0.05) {
      this.fx = forward.x / size
      this.fz = forward.z / size
    }
    this.vx = velocity.x
    this.vz = velocity.z
    this.speed = span(velocity.x, velocity.z)
    const moving = this.speed > 0.7
    this.tx = moving ? velocity.x / this.speed : this.fx
    this.tz = moving ? velocity.z / this.speed : this.fz
    const heading = Math.atan2(-this.tx, -this.tz)
    const curve = this.speed > 2 && dt > 0 ? clamp(wrap(heading - this.#heading) / dt / this.speed, -0.2, 0.2) : 0
    this.bend += (curve - this.bend) * Math.min(1, dt * 10)
    this.#heading = heading
    this.still = this.speed < 0.5 ? this.still + dt : 0
    const dot = Math.abs(this.fx * this.tx + this.fz * this.tz)
    const cross = Math.abs(this.fx * this.tz - this.fz * this.tx)
    this.wide = HALF_WIDTH * dot + HALF_LENGTH * cross
    this.long = HALF_LENGTH * dot + HALF_WIDTH * cross
  }

  aim(x: number, z: number) {
    const rx = x - this.x
    const rz = z - this.z
    const along = rx * this.tx + rz * this.tz
    const bow = 0.5 * this.bend * along * Math.abs(along)
    const most = Math.abs(along) * 0.7
    this.along = along
    this.lateral = rx * -this.tz + rz * this.tx + clamp(bow, -most, most)
    this.wait = this.speed > 0.4 ? Math.max(0, along - this.long - SKIN) / this.speed : 9
  }

  gapX = 0
  gapZ = 0

  overlap(x: number, z: number, pad: number) {
    const rx = x - this.x
    const rz = z - this.z
    const side = rx * -this.fz + rz * this.fx
    const ahead = rx * this.fx + rz * this.fz
    const wide = HALF_WIDTH + pad - Math.abs(side)
    const long = HALF_LENGTH + pad - Math.abs(ahead)
    if (wide <= 0 || long <= 0) return 0
    if (wide < long) {
      const sign = side < 0 ? -1 : 1
      this.gapX = -this.fz * sign
      this.gapZ = this.fx * sign
      return wide
    }
    const sign = ahead < 0 ? -1 : 1
    this.gapX = this.fx * sign
    this.gapZ = this.fz * sign
    return long
  }
}
