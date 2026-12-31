import { Springs } from '../../wings/beasts/spring.ts'
import { clamp, damp, lerp, wrapAngle } from '../../wings/math.ts'
import type { Quad } from '../skin/quad.ts'

const YAW = 0
const PITCH = 1
const ROLL = 2
const JAW = 3
const SNARL = 4
const LID = 5
const EARS = 6
const HACKLE = 7
const RISE = 8
const WHIP = 9
const FLAP = 10
const TWIST = 11
const MANES = ['mane1', 'mane2', 'mane3', 'mane4', 'mane5', 'mane6'] as const
const SHARE = [0.45, 0.75, 0.95, 1.05, 0.85, 0.5]
const v = new Float32Array(3)
const w = new Float32Array(3)

export class Face {
  readonly springs = new Springs(12)
  readonly mouth = new Float32Array(3)
  readonly way = new Float32Array(3)
  readonly eyes = [new Float32Array(3), new Float32Array(3)]
  yaw = 0
  pitch = 0
  roll = 0
  jaw = 0
  snarl = 0
  lid = 0
  ears = 0
  hackle = 0
  rise = 0
  quick = 7
  shut = 0
  readonly #quad: Quad
  readonly #i: Record<string, number>
  readonly #manes: number[]
  readonly #random: () => number
  #wait = 2
  #shut = 0
  #time = 0
  #twitch = [0, 0]
  #was = [0, 0, 0]
  #lag = [0, 0]
  #level = 0

  constructor(quad: Quad, random: () => number) {
    this.#quad = quad
    this.#random = random
    const i: Record<string, number> = {}
    for (const name of ['neck1', 'neck2', 'head', 'jaw', 'tong', 'fangs', 'bite', 'lipR', 'lipL', 'earAR', 'earBR', 'earAL', 'earBL', 'lidR', 'lidL', 'lowR', 'lowL', 'ruff1', 'ruff2']) i[name] = quad.bones.at(name)
    this.#i = i
    this.#manes = MANES.map((name) => quad.bones.at(name))
  }

  get bone() {
    return this.#i.head
  }

  face(yaw: number, pitch: number) {
    this.yaw = clamp(yaw, -1.45, 1.45)
    this.pitch = clamp(pitch, -0.9, 1.5)
  }

  look(x: number, y: number, z: number) {
    const quad = this.#quad
    const { bones } = quad
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    const j = this.#i.neck2 * 3
    const dx = x - quad.x
    const dz = z - quad.z
    bones.back(quad.torso, dx * c - dz * s - bones.p[j], y - quad.y - bones.p[j + 1], dx * s + dz * c - bones.p[j + 2], v)
    this.face(Math.atan2(-v[0], -v[2]), Math.atan2(v[1], Math.hypot(v[0], v[2])))
  }

  step(dt: number) {
    const { springs, quick } = this
    const { bones } = this.#quad
    const i = this.#i
    this.#time += dt
    this.#wait -= dt
    if (this.#wait < 0) {
      this.#wait = 2.5 + this.#random() * 5
      if (this.#random() < 0.6) this.#shut = 1
      else this.#twitch[this.#random() < 0.5 ? 0 : 1] = 1
    }
    this.#shut = Math.max(0, this.#shut - dt * 4.5)
    for (let k = 0; k < 2; k++) this.#twitch[k] = Math.max(0, this.#twitch[k] - dt * 3)
    const yaw = springs.pull(YAW, this.yaw, quick, 0.9, dt)
    const pitch = springs.pull(PITCH, this.pitch, quick, 0.9, dt)
    const roll = springs.pull(ROLL, this.roll, quick, 0.8, dt)
    const jaw = springs.pull(JAW, this.jaw, 20, 0.9, dt)
    const snarl = springs.pull(SNARL, this.snarl, 13, 1, dt)
    const lid = springs.pull(LID, this.lid, 14, 1, dt)
    const ears = springs.pull(EARS, this.ears, 13, 0.8, dt)
    const hackle = springs.pull(HACKLE, this.hackle, 7, 0.6, dt)
    const rise = springs.pull(RISE, this.rise, 5.5, 0.95, dt)
    const shiver = snarl * Math.sin(this.#time * 47) * 0.012
    const trunk = Math.asin(clamp(-bones.r[this.#quad.torso * 9 + 5], -1, 1))
    this.#level += (trunk - this.#level) * damp(2.2, dt)
    const steady = clamp(this.#level - trunk, -0.6, 0.6)
    bones.spin(i.neck1, yaw * 0.36, rise * 0.55 + pitch * 0.32 + steady * 0.5, roll * 0.2)
    bones.spin(i.neck2, yaw * 0.32, rise * 0.45 + pitch * 0.3 + steady * 0.35, roll * 0.25)
    bones.spin(i.head, yaw * 0.32, pitch * 0.38 - rise * 0.92 + shiver, roll * 0.55)
    for (const name of ['neck1', 'neck2', 'head']) bones.follow(i[name])
    this.#feel(dt)
    const whip = springs.pull(WHIP, clamp(this.#lag[0] * 0.1, -0.6, 0.6), 11, 0.45, dt)
    const flap = springs.pull(FLAP, clamp(-this.#lag[1] * 0.09, -0.6, 0.6), 12, 0.45, dt)
    const twist = springs.pull(TWIST, whip, 8, 0.4, dt)
    const show = Math.max(snarl, clamp(jaw * 1.4 - 0.15, 0, 1))
    bones.spin(i.jaw, 0, -0.62 * jaw - 0.1 * snarl, 0)
    bones.spin(i.tong, 0, -0.12 * jaw, 0)
    bones.swell[i.fangs] = lerp(0.3, 1, show)
    bones.swell[i.bite] = lerp(0.3, 1, show)
    for (const [name, side] of [['lipR', 1], ['lipL', -1]] as const) {
      const o = i[name] * 3
      bones.lift[o] = side * 0.03 * snarl
      bones.lift[o + 1] = 0.085 * snarl + 0.02 * jaw
      bones.lift[o + 2] = 0.03 * snarl
    }
    const shut = (this.shut = Math.min(1, Math.max(lid, Math.sin(Math.min(1, this.#shut) * Math.PI))))
    for (const n of ['R', 'L'] as const) {
      const side = n === 'R' ? 1 : -1
      const back = clamp(-ears, 0, 1)
      const ahead = clamp(ears, 0, 1)
      const jerk = Math.sin(this.#twitch[n === 'R' ? 0 : 1] * Math.PI * 3) * this.#twitch[n === 'R' ? 0 : 1] * 0.3
      bones.spin(i[`earA${n}`], -side * (ahead * 0.35 - back * 0.5) + jerk, 0.12 - ahead * 0.22 + back * 1.15 - flap * 0.3, -side * back * 0.5 + whip * 0.3)
      bones.spin(i[`earB${n}`], jerk, back * 0.25 - flap * 0.4, whip * 0.3)
      bones.spin(i[`lid${n}`], 0, lerp(0.06 - snarl * 0.12, -0.5, shut), 0)
      bones.spin(i[`low${n}`], 0, lerp(snarl * 0.1, 0.02, shut), 0)
    }
    const breeze = Math.sin(this.#time * 1.9) * 0.035
    this.#manes.forEach((bone, k) => {
      const lift = SHARE[k]
      const wave = Math.sin(this.#time * 1.7 - k * 0.9) * 0.03
      bones.spin(bone, twist * 0.5 + breeze, -hackle * 0.62 * lift - flap * 0.5 + wave, whip * 0.35)
      bones.swell[bone] = 1 + hackle * 0.13 * lift
    })
    bones.spin(i.ruff1, whip * 0.4 + breeze, clamp(-pitch * 0.55 - rise * 0.2, -0.9, 0.6) + flap * 0.5, twist * 0.5)
    bones.spin(i.ruff2, whip * 0.3, clamp(-pitch * 0.35 - rise * 0.5, -0.9, 0.5) + flap * 0.6, twist * 0.6 + breeze)
    const h = i.head
    const { joint } = bones
    bones.carry(h, 0, joint[h * 3 + 1] - 0.28, joint[h * 3 + 2] - 1.18, v)
    bones.way(h, 0, -0.1, -0.995, w)
    this.#out(v, this.mouth, true)
    this.#out(w, this.way, false)
    for (let k = 0; k < 2; k++) {
      bones.carry(h, k ? -0.24 : 0.24, joint[h * 3 + 1] + 0.055, joint[h * 3 + 2] - 0.68, v)
      this.#out(v, this.eyes[k], true)
    }
  }

  #feel(dt: number) {
    if (dt <= 0) return
    const { r, p } = this.#quad.bones
    const h = this.#i.head
    const world = Math.atan2(r[h * 9 + 2], r[h * 9 + 8]) + this.#quad.yaw
    const climb = Math.asin(clamp(-r[h * 9 + 5], -1, 1))
    const height = p[h * 3 + 1] + this.#quad.y
    const soft = damp(14, dt)
    this.#lag[0] += (clamp(wrapAngle(world - this.#was[0]) / dt, -9, 9) - this.#lag[0]) * soft
    this.#lag[1] += (clamp((climb - this.#was[1]) / dt, -9, 9) * 0.5 + clamp((height - this.#was[2]) / dt, -9, 9) - this.#lag[1]) * soft
    this.#was[0] = world
    this.#was[1] = climb
    this.#was[2] = height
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
