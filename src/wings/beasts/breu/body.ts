import type { Puppet } from '../../../life/skin/puppet.ts'
import { Extra, type Pose } from '../../draw/extra.ts'
import { Lids } from '../../draw/lids.ts'
import { FUSE, LOOK, NIGHT, RIM } from '../../draw/signs.ts'
import type { Stage } from '../../draw/stage.ts'
import { twist } from '../../draw/turn.ts'
import { TAU, attitude, clamp, damp, ease, lerp, rotate, seeded, wrapAngle } from '../../math.ts'
import type { Field } from '../field.ts'
import type { Agility } from '../flyer.ts'
import { Gaze } from '../gaze.ts'
import { Lag } from '../lag.ts'
import { Limb, blend, twine, undone } from '../limb.ts'
import { Springs } from '../spring.ts'
import { Face } from './face.ts'
import { Wing, type Solid } from './wing.ts'

export const BREU_BONES = [
  'body', 'chest', 'hips', 'neck1', 'neck2', 'head', 'jaw', 'nose', 'browR', 'browL', 'liduR', 'liduL', 'liddR', 'liddL', 'lipR', 'lipL',
  'ant1R', 'ant1L', 'ant2R', 'ant2L', 'ant3R', 'ant3L', 'tipR', 'tipL', 'wing1R', 'wing1L', 'wing2R', 'wing2L', 'wing3R', 'wing3L', 'wing4R', 'wing4L',
  'fore1R', 'fore1L', 'fore2R', 'fore2L', 'fore3R', 'fore3L', 'hind1R', 'hind1L', 'hind2R', 'hind2L', 'hind3R', 'hind3L', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'blade', 'end'
] as const
export type BreuBones = Record<(typeof BREU_BONES)[number], number>

export const SIZE = 3
export const TALL = 1.7
export const LOW = 1.02
export const SITS = 1.2
export const LIES = 0.84
export const BOWS = 1.24
export const BACK = 0.74
export const SOLEMN: Agility = { span: 6.6, belly: 2.6, cruise: 13.5, slow: 6, fast: 36, turn: 1.1, climb: 0.88, bank: 1.12, push: 11.5 }

const WING = [['wing1R', 'wing2R', 'wing3R', 'wing4R'], ['wing1L', 'wing2L', 'wing3L', 'wing4L']] as const
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'] as const
const FORE = [['fore1R', 'fore2R', 'fore3R'], ['fore1L', 'fore2L', 'fore3L']] as const
const HIND = [['hind1R', 'hind2R', 'hind3R'], ['hind1L', 'hind2L', 'hind3L']] as const
const ANT = [['ant1R', 'ant2R', 'ant3R'], ['ant1L', 'ant2L', 'ant3L']] as const
const FOLDED = [[0.6, -1.25, 0.28], [0, 2.34, 0], [0, -2.44, 0], [0, -0.12, 0]]
const TUCKED = [[-0.05, -0.42, 0.1], [0, -0.42, -0.06], [0, -0.32, -0.06], [0, -0.2, 0]]
const OPENED = [[0.05, 0.12, 0.62], [0, 0.04, 0.02], [0, -0.08, -0.12], [0, -0.1, -0.12]]
const WRAPPED = [[-1.25, 0.1, 1.35], [0, 0.05, 1.5], [0, 0.1, 1.3], [0, 0.1, 1.05]]
const FLAT = [[0.02, 0.1, -0.1], [0, 0.02, 0.05], [0, -0.06, 0.02], [0, -0.08, -0.04]]
const COILED = [-0.2, -0.42, -0.5, -0.55, -0.5]
const SWING = [0.6, 0.38, 0.36, 0.42]
const REST = [0.17, 0, -0.07, -0.08]
const GATHER = 4.5
const SHOULDER = [0.56 / SIZE, -0.05 / SIZE, -1.15 / SIZE]
const HIP = [0.46 / SIZE, 0, 1.2 / SIZE]
const CHEST = [0, 0.1 / SIZE, -0.35 / SIZE]
const RUMP = [0, 0.08 / SIZE, 0.45 / SIZE]
const STEPS = [
  [0.74, -1.46],
  [-0.74, -1.46],
  [0.7, 1.2],
  [-0.7, 1.2]
]
const SIT_STEPS = [
  [0.5, -1.06],
  [-0.5, -1.06],
  [0.92, 0.42],
  [-0.92, 0.42]
]
const LIE_STEPS = [
  [0.66, -2.05],
  [-0.66, -2.05],
  [1.02, 0.62],
  [-1.02, 0.62]
]
const BOW_STEPS = [
  [0.86, -2.1],
  [-0.86, -2.1],
  [0.76, 1.1],
  [-0.76, 1.1]
]
const ANKLE = [0.32, 0.42]
const HEEL = [0.24, 0.25]

const DIALS = {
  power: [5, 0.9, 0.7], fold: [5.4, 0.8, 0], tuck: [7.5, 0.72, 0], crouch: [9, 0.52, 0.2], jaw: [17, 0.62, 0], lids: [7, 0.9, 0.05], hunt: [5, 0.9, 0], heat: [5, 0.95, 0],
  flare: [8, 0.62, 0], tilt: [4.2, 0.55, 0], droop: [4.2, 0.85, 0], lean: [5, 0.8, 0], rear: [5, 0.7, 0], sit: [6, 0.62, 0], lie: [4.4, 0.72, 0], curl: [3.2, 0.8, 0], bow: [7.5, 0.5, 0],
  wag: [4, 0.9, 0], spread: [6.5, 0.6, 0], wrap: [15, 0.9, 0], perk: [7, 0.45, 0.2], fork: [9, 0.5, 0], brow: [9, 0.7, 0], slant: [9, 0.8, 0], squint: [8, 0.8, 0], grin: [7, 0.7, 0.25],
  snarl: [10, 0.8, 0], pupil: [8, 0.6, 0.55], arch: [5, 0.7, 0], glow: [7, 0.8, 0], stars: [4, 0.9, 0], night: [16, 1, 0], over: [4, 0.75, 0], paw: [9, 0.6, 0]
} as const satisfies Record<string, readonly [quick: number, calm: number, rest: number]>
type Dial = keyof typeof DIALS
const NAMES = Object.keys(DIALS) as Dial[]
const AT = Object.fromEntries(NAMES.map((name, i) => [name, i])) as Record<Dial, number>
const QUICK = NAMES.map((name) => DIALS[name][0])
const CALM = NAMES.map((name) => DIALS[name][1])

export type BreuWish = Record<Exclude<Dial, 'fold'>, number> & { pace: number; stand: number }

const BEATS = [0.52, 0.6, 0.04, 0.12]
const low = ({ y, t, ay, lift }: Foot, fast: boolean) => (t < 1 ? Math.min(y, ay) : y - (lift > 0 && fast ? lift : 0))
const calm = () => Object.assign(Object.fromEntries(NAMES.filter((name) => name !== 'fold').map((name) => [name, DIALS[name][2]])), { pace: 1, stand: 0 }) as BreuWish
const EASY = calm()

interface Foot {
  x: number
  y: number
  z: number
  ax: number
  ay: number
  az: number
  bx: number
  by: number
  bz: number
  t: number
  lift: number
}

type Floor = (x: number, z: number) => number

const quat = new Float32Array(4)
const back = new Float32Array(4)
const flat = new Float32Array(4)
const seat = new Float32Array(3)
const joint = new Float32Array(3)
const target = new Float32Array(3)
const parent = new Float32Array(4)
const chain = new Float32Array(4)
const full = new Float32Array(4)
const own = new Float32Array(4)

export class BreuBody {
  readonly extra = new Extra('breu', 0)
  readonly flyer: Wing
  readonly springs = new Springs(NAMES.length)
  readonly random = seeded(9091)
  readonly wish = calm()
  readonly gaze: Gaze
  readonly face = new Face()
  readonly feet: Foot[] = STEPS.map(() => ({ x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, t: 1, lift: 0 }))
  fade = 0
  standing = 0
  far = 0
  pitch = 0
  roll = 0
  beat = 0
  spin = 0
  bank = 0
  twirl = 0
  charge = 0
  bolt = 0
  run = 0
  rim = 1
  dark = 0
  #banked = 0
  #bones: BreuBones
  #limbs: Limb[]
  #phase = 0
  #breath = 0
  #time = 0
  #tail = new Lag(TAIL.length)
  #whip = new Lag(3)
  #lids = new Lids(this.random, 6)
  #lift = 0
  #x = 0
  #z = 0
  #shake = -1
  #stride = 0
  #wagged = 0
  #ripple = 1.4
  #turned = 0
  #tipped = 0
  #jitter = 0
  #pose: Pose = (puppet) => this.#bend(puppet)

  constructor(field: Field, bones: BreuBones, solid: Solid = field) {
    this.#bones = bones
    this.flyer = new Wing(field, SOLEMN, solid)
    this.gaze = new Gaze(bones.chest, [bones.neck1, bones.neck2], bones.head, [0.32, 0.36], 2.2)
    this.face.bind((name) => bones[name as keyof BreuBones])
    const b = bones
    const limb = (upper: number, lower: number, a: number[], c: number[], ahead: number) => {
      const t = [a[0] + c[0], a[1] + c[1]]
      return new Limb(upper, lower, a.map((v) => v / SIZE), c.map((v) => v / SIZE), [t[1] * ahead, -t[0] * ahead, 0])
    }
    this.#limbs = [
      limb(b.fore1R, b.fore2R, [0.18, -0.81, 0.23], [0, -0.54, -0.34], 1),
      limb(b.fore1L, b.fore2L, [-0.18, -0.81, 0.23], [0, -0.54, -0.34], 1),
      limb(b.hind1R, b.hind2R, [0.26, -0.72, -0.38], [-0.02, -0.58, 0.58], -1),
      limb(b.hind1L, b.hind2L, [-0.26, -0.72, -0.38], [0.02, -0.58, 0.58], -1)
    ]
    NAMES.forEach((name, i) => this.springs.set(i, DIALS[name][2]))
  }

  easy() {
    Object.assign(this.wish, EASY)
  }

  dial(name: Dial) {
    return this.springs.at[AT[name]]
  }

  set(name: Dial, value: number) {
    this.springs.set(AT[name], value)
  }

  get high() {
    const { at } = this.springs
    const base = lerp(TALL, LOW, clamp(at[AT.crouch], -0.25, 1.35))
    const sat = lerp(base, SITS, clamp(at[AT.sit], 0, 1.1))
    const lain = lerp(sat, LIES, clamp(at[AT.lie], 0, 1.15))
    return lerp(lerp(lain, BOWS, clamp(at[AT.bow], 0, 1.1)), BACK, clamp(at[AT.over], 0, 1))
  }

  get heave() {
    return -Math.sin(this.#phase - 0.4) * this.springs.at[AT.power] * (1 - this.standing) * 0.5
  }

  get hunting() {
    return this.springs.at[AT.hunt]
  }

  get heat() {
    return this.springs.at[AT.heat]
  }

  get shaking() {
    return this.#shake >= 0
  }

  settle(stand: number) {
    const { springs, flyer } = this
    this.standing = stand
    springs.set(AT.fold, stand)
    springs.set(AT.power, stand ? 0 : 0.7)
    for (const name of ['tuck', 'flare', 'sit', 'lie', 'curl', 'bow', 'over', 'wrap', 'spread'] as const) springs.set(AT[name], 0)
    this.pitch = flyer.pitch
    this.roll = flyer.roll
    this.#tail.clear()
    this.#whip.clear()
    this.gaze.settle(flyer.yaw, 0)
  }

  look(x: number, y: number, z: number, dt: number, quick = 4.6, strong = 1) {
    const { spot, yaw } = this.flyer
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const dx = x - spot[0] + s * 2.8
    const dy = y - spot[1] - 1
    const dz = z - spot[2] + c * 2.8
    const way = Math.atan2(-dx, -dz)
    this.gaze.aim(strong < 1 ? wrapAngle(yaw + wrapAngle(way - yaw) * strong) : way, clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.2, 1), quick, 0.9, dt)
  }

  ahead(dt: number, turn = 0, tip = 0, quick = 3.4) {
    const { yaw, pitch } = this.flyer
    this.gaze.aim(yaw + turn, pitch * 0.55 + tip, quick, 0.92, dt)
  }

  shake() {
    if (this.#shake < 0) this.#shake = 0
  }

  flicker(by = 1) {
    this.#jitter = Math.max(this.#jitter, by)
  }

  ripple() {
    if (this.#ripple > 1.3) this.#ripple = -0.2
  }

  #step(i: number, out: Float32Array | number[]) {
    const { at } = this.springs
    const sit = clamp(at[AT.sit], 0, 1)
    const lie = clamp(at[AT.lie], 0, 1)
    const bow = clamp(at[AT.bow], 0, 1)
    for (let k = 0; k < 2; k++) out[k] = lerp(lerp(lerp(STEPS[i][k], SIT_STEPS[i][k], sit), LIE_STEPS[i][k], lie), BOW_STEPS[i][k], bow)
  }

  plant(floor: Floor) {
    const { spot, yaw } = this.flyer
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    this.feet.forEach((foot, i) => {
      this.#step(i, step)
      foot.x = spot[0] + c * step[0] + s * step[1]
      foot.z = spot[2] + c * step[1] - s * step[0]
      foot.y = floor(foot.x, foot.z)
      foot.t = 1
      foot.lift = 0
    })
    this.#x = spot[0]
    this.#z = spot[2]
  }

  carry(x: number, y: number, z: number) {
    const { spot } = this.flyer
    spot[0] += x
    spot[1] += y
    spot[2] += z
    this.#x += x
    this.#z += z
    for (const foot of this.feet) {
      foot.x += x
      foot.y += y
      foot.z += z
      foot.ax += x
      foot.ay += y
      foot.az += z
      foot.bx += x
      foot.by += y
      foot.bz += z
    }
  }

  walk(dt: number, floor: Floor, hurry = 1) {
    const { feet, flyer } = this
    const { spot, yaw } = flyer
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const vx = (spot[0] - this.#x) / Math.max(dt, 1e-3)
    const vz = (spot[2] - this.#z) / Math.max(dt, 1e-3)
    this.#x = spot[0]
    this.#z = spot[2]
    const pace = Math.hypot(vx, vz)
    const long = 0.4 / (1 + pace * 0.16) / hurry
    let worst = 0.36 + Math.min(0.5, pace * 0.12)
    let pick = -1
    for (let i = 0; i < 4; i++) {
      const foot = feet[i]
      this.#step(i, step)
      const lead = foot.t < 1 ? 0.3 : 0.22
      const x = spot[0] + c * step[0] + s * step[1] + vx * lead
      const z = spot[2] + c * step[1] - s * step[0] + vz * lead
      if (foot.t < 1) {
        foot.bx = x
        foot.bz = z
        foot.by = floor(x, z)
        foot.t = Math.min(1, foot.t + dt / long)
        const k = ease(0, 1, foot.t)
        foot.x = lerp(foot.ax, foot.bx, k)
        foot.z = lerp(foot.az, foot.bz, k)
        foot.lift = Math.sin(Math.PI * foot.t)
        foot.y = lerp(foot.ay, foot.by, k) + foot.lift * (i < 2 ? 0.5 : 0.36)
        continue
      }
      foot.lift = 0
      const gap = Math.hypot(x - foot.x, z - foot.z)
      if (gap > worst && feet[i ^ 1].t >= 1 && feet[i ^ 2].t >= 1) {
        worst = gap
        pick = i
      }
    }
    if (pick >= 0) {
      const foot = feet[pick]
      foot.ax = foot.x
      foot.ay = foot.y
      foot.az = foot.z
      foot.t = 0
    }
    this.#level(dt, 11)
    const [a, b] = feet
    this.#lift += ((a.t < 1 ? 1 : 0) - (b.t < 1 ? 1 : 0) - this.#lift) * damp(8, dt)
  }

  #level(dt: number, quick: number, bounce = 0) {
    const { flyer, feet } = this
    const fast = this.run > 0.5
    const a = low(feet[0], fast)
    const b = low(feet[1], fast)
    const d = low(feet[2], fast)
    const e = low(feet[3], fast)
    const front = (a + b) / 2
    const rear = (d + e) / 2
    const soft = damp(9, dt)
    flyer.pitch += (clamp(Math.atan2(front - rear, 2.7), -0.95, 0.95) * 0.86 - flyer.pitch) * soft
    flyer.roll += (clamp(Math.atan2((a + d - b - e) / 2, 1.5), -0.5, 0.5) * 0.6 - flyer.roll) * soft
    flyer.spot[1] += ((front + rear) / 2 + this.high + bounce - flyer.spot[1]) * damp(quick, dt)
  }

  gallop(dt: number, floor: Floor, speed: number) {
    const { feet, flyer } = this
    const { spot, yaw } = flyer
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const time = clamp(8.4 / Math.max(speed, 1), 0.44, 0.9)
    this.#stride = (this.#stride + dt / time) % 1
    const p = this.#stride
    for (let i = 0; i < 4; i++) {
      const foot = feet[i]
      const u = (p + BEATS[i]) % 1
      const [out, along] = STEPS[i]
      const stand = 0.27
      const reach = 1.15
      const z = along + (i < 2 ? -0.35 : 0.1) + (u < stand ? lerp(-reach, reach, u / stand) : lerp(reach, -reach, ease(0, 1, (u - stand) / (1 - stand))))
      foot.lift = u < stand ? 0 : Math.sin((Math.PI * (u - stand)) / (1 - stand)) * (i < 2 ? 0.85 : 0.7)
      foot.x = spot[0] + c * out * 0.82 + s * z
      foot.z = spot[2] + c * z - s * out * 0.82
      foot.y = floor(foot.x, foot.z) + foot.lift
      foot.t = 1
      foot.ax = foot.x
      foot.az = foot.z
      foot.ay = foot.y
    }
    this.#x = spot[0]
    this.#z = spot[2]
    this.run = Math.min(1, this.run + dt * 5)
    this.#level(dt, 16, -0.1 + Math.abs(Math.sin((p + 0.02) * TAU)) * 0.34)
  }

  mouth(out: Float32Array | number[]) {
    const { spot } = this.flyer
    const { yaw, pitch } = this.gaze
    attitude(this.flyer.yaw, this.pitch, 0, quat)
    rotate(quat, 0, 0, 0.72, -2.4, seat, 0)
    const long = Math.cos(pitch) * 2.35
    out[0] = spot[0] + seat[0] - Math.sin(yaw) * long
    out[1] = spot[1] + this.heave + seat[1] + 0.1 + Math.sin(pitch) * 2.35
    out[2] = spot[2] + seat[2] - Math.cos(yaw) * long
    return out
  }

  tip(side: number, out: Float32Array | number[]) {
    const { spot, yaw } = this.flyer
    const wave = 0.12 + 1.2 * this.springs.at[AT.power] * Math.sin(this.#phase - 0.8)
    const lean = side * Math.min(1.3, wave) - this.roll
    const reach = 7.3
    attitude(yaw, this.pitch, 0, quat)
    rotate(quat, 0, side * Math.cos(lean) * reach, 0.5 + side * Math.sin(lean) * reach, 0.9, seat, 0)
    out[0] = spot[0] + seat[0]
    out[1] = spot[1] + this.heave + seat[1]
    out[2] = spot[2] + seat[2]
    return out
  }

  spring(by: number) {
    this.springs.kick(AT.crouch, by)
  }

  update(dt: number) {
    const { flyer, springs, wish, gaze } = this
    this.#time += dt
    this.standing = clamp(this.standing + clamp(wish.stand - this.standing, -dt * 3.2, dt * 2.6), 0, 1)
    for (let i = 0; i < NAMES.length; i++) {
      const name = NAMES[i]
      const goal = name === 'fold' ? wish.stand * (1 - clamp(wish.spread, 0, 1)) : name === 'power' ? wish.power * (1 - this.standing) : wish[name]
      springs.pull(i, goal, QUICK[i], CALM[i], dt)
    }
    const { at } = springs
    const power = at[AT.power]
    const before = this.#phase
    this.#phase += dt * TAU * lerp(0.4, 0.92, clamp(power, 0, 1.15)) * wish.pace
    this.beat = Math.floor((this.#phase - 1.9) / TAU) > Math.floor((before - 1.9) / TAU) && power > 0.3 && this.standing < 0.4 ? power : 0
    if (this.#phase > TAU * 64) this.#phase -= TAU * 64
    this.#tail.pull(-flyer.turning * 0.42 * (1 - this.standing), flyer.climbing * 0.36, 4.4, dt, 0.42)
    const turn = wrapAngle(gaze.yaw - this.#turned) / Math.max(dt, 1e-3)
    const tip = (gaze.pitch - this.#tipped) / Math.max(dt, 1e-3)
    this.#turned = gaze.yaw
    this.#tipped = gaze.pitch
    this.#whip.pull(clamp(-turn * 0.16, -0.7, 0.7), clamp(tip * 0.16 + flyer.speed * 0.004, -0.6, 0.6), 9, dt, 0.7)
    const share = 1 - this.standing
    const bob = this.run > 0.01 ? Math.cos((this.#stride + 0.06) * TAU) * 0.17 * this.run : 0
    if (this.run > 0) this.run = Math.max(0, this.run - dt * 2.4)
    this.pitch = flyer.pitch + (at[AT.flare] * 0.7 + at[AT.lean] + Math.cos(this.#phase - 0.4) * 0.05 * power) * share + this.standing * (at[AT.sit] * 0.6 - at[AT.bow] * 0.36 + at[AT.rear] * 0.1) + bob
    this.#banked += (this.bank - this.#banked) * damp(2.6, dt)
    this.roll = flyer.roll + this.spin + this.#banked + Math.sin(this.#time * 0.93) * 0.018 * this.standing + this.#lift * 0.04 + at[AT.over] * Math.PI
    if (this.#shake >= 0) {
      this.#shake += dt
      if (this.#shake > 1.5) this.#shake = -1
    }
    this.#wagged += dt * lerp(1.7, 6.4, clamp(at[AT.wag], 0, 1))
    if (this.#ripple < 1.4) this.#ripple += dt * 1.5
    if (this.#jitter > 0) this.#jitter = Math.max(0, this.#jitter - dt * 2.4)
    this.#breath = (this.#breath + dt / lerp(lerp(4.4, 6.2, clamp(at[AT.lids], 0, 1)), 1.8, clamp(Math.max(at[AT.hunt], this.run), 0, 1))) % 1
    this.#mien(dt)
  }

  #mien(dt: number) {
    const { face, springs, extra, gaze } = this
    const { at } = springs
    const hunt = clamp(at[AT.hunt], 0, 1)
    const blink = this.#lids.tick(dt, hunt > 0.5 ? 6 : at[AT.lids] > 0.3 ? 1.6 : 4.2)
    face.shut = clamp(Math.max(blink, at[AT.lids]), 0, 1)
    face.squint = at[AT.squint]
    face.slant = at[AT.slant] + hunt * 0.7
    face.brow = at[AT.brow] - hunt * 0.3
    face.jaw = clamp(at[AT.jaw], 0, 1.1) * 0.62
    face.grin = at[AT.grin]
    face.snarl = at[AT.snarl]
    face.pupil = clamp(at[AT.pupil] - hunt * 0.7, 0, 1.1)
    face.glow = 0.86 + this.dark * 0.34 + at[AT.glow] * 0.7 + this.far * 0.5
    const signs = extra.signs!
    face.write(signs)
    const wing = 1 - clamp(at[AT.fold], 0, 1)
    signs[NIGHT] = clamp(Math.max(at[AT.night], ease(0.05, 0.4, this.fade)), 0, 1)
    signs[NIGHT + 1] = lerp(0.55, 1, wing) + at[AT.stars] * 0.7 + this.dark * 0.25
    signs[NIGHT + 2] = this.#time
    signs[NIGHT + 3] = 0.25 + this.dark * 0.5 + at[AT.stars] * 0.5
    const { charge, bolt } = this
    const lit = charge > 0.001
    signs[FUSE] = lit ? lerp(1.12, -0.2, clamp(charge, 0, 1)) : this.#ripple < 1.35 ? 1.1 - this.#ripple * 1.1 : 1.3
    signs[FUSE + 1] = lit ? 0.07 : 0.1
    signs[FUSE + 2] = Math.max(bolt, at[AT.glow] * 0.35, this.dark * 0.08)
    signs[FUSE + 3] = lit ? 1 : this.#ripple < 1.35 ? 0.34 : 0
    signs[LOOK + 1] = 1
    signs[LOOK + 2] = this.rim * (1 + this.far * 0.5)
    signs[LOOK + 3] = Math.max(bolt, charge * 0.5)
    signs[RIM + 3] = 1
    gaze.pitch = clamp(gaze.pitch, -1.35, 1.2)
  }

  show(stage: Stage) {
    const { flyer } = this
    const { spot, yaw } = flyer
    const shrink = 1 - ease(0.4, 1, this.fade)
    if (shrink < 0.02) return false
    this.extra.shut = GATHER * clamp(this.springs.at[AT.fold] * (1 - clamp(this.springs.at[AT.wrap], 0, 1)) + clamp(this.springs.at[AT.tuck], 0, 1) * 0.24, 0, 1)
    return stage.draw(this.extra, spot[0], spot[1] + this.heave, spot[2], SIZE * shrink, yaw + this.twirl, this.pitch, this.roll, this.#pose)
  }

  #bend(puppet: Puppet) {
    const b = this.#bones
    const { at } = this.springs
    const { flyer, standing: still } = this
    const air = 1 - still
    const phase = this.#phase + Math.sin(this.#phase) * 0.26
    const time = this.#time
    const power = at[AT.power]
    const flare = at[AT.flare]
    const hunt = clamp(at[AT.hunt], 0, 1.1)
    const sit = clamp(at[AT.sit], 0, 1.1)
    const lie = clamp(at[AT.lie], 0, 1.1)
    const bow = clamp(at[AT.bow], 0, 1.1)
    const over = clamp(at[AT.over], 0, 1)
    const wrapped = clamp(at[AT.wrap], 0, 1)
    const curl = at[AT.curl]
    const swell = Math.sin(this.#breath * TAU - 0.6)
    const nod = Math.cos(phase - 0.8) * 0.06 * power
    const run = this.run * Math.sin((this.#stride + 0.12) * TAU)
    const arch = at[AT.arch] - run * 0.55
    twist(puppet, b.chest, swell * 0.02 + nod * 0.6 + at[AT.rear] * 0.34 + arch * 0.22 - sit * 0.12 + bow * 0.1, clamp(flyer.turning * 0.13, -0.16, 0.16) * air + Math.sin(time * 0.93 + 0.7) * 0.03 * still + curl * 0.42, Math.sin(time * 0.93) * 0.04 * still + this.#lift * 0.07 * still + this.#shiver(3))
    twist(puppet, b.hips, -arch * 0.34 - nod * 0.4 + sit * 0.1 - bow * 0.12, -clamp(flyer.turning * 0.12, -0.16, 0.16) * air - curl * 0.42 + Math.sin(this.#wagged) * 0.1 * clamp(at[AT.wag], 0, 1.2), -this.#lift * 0.05 * still + this.#shiver(4))
    for (let side = 0; side < 2; side++) {
      const out = side ? -1 : 1
      this.#wing(puppet, side, phase - side * 0.05, out)
      this.#antenna(puppet, side, out, hunt, nod)
      this.#dangle(puppet, side, out, phase, power, flare, over)
    }
    const held = still * (1 - over)
    if (held > 0.001) this.#stand(puppet, held)
    this.gaze.pose(puppet, flyer.yaw, this.pitch, this.roll, at[AT.tilt] + this.#shiver(0) * 1.3, at[AT.droop] - at[AT.rear] * 0.7 + over * 2.3 + wrapped * 0.5, lerp(0.9, 1, still) * (1 - over))
    this.face.pose(puppet)
    this.#trail(puppet, phase, power, flare, still, sit, lie, bow, curl)
  }

  #shiver(i: number) {
    const local = this.#shake - i * 0.075
    if (this.#shake < 0 || local < 0 || local > 0.8) return 0
    return Math.sin((local / 0.8) * Math.PI) * Math.sin(local * 36) * 0.3
  }

  #trail(puppet: Puppet, phase: number, power: number, flare: number, still: number, sit: number, lie: number, bow: number, curl: number) {
    const b = this.#bones
    const { at } = this.springs
    const time = this.#time
    const hunt = clamp(at[AT.hunt], 0, 1)
    const wag = clamp(at[AT.wag], 0, 1.3)
    const coil = clamp(at[AT.wrap], 0, 1)
    for (let i = 0; i < TAIL.length; i++) {
      const wave = Math.sin(phase - 1 - i * 0.62) * 0.085 * power
      const drift = Math.sin(time * (0.9 + hunt * 1.4) - i * 0.8) * (0.04 + still * 0.1 + hunt * 0.05) * (1 - lie * 0.5)
      const swish = Math.sin(this.#wagged - i * 0.55) * wag * (0.1 + i * 0.045)
      const hang = still * lerp(lerp([0.15, 0.12, 0.02, -0.1, -0.15][i], [-0.5, -0.12, 0.02, 0.03, 0.03][i], sit), [0.2, 0.12, -0.12, -0.14, -0.05][i], lie) * (1 - bow) + bow * still * [-0.55, -0.35, -0.22, 0.1, 0.24][i] - this.run * 0.08
      const round = curl * -0.52 + sit * still * [0.1, 0.24, 0.34, 0.36, 0.34][i]
      twist(puppet, b[TAIL[i]], this.#tail.dip[i] * 0.52 + wave + hang + coil * COILED[i], this.#tail.sway[i] * 0.52 + drift + swish + round, this.#shiver(5 + i))
    }
    twist(puppet, b.blade, Math.sin(phase - 4.2) * 0.24 * power - flare * 0.35 - still * 0.05 * (1 - lie), Math.sin(this.#wagged - 3.2) * wag * 0.3 + this.#tail.sway[4] * 0.4 - curl * 0.3, clamp(-this.flyer.roll, -0.6, 0.6) * 0.6 * (1 - still) + this.#shiver(10))
  }

  #antenna(puppet: Puppet, side: number, out: number, hunt: number, nod: number) {
    const b = this.#bones
    const { at } = this.springs
    const time = this.#time
    const names = ANT[side]
    const perk = clamp(at[AT.perk] - hunt * 0.9 - this.run * 0.6, -1.2, 1.3)
    const fork = at[AT.fork]
    const twitch = Math.max(0, Math.sin(time * 1.27 + side * 2.4) - 0.93) * 5
    const buzz = this.#jitter * Math.sin(time * 61 + side * 2) * 0.16 + this.charge * Math.sin(time * 47 + side) * 0.03
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(time * 1.4 + side * 1.4 - i * 0.9) * 0.035 * (1 + i)
      const lift = -perk * (perk > 0 ? [0.3, 0.16, 0.1] : [0.38, 0.2, 0.12])[i] + Math.max(0, -perk) * [0.1, 0.02, -0.12][i]
      twist(puppet, b[names[i]], lift + this.#whip.dip[i] * 0.42 + sway + nod * 0.5 + twitch * (i ? 0.05 : -0.1) + buzz * (i + 1) * 0.5 - fork * [0.34, 0.1, 0.06][i], this.#whip.sway[i] * 0.42 + out * twitch * 0.1 * (side ? 1 : 0.6), -out * (fork * [0.34, 0.12, -0.1][i] + at[AT.droop] * [0.16, 0.12, 0.06][i] - perk * [0.02, 0.03, 0.02][i]) + this.#shiver(1) * (1 + i * 0.4))
    }
  }

  #wing(puppet: Puppet, side: number, phase: number, out: number) {
    const b = this.#bones
    const { at } = this.springs
    const time = this.#time
    const power = at[AT.power]
    const flare = at[AT.flare]
    const tuck = clamp(at[AT.tuck], -0.15, 1.1)
    const wrap = clamp(at[AT.wrap], 0, 1.05)
    const over = clamp(at[AT.over], 0, 1) * (1 - wrap)
    const spread = clamp(at[AT.spread], 0, 1.1) * (1 - wrap) * (1 - over)
    const fold = clamp(at[AT.fold], -0.05, 1.05) * (1 - wrap) * (1 - spread) * (1 - over)
    const open = (1 - clamp(fold, 0, 1)) * (1 - wrap) * (1 - spread) * (1 - over)
    const angel = over * Math.sin(time * 5.2) * 0.2
    const names = WING[side]
    const breath = Math.sin(time * 1.1 + side * 0.4) * 0.03
    const bump = this.run * Math.sin((this.#stride + 0.3) * TAU) * 0.1
    for (let i = 0; i < 4; i++) {
      const bone = b[names[i]]
      const wave = phase - i * 0.6
      const rise = Math.cos(wave)
      const up = Math.max(0, rise)
      const ripple = Math.sin(time * 7 + i * 1.6 + out) * 0.01 * (i + 1) * (0.3 + clamp(this.flyer.speed / 20, 0, 1.4))
      const lift = REST[i] + SWING[i] * power * Math.sin(wave) - (i ? 0.16 * power * up : 0) + ripple
      const x = open * (power * (i ? 0.07 : 0.22) * rise + flare * (i ? 0.06 : 0.42)) + open * tuck * TUCKED[i][0] + fold * FOLDED[i][0] + spread * OPENED[i][0] + wrap * WRAPPED[i][0] + over * FLAT[i][0]
      const y = open * (-(i ? 0.14 : 0.08) * power * up + flare * (i ? 0.02 : 0.24) + tuck * TUCKED[i][1]) + fold * FOLDED[i][1] + spread * OPENED[i][1] + wrap * WRAPPED[i][1] + over * FLAT[i][1] + (i ? angel * 0.2 : angel)
      const z = open * (lift * (1 - tuck * 0.7) + flare * [0.34, 0.12, 0.14, 0.12][i] + tuck * TUCKED[i][2]) + fold * (FOLDED[i][2] + (i ? 0 : breath + bump)) + spread * (OPENED[i][2] + breath * (i + 1)) + wrap * WRAPPED[i][2] + over * FLAT[i][2] + (i ? 0 : this.#shiver(3) * 0.7)
      twist(puppet, bone, x, 0, 0)
      twist(puppet, bone, 0, out * y, 0)
      twist(puppet, bone, 0, 0, out * z)
    }
  }

  #dangle(puppet: Puppet, side: number, out: number, phase: number, power: number, flare: number, over: number) {
    const b = this.#bones
    const time = this.#time
    const kick = over * Math.sin(time * 5 + side * 2.2) * 0.22
    const swing = Math.sin(phase - 1.3 + side * 0.5) * 0.06 * power
    const drop = clamp(flare, 0, 1)
    const front = FORE[side]
    const hind = HIND[side]
    const paw = clamp(this.springs.at[AT.paw], 0, 1.2)
    twist(puppet, b[front[0]], lerp(lerp(-0.95 + swing, 0.55, drop), 0.5 + kick, over) + paw * 0.6, 0, out * (0.02 + over * 0.12))
    twist(puppet, b[front[1]], lerp(lerp(1.75, 0.2, drop), 1.1 - kick, over), 0, 0)
    twist(puppet, b[front[2]], lerp(lerp(-1.1, 0.3, drop), -1.2, over), 0, 0)
    twist(puppet, b[hind[0]], lerp(lerp(-1.12 + swing, 0.25, drop), 0.45 - kick, over), 0, out * (0.03 + drop * 0.1 + over * 0.28))
    twist(puppet, b[hind[1]], lerp(lerp(-0.42, -0.25, drop), -1 + kick, over), 0, 0)
    twist(puppet, b[hind[2]], lerp(lerp(-0.85, 0.25, drop), -0.7, over), 0, 0)
  }

  #stand(puppet: Puppet, share: number) {
    const b = this.#bones
    const { spot, yaw } = this.flyer
    const { q } = puppet
    const { at } = this.springs
    const lifted = clamp(at[AT.paw], 0, 1)
    const reared = clamp(at[AT.rear] - 0.6, 0, 0.4) * 2.5
    attitude(yaw + this.twirl, this.pitch, this.roll, quat)
    undone(quat, 0, back)
    const rise = this.heave
    const blended = ease(0.05, 0.95, share)
    for (let i = 0; i < 4; i++) {
      const foot = this.feet[i]
      const hind = i > 1 ? 1 : 0
      const out = i & 1 ? -1 : 1
      const names = (hind ? HIND : FORE)[i & 1]
      const hold = (hind ? b.hips : b.chest) * 4
      const pivot = hind ? RUMP : CHEST
      const socket = hind ? HIP : SHOULDER
      const strong = blended * (hind ? 1 : (1 - reared) * (i === 0 ? 1 - lifted : 1))
      if (strong < 0.001) continue
      const toes = foot.lift * (hind ? 0.8 : 0.9)
      attitude(yaw + this.twirl, this.flyer.pitch * 0.8 - toes, 0, flat)
      rotate(flat, 0, 0, ANKLE[hind], HEEL[hind], seat, 0)
      rotate(back, 0, (foot.x + seat[0] - spot[0]) / SIZE, (foot.y + seat[1] - spot[1] - rise) / SIZE, (foot.z + seat[2] - spot[2]) / SIZE, target, 0)
      for (let k = 0; k < 4; k++) parent[k] = q[hold + k]
      rotate(parent, 0, socket[0] * out - pivot[0], socket[1] - pivot[1], socket[2] - pivot[2], joint, 0)
      for (let k = 0; k < 3; k++) target[k] -= joint[k] + pivot[k]
      this.#limbs[i].reach(puppet, target[0], target[1], target[2], out * (hind ? 0.25 : 0.18), 0, hind ? -1 : 1, strong, parent)
      twine(parent, 0, q, b[names[0]] * 4, chain, 0)
      twine(chain, 0, q, b[names[1]] * 4, full, 0)
      undone(full, 0, chain)
      twine(back, 0, flat, 0, full, 0)
      twine(chain, 0, full, 0, own, 0)
      blend(q, b[names[2]] * 4, own[0], own[1], own[2], own[3], strong)
    }
  }
}

const step = [0, 0]
