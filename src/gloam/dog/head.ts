import { Springs } from '../../wings/beasts/spring.ts'
import { clamp, damp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { Quad } from '../skin/quad.ts'

export type Tag = 'R' | 'M' | 'L'

const YAW = 0
const PITCH = 1
const ROLL = 2
const JAW = 3
const TONGUE = 4
const LID = 5
const BROW = 6
const EAR = 7
const DROP = 8
const FLAP = 9
const EYEX = 10
const EYEY = 11
const WHIP = 12
const TUCK = 13

const REST = { R: -0.36, M: 0, L: 0.36 } as const
const IN = { R: [-1.35, 0.42], M: [-1.05, 1.05], L: [-0.42, 1.35] } as const
const v = new Float32Array(3)
const w = new Float32Array(3)

export class Head {
  readonly tag: Tag
  readonly springs = new Springs(14)
  yaw = 0
  pitch = 0
  roll = 0
  jaw = 0
  tongue = 0
  lid = 0
  brow = 0
  ears = 0
  drop = 0
  tuck = 0
  quick = 7
  shake = 0
  bark = 0
  readonly mouth = new Float32Array(3)
  readonly way = new Float32Array(3)
  readonly #quad: Quad
  readonly #i: Record<string, number>
  readonly #blink: () => number
  readonly #eyes: number[]
  readonly #lids: number[]
  readonly #brows: number[]
  #ex = 0
  #ey = 0
  #wait = 1
  #shut = 0
  #time = 0
  #was = [0, 0, 0]
  #lag = [0, 0]
  #voice = 0
  #long = 0.3

  constructor(quad: Quad, tag: Tag, random: () => number) {
    this.#quad = quad
    this.tag = tag
    this.#blink = random
    const at = (name: string) => quad.bones.at(name)
    this.#i = {
      a: at(`neckA${tag}`), b: at(`neckB${tag}`), head: at(`head${tag}`), jaw: at(`jaw${tag}`), tongue: at(`tong${tag}`), tag: at(`tag${tag}`),
      earAR: at(`earA${tag}R`), earBR: at(`earB${tag}R`), earAL: at(`earA${tag}L`), earBL: at(`earB${tag}L`)
    }
    this.#eyes = [at(`eye${tag}R`), at(`eye${tag}L`)]
    this.#lids = [at(`lid${tag}R`), at(`lid${tag}L`)]
    this.#brows = [at(`brow${tag}R`), at(`brow${tag}L`)]
    this.#wait = 1 + random() * 3
  }

  get bone() {
    return this.#i.head
  }

  get collar() {
    return this.#i.b
  }

  face(yaw: number, pitch: number) {
    const [low, high] = IN[this.tag]
    this.yaw = clamp(yaw, low, high)
    this.pitch = clamp(pitch, -1.15, 0.75)
  }

  look(x: number, y: number, z: number, keen = 1) {
    const quad = this.#quad
    const { bones } = quad
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    const j = this.#i.b * 3
    const dx = x - quad.x
    const dz = z - quad.z
    const mx = dx * c - dz * s - bones.p[j]
    const my = y - quad.y - bones.p[j + 1]
    const mz = dx * s + dz * c - bones.p[j + 2]
    bones.back(quad.torso, mx, my, mz, v)
    const yaw = Math.atan2(-v[0], -v[2])
    const pitch = Math.atan2(v[1], Math.hypot(v[0], v[2]))
    this.face(yaw * keen, pitch * keen)
    this.#ex = clamp(wrapAngle(yaw - this.springs.at[YAW]), -0.5, 0.5)
    this.#ey = clamp(pitch - this.springs.at[PITCH], -0.35, 0.35)
  }

  speak(long: number) {
    this.#voice = 1e-4
    this.#long = long
  }

  get speaking() {
    return this.#voice > 0
  }

  step(dt: number) {
    const { springs, quick } = this
    const { bones } = this.#quad
    const i = this.#i
    this.#time += dt
    let open = 0
    if (this.#voice > 0) {
      this.#voice += dt
      const t = this.#voice
      open = ease(0, 0.05, t) * (1 - ease(this.#long * 0.72, this.#long + 0.1, t))
      if (t > this.#long + 0.16) this.#voice = 0
    }
    this.bark = open
    this.#wait -= dt
    if (this.#wait < 0) {
      this.#shut = 1
      this.#wait = 1.6 + this.#blink() * 4.5
    }
    this.#shut = Math.max(0, this.#shut - dt * 5.5)
    const yaw = springs.pull(YAW, this.yaw, quick, 0.82, dt)
    const pitch = springs.pull(PITCH, this.pitch + open * 0.34, open > 0 ? 17 : quick, 0.8, dt)
    const roll = springs.pull(ROLL, this.roll, quick, 0.7, dt)
    const drop = springs.pull(DROP, this.drop, 5, 0.95, dt)
    const tuck = springs.pull(TUCK, this.tuck, 6, 0.95, dt)
    const jaw = springs.pull(JAW, Math.max(this.jaw, open), open > 0 ? 44 : 14, 0.85, dt)
    const tongue = springs.pull(TONGUE, this.tongue * (1 - open), 9, 0.55, dt)
    const lid = springs.pull(LID, Math.max(this.lid, open * 0.35), 15, 1, dt)
    const brow = springs.pull(BROW, Math.max(this.brow, open), 13, 0.9, dt)
    const wag = this.shake > 0 ? Math.sin(this.#time * 24) * this.shake : 0
    const turn = yaw - REST[this.tag] + wag * 0.5
    bones.spin(i.a, turn * 0.4 - tuck * 0.2 * (this.tag === 'R' ? -1 : 1) * (this.tag === 'M' ? 0 : 1), pitch * 0.45 - drop * 0.95, roll * 0.15)
    bones.spin(i.b, turn * 0.3, pitch * 0.3 - drop * 0.35, roll * 0.25)
    bones.spin(i.head, turn * 0.3 + wag * 0.4, pitch * 0.25 + drop * 1.2, roll * 0.6 + wag * 0.9)
    bones.follow(i.a)
    bones.follow(i.b)
    bones.follow(i.head)
    const { r, p } = bones
    const h = i.head
    const quad = this.#quad
    const world = Math.atan2(r[h * 9 + 2], r[h * 9 + 8]) + quad.yaw
    const climb = Math.asin(clamp(-r[h * 9 + 5], -1, 1))
    const lean = Math.atan2(r[h * 9 + 3], r[h * 9 + 4])
    const height = p[h * 3 + 1] + quad.y
    if (dt > 0) {
      const wy = clamp(wrapAngle(world - this.#was[0]) / dt, -9, 9)
      const wx = clamp((climb - this.#was[1]) / dt, -9, 9)
      const fall = clamp((height - this.#was[2]) / dt, -9, 9)
      const soft = damp(16, dt)
      this.#lag[0] += (wy - this.#lag[0]) * soft
      this.#lag[1] += (wx + fall * 0.5 - this.#lag[1]) * soft
    }
    this.#was[0] = world
    this.#was[1] = climb
    this.#was[2] = height
    const ear = springs.pull(EAR, this.ears + open * 0.4, 12, 0.6, dt)
    const flap = springs.pull(FLAP, clamp(-this.#lag[1] * 0.16, -1.1, 1.1), 15, 0.4, dt)
    const whip = springs.pull(WHIP, clamp(this.#lag[0] * 0.13, -0.8, 0.8), 13, 0.42, dt)
    const hang = clamp(-climb * 0.8, -0.9, 0.9)
    const up = this.tag === 'M'
    bones.spin(i.earAR, whip * 0.6, hang * 0.7, ear * 0.42 + flap * 0.7 - lean * 0.4 + Math.max(0, whip) * 0.5)
    bones.spin(i.earBR, whip * 0.8, hang * 0.5, ear * 0.5 + flap * 1.0 + Math.max(0, whip) * 0.6)
    if (up) {
      const twitch = Math.max(0, Math.sin(this.#time * 1.7) - 0.93) * 6 * Math.sin(this.#time * 34)
      bones.spin(i.earAL, whip * 0.4, hang * 0.2 - Math.max(0, -ear) * 0.9 + flap * 0.25, Math.min(0, ear) * -0.7 + twitch * 0.16)
      bones.spin(i.earBL, whip * 0.8, hang * 0.3 - Math.max(0, -ear) * 0.6 + flap * 0.8, twitch * 0.1)
    } else {
      bones.spin(i.earAL, whip * 0.6, hang * 0.7, -ear * 0.42 - flap * 0.7 - lean * 0.4 + Math.min(0, whip) * 0.5)
      bones.spin(i.earBL, whip * 0.8, hang * 0.5, -ear * 0.5 - flap * 1.0 + Math.min(0, whip) * 0.6)
    }
    const j = i.jaw * 3
    bones.spin(i.jaw, 0, -0.62 * jaw + flap * 0.02, 0)
    bones.lift[j + 1] = -0.05 * jaw
    const lick = Math.sin(this.#time * 11) * 0.12 * clamp(tongue, 0, 1)
    bones.spin(i.tongue, whip * 0.5 * tongue, -0.75 * tongue + lick + flap * 0.4 * tongue, 0)
    bones.lift[i.tongue * 3 + 2] = -0.42 * tongue
    bones.lift[i.tongue * 3 + 1] = 0.1 * tongue
    const shut = Math.min(1, Math.max(lid, Math.sin(Math.min(1, this.#shut) * Math.PI)))
    const ex = springs.pull(EYEX, this.#ex * (1 - lid), 22, 1, dt)
    const ey = springs.pull(EYEY, this.#ey * (1 - lid), 22, 1, dt)
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1
      const eyebrow = this.#brows[k]
      bones.spin(this.#eyes[k], clamp(ex, -0.34, 0.34), clamp(ey, -0.26, 0.26), 0)
      bones.spin(this.#lids[k], 0, lerp(0.26 - Math.max(0, brow) * 0.42, -1.5, shut), s * brow * 0.16)
      bones.spin(eyebrow, 0, 0, s * (brow * 0.3 - 0.12))
      bones.lift[eyebrow * 3 + 1] = 0.1 - 0.11 * brow - lid * 0.1
    }
    bones.spin(i.tag, whip * 0.5, clamp(-climb * 0.5 - this.#lag[1] * 0.05, -0.8, 0.9), -lean * 0.5 - whip * 0.6)
    bones.carry(h, bones.joint[h * 3], bones.joint[h * 3 + 1] - 0.35, bones.joint[h * 3 + 2] - 1.9, v)
    bones.way(h, 0, 0, -1, w)
    this.#out(v, this.mouth, true)
    this.#out(w, this.way, false)
    this.#ex *= 1 - damp(3, dt)
    this.#ey *= 1 - damp(3, dt)
  }

  #out(from: Float32Array, to: Float32Array, spot: boolean) {
    const quad = this.#quad
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    to[0] = from[0] * c + from[2] * s + (spot ? quad.x : 0)
    to[1] = from[1] + (spot ? quad.y : 0)
    to[2] = -from[0] * s + from[2] * c + (spot ? quad.z : 0)
  }
}
