import type { Puppet } from '../../life/skin/puppet.ts'
import { Extra } from '../draw/extra.ts'
import type { Stage } from '../draw/stage.ts'
import { twist } from '../draw/turn.ts'
import { TAU, clamp, damp, ease, lerp, seeded } from '../math.ts'
import { Springs } from './spring.ts'

const LEGS = ['A', 'B', 'C'] as const
const SIDES = ['R', 'L'] as const
export const FOSSA_BONES = ['body', ...LEGS.flatMap((leg) => [1, 2, 3].flatMap((i) => SIDES.map((side) => `leg${leg}${i}${side}`))), ...['arm1', 'arm2', 'fist'].flatMap((name) => SIDES.map((side) => name + side)), 'stalk1', 'stalk2', 'stalk3', 'lamp', 'jawR', 'jawL']
type Bones = Record<string, number>

export const BULK = 14
export const RIDE = 6.4
const [RAISE, REACH, OUT] = [0, 1, 2]
const [PITCH, ROLL, TWIST, STALK, LEAN, SWAY, JAWS, DIP] = [6, 7, 8, 9, 10, 11, 12, 13]
const LANTERN = 7 * 4 + 3
const CRACKS = 8 * 4 + 3
const EYES = 4 * 4 + 3

export class Arm {
  raise = 0
  reach = 0
  out = 0
}

export class Fossa {
  readonly extra = new Extra('fossa', 0)
  readonly arms = [new Arm(), new Arm()]
  readonly springs = new Springs(14)
  readonly random = seeded(7070)
  readonly lamp = new Float32Array(3)
  readonly fists = [new Float32Array(3), new Float32Array(3)]
  x = 0
  y = -60
  z = 0
  yaw = 0
  time = 0
  stride = 0
  push = 0
  stalk = 1
  aim = 0
  tip = 0
  jaws = 0
  glow = 1
  fury = 0
  quick = 4
  gloom = 0
  #bones: Bones
  #phase = 0
  #pace = 0
  #drive = 0
  #lit = 0
  #hot = 0
  #pose = (puppet: Puppet) => this.#bend(puppet)

  constructor(stage: Stage) {
    this.#bones = stage.bones('fossa', FOSSA_BONES)
    this.extra.live = true
  }

  shove(x: number, z: number, power: number) {
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    this.springs.kick(PITCH, -(x * s + z * c) * power * -0.5)
    this.springs.kick(ROLL, (x * c - z * s) * power * -0.55)
    this.springs.kick(SWAY, (x * c - z * s) * power * 1.6)
    this.springs.kick(LEAN, (x * s + z * c) * power * 1.4)
    this.fury = Math.max(this.fury, Math.min(1, power))
  }

  update(dt: number) {
    this.time += dt
    const { springs, time } = this
    this.#pace += (this.stride - this.#pace) * damp(2.4, dt)
    this.#drive += (this.push - this.#drive) * damp(2.4, dt)
    this.#phase = (this.#phase + dt * (0.35 + Math.min(1.5, Math.hypot(this.#pace, this.#drive) * 0.3)) * TAU * 0.42) % TAU
    this.fury = Math.max(0, this.fury - dt * 0.5)
    this.arms.forEach((arm, i) => {
      springs.pull(i * 3 + RAISE, arm.raise, this.quick, 0.64, dt)
      springs.pull(i * 3 + REACH, arm.reach, this.quick * 1.2, 0.6, dt)
      springs.pull(i * 3 + OUT, arm.out, this.quick, 0.66, dt)
    })
    springs.pull(PITCH, this.tip + Math.sin(time * 0.6) * 0.02, 2.1, 0.4, dt)
    springs.pull(ROLL, Math.sin(time * 0.47) * 0.025 - this.#pace * 0.006, 2, 0.4, dt)
    springs.pull(TWIST, (this.arms[0].reach - this.arms[1].reach) * 0.24 - (this.arms[0].out - this.arms[1].out) * 0.12, 3.4, 0.6, dt)
    springs.pull(STALK, this.stalk, 1.7, 0.56, dt)
    springs.pull(LEAN, Math.sin(time * 0.8) * 0.06, 2.3, 0.24, dt)
    springs.pull(SWAY, this.aim + Math.sin(time * 0.58) * 0.16, 2.1, 0.26, dt)
    springs.pull(JAWS, this.jaws, 8, 0.6, dt)
    const step = Math.min(1, Math.hypot(this.#pace, this.#drive) / 3)
    springs.pull(DIP, Math.abs(Math.sin(this.#phase)) * 0.5 * step, 7, 0.7, dt)
    this.#lit += (this.glow - this.#lit) * damp(3.4, dt)
    this.#hot += (this.fury - this.#hot) * damp(9, dt)
    const { tones } = this.extra
    const flick = 0.94 + Math.sin(time * 9.1) * 0.03 + Math.sin(time * 23.7) * 0.03
    const { gloom } = this
    tones[LANTERN] = 1 + (2.7 + gloom * 1.4) * this.#lit * flick
    tones[CRACKS] = 1 + (0.75 + Math.sin(time * 1.3) * 0.25) * lerp(0.6, 1, this.#lit) * (1 + gloom * 1.5) + this.#hot * 2.4
    tones[EYES] = 1 + 1.2 + gloom * 1.2 + this.#hot * 1.4
    this.#mark()
  }

  #mark() {
    const { springs, lamp, fists } = this
    const v = springs.at
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    const lean = lerp(-1.1, 0, v[STALK]) + v[LEAN]
    const high = 1.02 * Math.cos(lean) + 0.6 * Math.sin(lean)
    const far = 1 + Math.sin(-lean) * 0.8
    const put = (x: number, y: number, z: number, out: Float32Array) => {
      out[0] = this.x + (x * c + z * s) * BULK
      out[1] = this.y + y * BULK
      out[2] = this.z + (z * c - x * s) * BULK
    }
    put(-v[SWAY] * 1.1, 0.42 + high * 0.78, -0.42 - far, lamp)
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1
      const raise = v[i * 3 + RAISE]
      const reach = v[i * 3 + REACH]
      put(side * (0.72 + v[i * 3 + OUT] * 0.6 - reach * 0.4), Math.sin(raise * 1.05) * 1.1, -1.75 - reach * 0.4 + (1 - Math.cos(raise)) * 0.7, fists[i])
    }
  }

  settle() {
    for (const arm of this.arms) Object.assign(arm, { raise: 0, reach: 0, out: 0 })
    for (let i = 0; i < 14; i++) this.springs.set(i, 0)
    this.stalk = 0
    this.glow = 0
    this.fury = 0
    this.stride = this.push = this.aim = this.tip = this.jaws = 0
    this.#lit = this.#hot = this.#pace = this.#drive = 0
  }

  #bend(puppet: Puppet) {
    const bones = this.#bones
    const v = this.springs.at
    const phase = this.#phase
    const walk = clamp(this.#pace / 3, -1, 1)
    const march = clamp(this.#drive / 3, -1, 1)
    const step = Math.min(1, Math.hypot(walk, march))
    LEGS.forEach((leg, l) => {
      SIDES.forEach((side, i) => {
        const s = i ? -1 : 1
        const p = phase + ((l + i) % 2 ? Math.PI : 0) + l * 0.14
        const up = Math.max(0, Math.sin(p)) * step
        const go = -Math.cos(p)
        const idle = Math.sin(this.time * 0.9 + l * 1.7 + i) * 0.02
        const first = bones[`leg${leg}1${side}`]
        twist(puppet, first, 0, 0, s * (up * 0.34 + idle) - v[ROLL] * 0.7)
        twist(puppet, first, -v[PITCH] * 0.7, -s * go * march * 0.22, 0)
        const shin = bones[`leg${leg}2${side}`]
        twist(puppet, shin, 0, 0, go * walk * 0.27 - s * up * 0.2)
        twist(puppet, bones[`leg${leg}3${side}`], 0, 0, -s * up * 0.34 - go * walk * 0.1)
      })
    })
    twist(puppet, bones.body, 0, v[TWIST], 0)
    SIDES.forEach((side, i) => {
      const s = i ? -1 : 1
      const raise = v[i * 3 + RAISE]
      const reach = v[i * 3 + REACH]
      const out = v[i * 3 + OUT]
      twist(puppet, bones[`arm1${side}`], raise * 0.95, 0, 0)
      twist(puppet, bones[`arm1${side}`], 0, s * (reach * 0.5 - out * 0.75), 0)
      twist(puppet, bones[`arm2${side}`], raise * 0.42 + Math.sin(this.time * 0.8 + i) * 0.03, 0, 0)
      twist(puppet, bones[`arm2${side}`], 0, s * (-reach * 0.62 - out * 0.2), 0)
      twist(puppet, bones[`fist${side}`], -raise * 0.5, s * reach * 0.1, 0)
    })
    const fold = lerp(-1.1, 0, v[STALK])
    twist(puppet, bones.stalk1, fold * 0.5 + v[LEAN] * 0.4, 0, v[SWAY] * 0.4)
    twist(puppet, bones.stalk2, fold * 0.3 + v[LEAN] * 0.4, 0, v[SWAY] * 0.4)
    twist(puppet, bones.stalk3, fold * 0.2 + v[LEAN] * 0.3, 0, v[SWAY] * 0.3)
    twist(puppet, bones.lamp, -fold - v[LEAN] * 0.8, 0, -v[SWAY] * 0.8)
    for (const side of SIDES) twist(puppet, bones[`jaw${side}`], v[JAWS] * 0.32 + Math.max(0, Math.sin(this.time * 6)) * 0.05, (side === 'R' ? -1 : 1) * v[JAWS] * 0.4, 0)
  }

  show(stage: Stage) {
    if (this.y < -40) return false
    const v = this.springs.at
    return stage.draw(this.extra, this.x, this.y - v[DIP], this.z, BULK, this.yaw, v[PITCH], v[ROLL], this.#pose)
  }

  get awake() {
    return ease(-30, 0, this.y)
  }
}
