import type { Vec } from '../physics/math.ts'
import { inside, outside, type Pose } from './pose.ts'

export type Free = (from: Vec, to: Vec) => number

const TURN = Math.PI * 2
const SIDES = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]
const WIDE = 0.7
const BETTER = 0.15
const LEAST = 1.3
const MOST = 2.7
const PER_TURN = 0.62
const TIGHT = 0.34
const GAP = 0.05
const AHEAD = 0.12
const CRANE = 4.6
const NARROW = 0.3

const wrap = (angle: number) => angle - TURN * Math.round(angle / TURN)
const soft = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10))
const near = (from: number, to: number, ease: number, dt: number) => to + (from - to) * Math.exp(-ease * dt)
const blank = (): Vec => ({ x: 0, y: 0, z: 0 })

export class Orbit {
  age = 1
  seconds = 0
  fov = 50
  sweep = 0
  #fresh = false
  #reach = 1
  #eye = blank()
  #look = blank()
  #toEye = blank()
  #toLook = blank()
  #soonEye = blank()
  #soonLook = blank()

  get live() {
    return this.#fresh || this.age < this.seconds
  }

  begin(pose: Pose, eye: Vec, look: Vec, fov: number) {
    inside(pose, eye.x, eye.y, eye.z, this.#eye)
    inside(pose, look.x, look.y, look.z, this.#look)
    this.fov = fov
    this.age = 0
    this.seconds = MOST
    this.#reach = 1
    this.#fresh = true
  }

  end() {
    this.#fresh = false
    this.seconds = 0
  }

  #put(pose: Pose, k: number, sweep: number, eye: Vec, look: Vec) {
    const from = this.#eye
    const aim = this.#look
    const to = this.#toEye
    const goal = this.#toLook
    const start = Math.atan2(from.x - aim.x, from.z - aim.z)
    const flat = Math.hypot(from.x - aim.x, from.z - aim.z)
    const over = (Math.sin(Math.PI * k) * Math.min(Math.PI, Math.abs(sweep))) / Math.PI
    const far = (flat + (Math.hypot(to.x - goal.x, to.z - goal.z) - flat) * k) * (1 - NARROW * over)
    const high = from.y - aim.y + (to.y - goal.y - from.y + aim.y) * k + CRANE * over
    const turn = start + sweep * k
    const x = aim.x + (goal.x - aim.x) * k
    const y = aim.y + (goal.y - aim.y) * k
    const z = aim.z + (goal.z - aim.z) * k
    outside(pose, x + Math.sin(turn) * far, y + high, z + Math.cos(turn) * far, eye)
    outside(pose, x, y, z, look)
  }

  #clear(pose: Pose, sweep: number, free: Free) {
    let least = 1
    for (const k of SIDES) {
      this.#put(pose, k, sweep, this.#soonEye, this.#soonLook)
      least = Math.min(least, free(this.#soonLook, this.#soonEye))
    }
    return least
  }

  mix(pose: Pose, eye: Vec, look: Vec, dt: number, free: Free) {
    inside(pose, eye.x, eye.y, eye.z, this.#toEye)
    inside(pose, look.x, look.y, look.z, this.#toLook)
    const from = Math.atan2(this.#eye.x - this.#look.x, this.#eye.z - this.#look.z)
    const to = Math.atan2(this.#toEye.x - this.#toLook.x, this.#toEye.z - this.#toLook.z)
    if (this.#fresh) {
      this.#fresh = false
      this.sweep = wrap(to - from)
      const other = this.sweep - Math.sign(this.sweep || 1) * TURN
      if (Math.abs(this.sweep) > WIDE && this.#clear(pose, other, free) > this.#clear(pose, this.sweep, free) + BETTER) this.sweep = other
      this.seconds = Math.min(MOST, LEAST + Math.abs(this.sweep) * PER_TURN * 0.7)
    } else {
      this.age += dt
      this.sweep += wrap(to - from - this.sweep)
    }
    const k = soft(this.age / this.seconds)
    if (k >= 1) return 1
    this.#put(pose, soft(this.age / this.seconds + AHEAD), this.sweep, this.#soonEye, this.#soonLook)
    this.#put(pose, k, this.sweep, eye, look)
    const open = Math.min(free(look, eye), free(this.#soonLook, this.#soonEye))
    const want = open < 1 ? Math.max(TIGHT, open - GAP) : 1
    this.#reach = near(this.#reach, want, want < this.#reach ? 15 : 2.6, dt)
    const reach = this.#reach + (1 - this.#reach) * soft((k - 0.7) / 0.3)
    eye.x = look.x + (eye.x - look.x) * reach
    eye.y = look.y + (eye.y - look.y) * reach
    eye.z = look.z + (eye.z - look.z) * reach
    return k
  }
}
