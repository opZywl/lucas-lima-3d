import { clamp, damp, lerp } from '../../wings/math.ts'
import type { Cast } from '../pack.ts'
import type { Ground } from '../shove.ts'
import { Quad, type Build } from './quad.ts'

const HIPS = 0
const CHEST = 1
const ROLL = 2
const BEND = 3
const FLEX = 4
const LEAN = 6
const FRONT = 7
const BACK = 8
const FLOOR = 9
const TILT = 10
const STEPS = [0.2, 0.28, -0.03, -0.09]
const AHEAD = 0.2
const TIGHT = 0.965
const kept = new Float32Array(6)
const v = new Float32Array(3)

export class Runner extends Quad {
  readonly floor: Ground
  readonly #hips: number
  readonly #spine: number
  readonly #chest: number
  readonly #span: number
  readonly #ahead: { x: number; z: number }
  readonly #limbs: { top: number; long: number; ankle: number }[]
  #free = false

  constructor(cast: Cast, build: Build, floor: Ground, steps = floor) {
    const ahead = { x: 0, z: 0 }
    super(cast, build, (x, z) => floor(x + ahead.x, z + ahead.z), steps)
    this.#ahead = ahead
    this.floor = floor
    const { bones } = this
    this.#hips = bones.at('hips')
    this.#spine = bones.at('spine')
    this.#chest = bones.at('chest')
    const { joint } = bones
    this.#span = joint[this.#hips * 3 + 2] - joint[this.#chest * 3 + 2]
    const far = (a: number, b: number) => Math.hypot(joint[a * 3] - joint[b * 3], joint[a * 3 + 1] - joint[b * 3 + 1], joint[a * 3 + 2] - joint[b * 3 + 2])
    this.#limbs = build.legs.map((names) => {
      const [a, b, c] = names.map((name) => bones.at(name))
      return { top: a, long: (far(a, b) + far(b, c)) * TIGHT, ankle: joint[c * 3 + 1] }
    })
  }

  place(x: number, z: number, yaw: number) {
    this.#ahead.x = this.#ahead.z = 0
    super.place(x, z, yaw)
  }

  get flying() {
    return this.#free
  }

  free(on: boolean) {
    if (on === this.#free) return
    this.#free = on
    if (on) return
    const { springs, gait, x, y, z, yaw, speed } = this
    springs.set(FLOOR, y)
    springs.set(FRONT, 0)
    springs.set(BACK, 0)
    for (let i = 0; i < 2; i++) {
      kept[i * 3] = gait.x[i + 2]
      kept[i * 3 + 1] = gait.y[i + 2]
      kept[i * 3 + 2] = gait.z[i + 2]
    }
    gait.plant(x, z, yaw)
    if (speed < 3) return
    const { paces } = gait
    let a = 0
    while (a < paces.length - 2 && speed > paces[a + 1].speed) a++
    gait.duty = lerp(paces[a].duty, paces[a + 1].duty, clamp((speed - paces[a].speed) / (paces[a + 1].speed - paces[a].speed), 0, 1))
    gait.quiet = false
    gait.hurry = 1.7
    for (let i = 0; i < 4; i++) {
      if (i > 1) {
        gait.x[i] = kept[i * 3 - 6]
        gait.y[i] = kept[i * 3 - 5]
        gait.z[i] = kept[i * 3 - 4]
      }
      const { clock } = gait
      gait.clock = clock + STEPS[i]
      gait.spring(i)
      gait.clock = clock
    }
  }

  trunk(dt: number) {
    if (!this.#free) {
      this.#ahead.x = this.vx * AHEAD
      this.#ahead.z = this.vz * AHEAD
      this.gait.hurry += (1 - this.gait.hurry) * damp(3, dt)
      return super.trunk(dt)
    }
    const { springs, bones, stiff } = this
    const quick = Math.max(12, stiff)
    const hips = springs.pull(HIPS, this.hips, quick, 1, dt)
    const chest = springs.pull(CHEST, this.chest, quick, 1, dt)
    const roll = springs.pull(ROLL, this.roll, quick, 1, dt)
    const bend = springs.pull(BEND, this.bend, quick, 1, dt)
    const flex = springs.pull(FLEX, this.flex, 16, 1, dt)
    const lean = springs.pull(LEAN, this.lean, quick, 1, dt)
    const tilt = springs.pull(TILT, this.tilt, 18, 1, dt)
    this.spin *= 1 - damp(6, dt)
    const o = this.#hips * 3
    bones.lift[o] = 0
    bones.lift[o + 1] = hips
    bones.lift[o + 2] = lean
    bones.spin(this.#hips, -bend * 0.4, Math.atan2(chest - hips, this.#span) + tilt - flex, roll)
    bones.spin(this.#spine, bend * 0.5, flex, -roll * 0.3)
    bones.spin(this.#chest, bend * 0.5, flex, -roll * 0.4)
    bones.swell[this.#chest] = 1 + this.breath
    bones.follow(this.#hips)
    bones.follow(this.#spine)
    bones.follow(this.#chest)
  }

  legs(dt: number) {
    const { bones, gait } = this
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    for (let i = 0; i < 4; i++) {
      const { top, long, ankle } = this.#limbs[i]
      const j = top * 3
      bones.carry(bones.parent[top], bones.joint[j], bones.joint[j + 1], bones.joint[j + 2], v)
      const hx = this.x + v[0] * c + v[2] * s
      const hy = this.y + v[1]
      const hz = this.z - v[0] * s + v[2] * c
      const ex = gait.x[i] - hx
      const ey = gait.y[i] + ankle - hy
      const ez = gait.z[i] - hz
      const far = Math.hypot(ex, ey, ez)
      if (far <= long) continue
      if (!gait.air[i]) {
        if (!this.#free && this.speed > 2.5 && ex * this.vx + ez * this.vz < 0) gait.spring(i)
        continue
      }
      const k = long / far
      gait.x[i] = hx + ex * k
      gait.y[i] = hy + ey * k - ankle
      gait.z[i] = hz + ez * k
    }
    super.legs(dt)
  }
}
