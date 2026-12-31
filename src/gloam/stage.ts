import { wrapAngle } from '../wings/math.ts'
import type { Road } from './forest.ts'
import type { Ground } from './shove.ts'

export const ASIDE = 3.3
const BACK = 7.8
const HIGH = 3.4
const LOOKOUT = 4.8
const SPARE = 0.25

export class Stage {
  far = 0
  off = 0
  up = 0
  readonly #road: Road
  readonly #ground: Ground
  readonly #eye = { x: 0, y: 0, z: 0, yaw: 0 }
  readonly #way = { x: 0, z: 0, yaw: 0 }

  constructor(road: Road, ground: Ground) {
    this.#road = road
    this.#ground = ground
  }

  stand(s: number, dir: number) {
    const way = this.#way
    this.#road.at(s - dir * 4, way)
    const { x, z } = way
    this.#road.at(s + dir * 3, way)
    const yaw = Math.atan2(x - way.x, z - way.z)
    this.#road.at(s, way)
    this.from(way.x, way.z, yaw)
  }

  from(x: number, z: number, yaw: number) {
    this.put(x + Math.sin(yaw) * BACK, this.#ground(x, z) + HIGH, z + Math.cos(yaw) * BACK, yaw)
  }

  beside(car: { x: number; z: number }, x: number, z: number, side: number) {
    const yaw = Math.atan2(car.x - x, car.z - z)
    const own = this.#ground(car.x, car.z)
    const ex = car.x + Math.sin(yaw) * BACK + Math.cos(yaw) * ASIDE * side
    const ez = car.z + Math.cos(yaw) * BACK - Math.sin(yaw) * ASIDE * side
    const floor = this.#ground(ex, ez)
    this.put(ex, Math.max(own + LOOKOUT, floor + 0.6), ez, yaw)
    return Math.max(0, floor - own)
  }

  flank(car: { x: number; z: number }, x: number, y: number, z: number, was: 1 | -1): 1 | -1 {
    let best = Infinity
    let out = was
    for (let k = 0; k < 2; k++) {
      const side = (k ? -was : was) as 1 | -1
      const climb = this.beside(car, x, z, side)
      const pay = climb * 0.6 + (this.clear(x, y, z) ? 0 : 3) + k * 0.5
      if (pay >= best) continue
      best = pay
      out = side
    }
    return out
  }

  put(x: number, y: number, z: number, yaw: number) {
    const eye = this.#eye
    eye.x = x
    eye.y = y
    eye.z = z
    eye.yaw = yaw
  }

  aim(x: number, y: number, z: number) {
    const eye = this.#eye
    this.far = Math.hypot(x - eye.x, z - eye.z)
    this.off = wrapAngle(Math.atan2(eye.x - x, eye.z - z) - eye.yaw)
    this.up = Math.atan2(y - eye.y, this.far)
    return Math.abs(this.off)
  }

  clear(x: number, y: number, z: number) {
    const eye = this.#eye
    const far = Math.hypot(x - eye.x, z - eye.z)
    for (let d = 3; d < far - 2; d += 1.5) {
      const t = d / far
      if (eye.y + (y - eye.y) * t - this.#ground(eye.x + (x - eye.x) * t, eye.z + (z - eye.z) * t) < SPARE) return false
    }
    return true
  }
}
