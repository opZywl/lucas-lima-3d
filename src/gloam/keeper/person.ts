import { Springs } from '../../wings/beasts/spring.ts'
import { TAU, clamp, damp, lerp, wrapAngle } from '../../wings/math.ts'
import type { Cast } from '../pack.ts'
import type { Ground } from '../shove.ts'
import { Quad } from '../skin/quad.ts'
import { KEEPER } from './build.ts'

const FLOOR = 0
const GO = 1
const BOW = 2
const SQUAT = 3
const TWIST = 4
const SWAY = 5
const YAW = 6
const PITCH = 7
const ROLL = 8
const LID = 9
const BROW = 10
const TALK = 11
const SMILE = 12
const RAISE = 13
const LAG = 14
const NOD = 15
const EYEX = 16
const EYEY = 17
const RIGHT = 18
const LEFT = 21
const HOOD = 24
const SHUT = 25
const COUNT = 26

const STICK = 0.95
const HANG = 0.23
const PALM = 0.068
const THICK = 0.034
const NECK = 0.62
const TURN = 1.05
const SWING = 0.42

interface Arm {
  a: number
  b: number
  c: number
  grip: number
  side: 1 | -1
  l1: number
  l2: number
  upper: number[]
  lower: number[]
  palm: number[]
}

export interface Spot3 {
  x: number
  y: number
  z: number
}

const v = new Float32Array(3)
const w = new Float32Array(3)

export class Person extends Quad {
  readonly own = new Springs(COUNT)
  readonly right: Spot3 = { x: 0.41, y: 0.98, z: -0.17 }
  readonly left: Spot3 = { x: -0.3, y: 0.74, z: -0.06 }
  readonly lamp: Spot3 = { x: 0, y: 0, z: 0 }
  readonly mouth: Spot3 = { x: 0, y: 0, z: 0 }
  readonly floor: Ground
  readonly arms: readonly [Arm, Arm]
  bow = 0
  squat = 0
  twist = 0
  raise = 0
  face = 0
  nod = 0
  tilt = 0
  lid = 0
  brow = 0
  smile = 0
  talk = 0
  hood = 0
  quick = 8
  handy = 10
  fist = 0
  readonly #i: Record<string, number>
  readonly #random: () => number
  readonly #bob = new Float32Array(6)
  #sink = 0.03
  #still = true
  #wait = 2
  #blink = 0
  #ex = 0
  #ey = 0
  #time = 0
  #was = 0

  constructor(cast: Cast, floor: Ground, random: () => number) {
    super(cast, KEEPER, floor)
    this.floor = floor
    this.#random = random
    const { bones } = this
    const { joint } = bones
    const at = (name: string) => bones.at(name)
    this.#i = {}
    for (const name of ['hips', 'spine', 'chest', 'neck', 'head', 'eyeR', 'eyeL', 'lidR', 'lidL', 'browR', 'browL', 'smile', 'talk', 'scarf1', 'scarf2', 'bag', 'hood', 'tip', 'staff', 'lamp']) this.#i[name] = at(name)
    const way = (from: number, to: number) => [0, 1, 2].map((k) => joint[to * 3 + k] - joint[from * 3 + k])
    this.arms = (['R', 'L'] as const).map((tag) => {
      const [a, b, c, grip] = [at(`arm${tag}`), at(`fore${tag}`), at(`hand${tag}`), at(`grip${tag}`)]
      const upper = way(a, b)
      const lower = way(b, c)
      for (const i of [a, b, c]) bones.skip(i)
      return { a, b, c, grip, side: tag === 'R' ? 1 : -1, l1: Math.hypot(...upper), l2: Math.hypot(...lower), upper, lower, palm: way(c, grip) } as Arm
    }) as [Arm, Arm]
    bones.skip(this.#i.staff)
    bones.skip(this.#i.lamp)
    this.own.set(LID, 0)
    this.relax()
    this.#hands(1)
  }

  relax() {
    this.bow = this.squat = this.twist = this.raise = this.face = this.nod = this.tilt = this.lid = this.brow = this.smile = this.talk = this.hood = this.fist = this.sway = 0
    this.quick = 8
    this.handy = 10
    this.#ex = this.#ey = 0
    this.hold(0.41, 0.98, -0.17)
    this.rest(-0.29, 0.75, -0.05)
  }

  hold(x: number, y: number, z: number) {
    this.right.x = x
    this.right.y = y
    this.right.z = z
  }

  rest(x: number, y: number, z: number) {
    this.left.x = x
    this.left.y = y
    this.left.z = z
  }

  #hands(now = 0) {
    if (!now) return
    const { own, right, left } = this
    own.set(RIGHT, right.x)
    own.set(RIGHT + 1, right.y)
    own.set(RIGHT + 2, right.z)
    own.set(LEFT, left.x)
    own.set(LEFT + 1, left.y)
    own.set(LEFT + 2, left.z)
  }

  place(x: number, z: number, yaw: number) {
    super.place(x, z, yaw)
    this.own.set(FLOOR, this.y)
    this.#hands(1)
    this.#still = true
    this.#was = yaw
  }

  world(x: number, y: number, z: number, out: Spot3) {
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    out.x = this.x + x * c + z * s
    out.y = this.y + y
    out.z = this.z - x * s + z * c
  }

  look(x: number, y: number, z: number, keen = 1) {
    const { bones } = this
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    const j = this.#i.head * 3
    const dx = x - this.x
    const dz = z - this.z
    bones.back(this.#i.chest, dx * c - dz * s - bones.p[j], y - this.y - bones.p[j + 1] - 0.12, dx * s + dz * c - bones.p[j + 2], v)
    const yaw = Math.atan2(-v[0], -v[2]) * keen
    const pitch = Math.atan2(v[1], Math.hypot(v[0], v[2])) * keen
    this.face = clamp(yaw, -TURN, TURN)
    this.nod = clamp(pitch, -0.7, 0.55)
    this.#ex = clamp(yaw - this.own.at[YAW], -0.42, 0.42)
    this.#ey = clamp(pitch - this.own.at[PITCH], -0.25, 0.25)
  }

  trunk(dt: number) {
    const { gait, bones, own } = this
    const { hips, spine, chest } = this.#i
    this.#time += dt
    gait.step(dt, this)
    const go = own.pull(GO, clamp(Math.hypot(this.vx, this.vz) / 0.9, 0, 1.2), 6, 1, dt)
    const beat = TAU * gait.clock
    const mid = Math.cos(beat - TAU * 0.3) * go
    const twice = Math.cos(2 * (beat - TAU * 0.3)) * go
    const swing = Math.cos(beat) * go
    this.y = own.pull(FLOOR, this.floor(this.x, this.z), 11, 1, dt)
    this.#sink += (0.026 + 0.012 * go + Math.min(0.24, this.reach * 1.5) - this.#sink) * damp(this.reach > 0.012 ? 16 : 5, dt)
    const bow = own.pull(BOW, this.bow, 7, 0.9, dt)
    const squat = own.pull(SQUAT, this.squat, 11, 0.75, dt)
    const twist = own.pull(TWIST, this.twist, 9, 0.8, dt)
    const breath = Math.sin(this.#time * 1.9)
    const o = hips * 3
    bones.lift[o] = mid * 0.02 + own.pull(SWAY, this.sway, 4, 1, dt)
    bones.lift[o + 1] = twice * 0.013 - this.#sink - squat * 0.17 - bow * 0.03
    bones.lift[o + 2] = bow * 0.11 + squat * 0.04
    bones.spin(hips, swing * 0.09 + twist * 0.2, -bow * 0.5 - go * 0.035 - squat * 0.18, mid * 0.035)
    bones.spin(spine, twist * 0.4 - swing * 0.08, -bow * 0.42 + squat * 0.05, -mid * 0.02)
    bones.spin(chest, twist * 0.4 - swing * 0.1, -bow * 0.3 + squat * 0.1 + breath * 0.008, -mid * 0.03)
    bones.swell[chest] = 1 + breath * 0.008
    bones.follow(hips)
    bones.follow(spine)
    bones.follow(chest)
  }

  step(dt: number) {
    this.trunk(dt)
    this.#stick(dt)
    this.#reach(dt)
    this.#head(dt)
    this.#cloth(dt)
    this.bones.solve(3)
    this.legs(dt)
    this.#swing(dt)
    const { head } = this.#i
    this.bones.carry(head, 0, 1.36, -0.25, v)
    this.world(v[0], v[1], v[2], this.mouth)
  }

  #stick(dt: number) {
    const { bones, gait, own, right } = this
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    const dx = gait.x[2] - this.x
    const dz = gait.z[2] - this.z
    const raise = own.pull(RAISE, this.raise, 9, 0.85, dt)
    let tx = dx * c - dz * s
    let ty = gait.y[2] - this.y
    let tz = dx * s + dz * c
    const pace = this.handy
    const hx = own.pull(RIGHT, right.x, pace, 0.85, dt)
    const hy = own.pull(RIGHT + 1, right.y, pace, 0.85, dt)
    const hz = own.pull(RIGHT + 2, right.z + (tz + 0.24) * 0.4 * (1 - raise), pace * 1.6, 1, dt)
    if (raise > 0.001) {
      tx = lerp(tx, hx + 0.06, raise)
      ty = lerp(ty, hy - 0.86, raise)
      tz = lerp(tz, hz + 0.1, raise)
    }
    const long = Math.hypot(hx - tx, hy - ty, hz - tz) || 1
    const ax = (hx - tx) / long
    const ay = (hy - ty) / long
    const az = (hz - tz) / long
    const { staff } = this.#i
    bones.point(staff, tx + ax * STICK, ty + ay * STICK, tz + az * STICK, 0, 1, 0, 0, 0, -1, ax, ay, az, -0.3, 0, -1)
    const arm = this.arms[0]
    bones.carry(bones.parent[arm.a], bones.joint[arm.a * 3], bones.joint[arm.a * 3 + 1], bones.joint[arm.a * 3 + 2], v)
    let fx = hx - v[0]
    let fy = hy - v[1]
    let fz = hz - v[2]
    const flat = fx * ax + fy * ay + fz * az
    fx -= ax * flat
    fy -= ay * flat
    fz -= az * flat
    const size = Math.hypot(fx, fy, fz) || 1
    fx /= size
    fy /= size
    fz /= size
    const nx = fy * az - fz * ay
    const ny = fz * ax - fx * az
    const nz = fx * ay - fy * ax
    this.#limb(arm, hx - fx * PALM + nx * THICK, hy - fy * PALM + ny * THICK, hz - fz * PALM + nz * THICK, 0.45, -0.75, 0.5)
    const { palm } = arm
    const j = arm.c * 3
    bones.point(arm.c, bones.p[j], bones.p[j + 1], bones.p[j + 2], palm[0], palm[1], palm[2], 0, 0, -1, fx, fy, fz, ax, ay, az)
    bones.spin(arm.grip, 0, 0, -1.75)
  }

  #reach(dt: number) {
    const { own, left, bones } = this
    const arm = this.arms[1]
    const pace = this.handy
    const x = own.pull(LEFT, left.x, pace, 0.85, dt)
    const y = own.pull(LEFT + 1, left.y, pace, 0.85, dt)
    const z = own.pull(LEFT + 2, left.z, pace, 0.85, dt)
    this.#limb(arm, x, y, z, -0.45, -0.75, 0.5)
    bones.follow(arm.c)
    const fist = own.pull(SHUT, this.fist, 9, 1, dt)
    bones.spin(arm.c, 0, 0.25 + 0.1 * fist, 0.1)
    bones.spin(arm.grip, 0, 0, lerp(0.35, 1.6, fist))
  }

  #limb(arm: Arm, tx: number, ty: number, tz: number, px: number, py: number, pz: number) {
    const { bones } = this
    const { a, b, c, l1, l2, upper, lower } = arm
    const j = a * 3
    bones.carry(bones.parent[a], bones.joint[j], bones.joint[j + 1], bones.joint[j + 2], v)
    let ex = tx - v[0]
    let ey = ty - v[1]
    let ez = tz - v[2]
    const far = Math.hypot(ex, ey, ez) || 1
    ex /= far
    ey /= far
    ez /= far
    const d = clamp(far, Math.abs(l1 - l2) + 0.06, (l1 + l2) * 0.995)
    const near = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const out = Math.sqrt(Math.max(0, l1 * l1 - near * near))
    const flat = px * ex + py * ey + pz * ez
    px -= ex * flat
    py -= ey * flat
    pz -= ez * flat
    const size = Math.hypot(px, py, pz) || 1
    px /= size
    py /= size
    pz /= size
    const kx = ex * near + px * out
    const ky = ey * near + py * out
    const kz = ez * near + pz * out
    bones.point(a, v[0], v[1], v[2], upper[0], upper[1], upper[2], 0, 0, 1, kx, ky, kz, px, py, pz)
    const ox = v[0] + kx
    const oy = v[1] + ky
    const oz = v[2] + kz
    const wx = v[0] + ex * d
    const wy = v[1] + ey * d
    const wz = v[2] + ez * d
    bones.point(b, ox, oy, oz, lower[0], lower[1], lower[2], 0, 0, 1, wx - ox, wy - oy, wz - oz, px, py, pz)
    bones.p[c * 3] = wx
    bones.p[c * 3 + 1] = wy
    bones.p[c * 3 + 2] = wz
  }

  #head(dt: number) {
    const { own, bones, quick } = this
    const { neck, head, eyeR, eyeL, lidR, lidL, browR, browL, smile, talk } = this.#i
    const yaw = own.pull(YAW, this.face, quick, 0.85, dt)
    const pitch = own.pull(PITCH, this.nod, quick, 0.85, dt)
    const roll = own.pull(ROLL, this.tilt, quick, 0.8, dt)
    bones.spin(neck, yaw * NECK, pitch * 0.45, roll * 0.5)
    bones.spin(head, yaw * (1 - NECK), pitch * 0.55, roll * 0.5)
    this.#wait -= dt
    if (this.#wait < 0) {
      this.#blink = 0.17
      this.#wait = this.#random() < 0.16 ? 0.28 : 2 + this.#random() * 3.6
    }
    this.#blink -= dt
    const shut = this.#blink > 0 ? Math.sin(Math.PI * clamp(this.#blink / 0.17, 0, 1)) : 0
    const lid = own.pull(LID, this.lid, 14, 1, dt)
    const drop = -Math.max(lid, shut) * 1.02 + Math.max(0, -Math.max(lid, shut)) * -0.55
    const ex = own.pull(EYEX, this.#ex, 22, 1, dt)
    const ey = own.pull(EYEY, this.#ey, 22, 1, dt)
    bones.spin(eyeR, ex, ey, 0)
    bones.spin(eyeL, ex, ey, 0)
    const low = drop + ey * 0.6
    bones.spin(lidR, 0, low, 0)
    bones.spin(lidL, 0, low, 0)
    const brow = own.pull(BROW, this.brow, 12, 0.8, dt)
    bones.lift[browR * 3 + 1] = bones.lift[browL * 3 + 1] = brow * 0.026
    bones.spin(browR, 0, 0, -brow * 0.12)
    bones.spin(browL, 0, 0, brow * 0.12)
    const glad = own.pull(SMILE, this.smile, 9, 0.9, dt)
    bones.swell[smile] = 1 + glad * 0.16
    bones.lift[smile * 3 + 1] = glad * 0.006
    bones.swell[talk] = Math.max(0.02, own.pull(TALK, this.talk, 26, 0.9, dt))
  }

  #cloth(dt: number) {
    const { own, bones, gait } = this
    const { scarf1, scarf2, bag, hood, tip } = this.#i
    const turned = wrapAngle(this.yaw - this.#was) / Math.max(dt, 1e-3)
    this.#was = this.yaw
    const lag = own.pull(LAG, clamp(turned * 0.12, -0.7, 0.7), 7, 0.45, dt)
    const nod = own.pull(NOD, clamp(this.speed * 0.12, -0.3, 0.4) + own.pace[PITCH] * 0.05, 7, 0.4, dt)
    const beat = Math.sin(2 * TAU * gait.clock) * own.at[GO]
    const bow = own.at[BOW]
    bones.spin(scarf1, -lag * 0.35, bow * 0.95 + beat * 0.05, -lag * 0.4)
    bones.spin(scarf2, -lag * 0.3, bow * 0.3 + beat * 0.08, -lag * 0.4)
    bones.spin(bag, 0, bow * 0.3 + beat * 0.06, lag * 0.3 + Math.sin(TAU * gait.clock) * 0.05 * own.at[GO])
    const down = own.pull(HOOD, this.hood, 8, 0.75, dt)
    bones.spin(hood, own.at[YAW] * 0.12 * (1 - down), down * 1.66 + own.at[PITCH] * 0.2 * (1 - down), 0)
    bones.swell[hood] = 1 - 0.2 * down
    bones.spin(tip, -lag, nod * 0.8 - 0.05, -lag * 0.5)
  }

  #swing(dt: number) {
    const { bones, lamp } = this
    const bob = this.#bob
    const { staff, lamp: i } = this.#i
    const { joint } = bones
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    bones.carry(staff, joint[i * 3], joint[i * 3 + 1], joint[i * 3 + 2], v)
    const hx = this.x + v[0] * c + v[2] * s
    const hy = this.y + v[1]
    const hz = this.z - v[0] * s + v[2] * c
    if (this.#still || Math.hypot(bob[0] - hx, bob[1] - hy, bob[2] - hz) > 1.5) {
      bob[0] = bob[3] = hx
      bob[1] = bob[4] = hy - HANG
      bob[2] = bob[5] = hz
      this.#still = false
    }
    const steps = dt > 0.02 ? 2 : 1
    const h = dt / steps
    const keep = Math.exp(-3.4 * h)
    for (let k = 0; k < steps; k++) {
      for (let a = 0; a < 3; a++) {
        const now = bob[a]
        bob[a] = now + clamp((now - bob[a + 3]) * keep, -0.12, 0.12) - (a === 1 ? 9.8 * h * h : 0)
        bob[a + 3] = now
      }
      const dx = bob[0] - hx
      const dy = bob[1] - hy
      const dz = bob[2] - hz
      const flat = Math.hypot(dx, dz) || 1e-6
      const out = Math.min(flat / (Math.hypot(flat, dy) || 1), SWING)
      bob[0] = hx + (dx / flat) * out * HANG
      bob[1] = hy - Math.sqrt(1 - out * out) * HANG
      bob[2] = hz + (dz / flat) * out * HANG
    }
    lamp.x = bob[0]
    lamp.y = bob[1]
    lamp.z = bob[2]
    const ux = hx - bob[0]
    const uz = hz - bob[2]
    bones.way(staff, 0, 0, -1, w)
    bones.point(i, v[0], v[1], v[2], 0, 1, 0, 0, 0, -1, ux * c - uz * s, hy - bob[1], ux * s + uz * c, w[0], w[1], w[2])
  }
}
