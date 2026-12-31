import { mix, vec, type Quat, type Vec } from '../../physics/math.ts'
import type { Ride } from '../../physics/vehicle.ts'
import type { Haven } from './footing.ts'

const PACE = 15
const LEAST = 0.95
const MOST = 2.4
const ARCH = 2.6
const SLOPE = 0.14

export class Homeward implements Ride {
  readonly hang = true
  readonly leave = vec(0, -1.5, 0)
  readonly seconds: number
  share = 0
  #from: Vec
  #to: Haven
  #high: number
  #turn: Quat
  #goal = { x: 0, y: 0, z: 0, w: 1 }
  #age = 0

  constructor(at: Vec, turn: Quat, to: Haven) {
    this.#from = { x: at.x, y: at.y, z: at.z }
    this.#turn = { x: turn.x, y: turn.y, z: turn.z, w: turn.w }
    this.#to = { ...to }
    const far = Math.hypot(to.x - at.x, to.z - at.z)
    this.seconds = Math.min(MOST, Math.max(LEAST, far / PACE))
    this.#high = ARCH + far * SLOPE
    this.#goal.y = Math.sin(to.yaw / 2)
    this.#goal.w = Math.cos(to.yaw / 2)
    const { x, y, z, w } = this.#turn
    if (x * this.#goal.x + y * this.#goal.y + z * this.#goal.z + w * this.#goal.w >= 0) return
    this.#goal.y *= -1
    this.#goal.w *= -1
  }

  carry(real: number, position: Vec, rotation: Quat) {
    this.#age += real
    const t = Math.min(1, this.#age / this.seconds)
    const k = (this.share = t * t * (3 - 2 * t))
    const from = this.#from
    const to = this.#to
    position.x = mix(from.x, to.x, k)
    position.z = mix(from.z, to.z, k)
    position.y = mix(from.y, to.y + (to.afloat ? 0 : 0.22), k) + Math.sin(k * Math.PI) * this.#high
    const a = this.#turn
    const b = this.#goal
    const turn = Math.min(1, k * 1.4)
    const x = mix(a.x, b.x, turn)
    const y = mix(a.y, b.y, turn)
    const z = mix(a.z, b.z, turn)
    const w = mix(a.w, b.w, turn)
    const size = Math.hypot(x, y, z, w) || 1
    rotation.x = x / size
    rotation.y = y / size
    rotation.z = z / size
    rotation.w = w / size
    return t < 1
  }
}
