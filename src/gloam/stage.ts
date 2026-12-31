import { wrapAngle } from '../wings/math.ts'
import type { Road } from './forest.ts'
import type { Ground } from './shove.ts'

const BACK = 7.8
const HIGH = 3.4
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
