import { Springs } from '../../wings/beasts/spring.ts'
import { TAU, clamp, damp, wrapAngle } from '../../wings/math.ts'
import type { Cast } from '../pack.ts'
import { Bones, euler, times } from './bones.ts'
import { Gait, type Pace, type Sole, type Walker } from './gait.ts'

export interface Build {
  legs: readonly (readonly [string, string, string])[]
  soles: Sole[]
  poles: readonly number[]
  toe: number
  heel: number
  paces: readonly Pace[]
  front: number
  back: number
  bob: readonly [walk: number, trot: number, gallop: number]
  rock: number
  arch: number
}

const HIPS = 0
const CHEST = 1
const ROLL = 2
const BEND = 3
const FLEX = 4
const SWAY = 5
const LEAN = 6
const FRONT = 7
const BACK = 8
const FLOOR = 9
const TILT = 10

const foot = new Float32Array(9)
const own = new Float32Array(9)
const v = new Float32Array(3)
const w = new Float32Array(3)

export class Quad implements Walker {
  readonly bones: Bones
  readonly gait: Gait
  readonly springs = new Springs(12)
  readonly #build: Build
  readonly #legs: { a: number; b: number; c: number; l1: number; l2: number; rest: Float32Array; hang: Float32Array; pitch: number }[]
  readonly #hips: number
  readonly #spine: number
  readonly #chest: number
  readonly #ground: (x: number, z: number) => number
  readonly #span: number
  #moving = 0
  #hop = 0
  #rock = 0
  #arch = 0
  #lilt = 0
  #shake = 0
  #sink = 0
  x = 0
  y = 0
  z = 0
  yaw = 0
  vx = 0
  vz = 0
  spin = 0
  speed = 0
  hips = 0
  chest = 0
  roll = 0
  bend = 0
  flex = 0
  sway = 0
  lean = 0
  tilt = 0
  stiff = 7
  calm = 0.85
  breath = 0
  reach = 0

  constructor(cast: Cast, build: Build, ground: (x: number, z: number) => number, steps = ground) {
    this.#build = build
    this.#ground = ground
    const bones = (this.bones = new Bones(cast))
    this.gait = new Gait(build.soles, build.paces, steps)
    this.#hips = bones.at('hips')
    this.#spine = bones.at('spine')
    this.#chest = bones.at('chest')
    const { joint } = bones
    const j = (i: number, k: number) => joint[i * 3 + k]
    this.#span = j(this.#hips, 2) - j(this.#chest, 2)
    this.#legs = build.legs.map(([upper, lower, end], n) => {
      const a = bones.at(upper)
      const b = bones.at(lower)
      const c = bones.at(end)
      for (const i of [a, b, c]) bones.skip(i)
      const one = [0, 1, 2].map((k) => j(b, k) - j(a, k))
      const two = [0, 1, 2].map((k) => j(c, k) - j(b, k))
      const sole = build.soles[n]
      return { a, b, c, l1: Math.hypot(...one), l2: Math.hypot(...two), rest: Float32Array.from([...one, ...two]), hang: Float32Array.from([j(c, 0) - sole.x, j(c, 1), j(c, 2) - sole.z]), pitch: 0 }
    })
  }

  get torso() {
    return this.#chest
  }

  place(x: number, z: number, yaw: number) {
    this.x = x
    this.z = z
    this.yaw = yaw
    this.vx = this.vz = this.spin = this.speed = 0
    const floor = this.#ground(x, z)
    this.y = floor
    this.springs.set(FLOOR, floor)
    this.springs.set(FRONT, this.#below(-this.#build.front) - floor)
    this.springs.set(BACK, this.#below(this.#build.back) - floor)
    this.gait.plant(x, z, yaw)
  }

  #below(ahead: number) {
    return this.#ground(this.x + Math.sin(this.yaw) * ahead, this.z + Math.cos(this.yaw) * ahead)
  }

  drive(dt: number, speed: number, yaw: number, quick: number, agile: number, side = 0) {
    const turn = clamp(wrapAngle(yaw - this.yaw) * 2.6, -agile, agile)
    this.spin += (turn - this.spin) * damp(5, dt)
    this.yaw = wrapAngle(this.yaw + this.spin * dt)
    const step = clamp(speed - this.speed, -quick * 1.5 * dt, quick * dt)
    this.speed += step
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    this.vx = -s * this.speed + c * side
    this.vz = -c * this.speed - s * side
    this.x += this.vx * dt
    this.z += this.vz * dt
  }

  #sway() {
    const { gait } = this
    const { bob, rock, arch } = this.#build
    const { gear, clock, quiet } = gait
    const moving = this.#moving
    const gallop = clamp(gear - 2, 0, 1) * moving
    const trot = clamp(1 - Math.abs(gear - 2), 0, 1) * moving
    const walk = clamp(2 - gear, 0, 1) * (1 - trot) * moving
    const wave = Math.cos(TAU * (clock - 0.35))
    this.#hop = walk * bob[0] * Math.cos(2 * TAU * (clock - 0.1)) - trot * bob[1] * Math.cos(2 * TAU * (clock - 0.25)) + gallop * bob[2] * wave
    this.#rock = gallop * rock * Math.cos(TAU * (clock - 0.24)) + walk * 0.012 * Math.sin(2 * TAU * clock)
    this.#arch = gallop * arch * wave
    this.#lilt = (walk * 0.045 + trot * 0.02) * Math.sin(TAU * (clock + 0.05))
    this.#shake = walk * 0.05 * Math.cos(TAU * clock)
    return quiet
  }

  trunk(dt: number) {
    const { springs, bones, stiff, calm } = this
    this.gait.step(dt, this)
    this.#moving += (clamp(this.speed / 1.4, this.gait.quiet ? 0 : 0.25, 1) - this.#moving) * damp(5, dt)
    this.#sway()
    this.#sink += (this.gait.sink * this.#moving + Math.min(0.6, this.reach * 1.4) - this.#sink) * damp(this.reach > 0.05 ? 12 : 5, dt)
    const floor = this.#ground(this.x, this.z)
    this.y = springs.pull(FLOOR, floor, 9, 1, dt)
    const front = springs.pull(FRONT, this.#below(-this.#build.front) - this.y, 10, 0.9, dt)
    const back = springs.pull(BACK, this.#below(this.#build.back) - this.y, 10, 0.9, dt)
    const hips = springs.pull(HIPS, this.hips, stiff, calm, dt) + back + this.#hop - this.#sink
    const chest = springs.pull(CHEST, this.chest, stiff, calm, dt) + front + this.#hop - this.#sink
    const roll = springs.pull(ROLL, this.roll, stiff, calm, dt) + this.#lilt
    const bend = springs.pull(BEND, this.bend + clamp(this.spin * 0.22, -0.3, 0.3), stiff, 0.9, dt) + this.#shake
    const flex = springs.pull(FLEX, this.flex, 16, 0.8, dt) + this.#arch
    const sway = springs.pull(SWAY, this.sway, stiff, calm, dt)
    const lean = springs.pull(LEAN, this.lean, stiff, calm, dt)
    const tilt = springs.pull(TILT, this.tilt, stiff, calm, dt) + this.#rock
    const o = this.#hips * 3
    const pitch = Math.atan2(chest - hips, this.#span) + tilt
    bones.lift[o] = sway
    bones.lift[o + 1] = hips
    bones.lift[o + 2] = lean
    bones.spin(this.#hips, -bend * 0.4, pitch - flex, roll)
    bones.spin(this.#spine, bend * 0.5, flex, -roll * 0.3)
    bones.spin(this.#chest, bend * 0.5, flex, -roll * 0.4)
    bones.swell[this.#chest] = 1 + this.breath
    for (const i of [this.#hips, this.#spine, this.#chest]) bones.follow(i)
  }

  legs(dt: number) {
    const { bones, gait } = this
    const { p, r } = bones
    const { toe, heel, poles } = this.#build
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    this.reach = 0
    this.#legs.forEach((leg, i) => {
      const dx = gait.x[i] - this.x
      const dz = gait.z[i] - this.z
      const mx = dx * c - dz * s
      const mz = dx * s + dz * c
      const my = gait.y[i] - this.y
      const air = gait.air[i]
      const wish = air > 0 ? (air < 0.5 ? -Math.sin(Math.PI * Math.min(1, air * 2.2)) * 0.75 : Math.sin(Math.PI * Math.min(1, (air - 0.5) * 2)) * 0.22) : 0
      const top = bones.parent[leg.a]
      const j = leg.a * 3
      bones.carry(top, bones.joint[j], bones.joint[j + 1], bones.joint[j + 2], v)
      const yaw = wrapAngle(gait.yaw[i] - this.yaw)
      const most = (leg.l1 + leg.l2) * 0.992
      const cy = Math.cos(yaw)
      const sy = Math.sin(yaw)
      let pitch = wish
      let ax = 0
      let ay = 0
      let az = 0
      let far = 0
      for (let k = 0; k < 9; k++) {
        const last = k === 8
        if (last) {
          const next = leg.pitch + (pitch - leg.pitch) * damp(air > 0 ? 22 : 34, dt)
          pitch = leg.pitch = next * leg.pitch < 0 ? 0 : next
        }
        const pivot = pitch < 0 ? toe : heel
        const hy = leg.hang[1]
        const hz = leg.hang[2] - pivot
        const cp = Math.cos(pitch)
        const sp = Math.sin(pitch)
        const lz = hy * sp + hz * cp + pivot
        ax = mx + leg.hang[0] * cy + lz * sy
        ay = my + hy * cp - hz * sp
        az = mz - leg.hang[0] * sy + lz * cy
        far = Math.hypot(ax - v[0], ay - v[1], az - v[2])
        if (last) break
        if (far <= most) k = 7
        else if (az < v[2] - 0.1) {
          if (pitch > 0.5) k = 7
          else pitch = Math.max(0, pitch) + 0.12
        } else pitch -= 0.17
      }
      if (far > most) this.reach = Math.max(this.reach, far - most)
      const ex = (ax - v[0]) / far
      const ey = (ay - v[1]) / far
      const ez = (az - v[2]) / far
      const d = clamp(far, Math.abs(leg.l1 - leg.l2) + 0.06, most)
      const near = (leg.l1 * leg.l1 - leg.l2 * leg.l2 + d * d) / (2 * d)
      const out = Math.sqrt(Math.max(0, leg.l1 * leg.l1 - near * near))
      bones.way(top, 0, 0, poles[i], w)
      const flat = w[0] * ex + w[1] * ey + w[2] * ez
      let px = w[0] - ex * flat
      let py = w[1] - ey * flat
      let pz = w[2] - ez * flat
      const size = Math.hypot(px, py, pz) || 1
      px /= size
      py /= size
      pz /= size
      const kx = ex * near + px * out
      const ky = ey * near + py * out
      const kz = ez * near + pz * out
      const q = leg.rest
      const pole = poles[i]
      bones.point(leg.a, v[0], v[1], v[2], q[0], q[1], q[2], 0, 0, pole, kx, ky, kz, px, py, pz)
      const kneeX = v[0] + kx
      const kneeY = v[1] + ky
      const kneeZ = v[2] + kz
      bones.point(leg.b, kneeX, kneeY, kneeZ, q[3], q[4], q[5], 0, 0, -pole, ax - kneeX, ay - kneeY, az - kneeZ, -px, -py, -pz)
      euler(yaw, leg.pitch, 0, foot)
      const o = leg.c * 9
      for (let k = 0; k < 9; k++) r[o + k] = foot[k]
      p[leg.c * 3] = ax
      p[leg.c * 3 + 1] = ay
      p[leg.c * 3 + 2] = az
    })
  }

  level(i: number, x: number, z: number) {
    euler(0, x, z, foot)
    times(this.bones.r, i * 9, foot, 0, own, 0)
    this.bones.r.set(own, i * 9)
  }
}
