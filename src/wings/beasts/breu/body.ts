import type { Puppet } from '../../../life/skin/puppet.ts'
import { Extra, type Pose } from '../../draw/extra.ts'
import { Lids } from '../../draw/lids.ts'
import { CLOSE, FUSE, GRIP, LOOK, NIGHT, RIM } from '../../draw/signs.ts'
import type { Stage } from '../../draw/stage.ts'
import { twist } from '../../draw/turn.ts'
import { TAU, attitude, clamp, damp, ease, lerp, rotate, seeded, wrapAngle } from '../../math.ts'
import type { Field } from '../field.ts'
import type { Agility } from '../flyer.ts'
import { Lag } from '../lag.ts'
import { Limb, blend, twine, undone } from '../limb.ts'
import { Springs } from '../spring.ts'
import { Face } from './face.ts'
import { Neck } from './neck.ts'
import { Prop } from './prop.ts'
import { Wing, type Solid } from './wing.ts'

export const BREU_BONES = [
  'body', 'chest', 'hips', 'neck1', 'neck2', 'neck3', 'neck4', 'head', 'jaw', 'nose', 'browR', 'browL', 'liduR', 'liduL', 'liddR', 'liddL', 'lipR', 'lipL', 'cheekR', 'cheekL', 'tipR', 'tipL',
  'wing1R', 'wing1L', 'wing2R', 'wing2L', 'wing3R', 'wing3L', 'wing4R', 'wing4L', 'fin2R', 'fin2L', 'ray2R', 'ray2L', 'fin3R', 'fin3L', 'ray3R', 'ray3L', 'fin4R', 'fin4L', 'ray4R', 'ray4L',
  'fore1R', 'fore1L', 'fore2R', 'fore2L', 'fore3R', 'fore3L', 'hind1R', 'hind1L', 'hind2R', 'hind2L', 'hind3R', 'hind3L', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'blade', 'end'
] as const
export type BreuBones = Record<(typeof BREU_BONES)[number], number>

export const SIZE = 8.2
export const TALL = 4.45
export const LOW = 2.9
export const SITS = 3.7
export const LIES = 1.95
export const NAPS = 1.42
export const BOWS = 2.75
export const BACK = 2.4
export const FRAME = { long: 24.6, span: 39.2, wide: 7.2, shoulder: 5.9, head: 8, raised: 18.5, low: 1.6, cloak: 17.6, nose: 11.2, tail: 13.4, reach: 13.5 } as const
export const SOLEMN: Agility = { span: 18, belly: 7, cruise: 17, slow: 8, fast: 46, turn: 0.85, climb: 0.7, bank: 1, push: 12.5 }

const NECK = ['neck1', 'neck2', 'neck3', 'neck4'] as const
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'blade'] as const
const FORE = [['fore1R', 'fore2R', 'fore3R'], ['fore1L', 'fore2L', 'fore3L']] as const
const HIND = [['hind1R', 'hind2R', 'hind3R'], ['hind1L', 'hind2L', 'hind3L']] as const
const WING = [
  ['wing1R', 'wing2R', 'wing3R', 'wing4R', 'fin2R', 'ray2R', 'fin3R', 'ray3R', 'fin4R', 'ray4R'],
  ['wing1L', 'wing2L', 'wing3L', 'wing4L', 'fin2L', 'ray2L', 'fin3L', 'ray3L', 'fin4L', 'ray4L']
] as const
const SHAPES = ['fold', 'cloak', 'raise', 'flare', 'dive', 'nest', 'drape'] as const
const LAGS = [0, 0.55, 1.15, 1.7, 1.2, 1.8, 1.25, 1.85, 1.3, 1.9]
const SWING = [0.5, 0.2, 0.14, 0.24, 0.13, 0.22, 0.11, 0.2, 0.08, 0.17]
const REST = [0.1, 0.02, -0.03, -0.05, -0.03, -0.05, -0.03, -0.05, -0.03, -0.05]

const GLIDE = [-0.16, -0.1, -0.06, 0.02]
const STAND = [0.24, 0.16, -0.1, -0.32]
const HUNCH = [-0.46, -0.34, -0.12, 0.3]
const STALK = [-0.5, -0.2, 0.1, 0.34]
const TOWER = [-0.1, -0.2, -0.3, -0.24]
const COIL = [0.28, 0.22, -0.16, -0.38]
const REST_NECK = [-0.52, -0.28, 0.12, 0.3]

const TRAIL = [0.02, 0.02, 0.01, 0, -0.02, 0]
const HANG = [0.3, 0.22, 0.03, -0.15, -0.2, -0.16]
const PLOP = [0.02, 0.14, 0.04, -0.08, -0.06, -0.04]
const NAP_TAIL = [-0.5, -0.56, -0.56, -0.5, -0.62, -0.9]
const NAP_DROP = [0.12, 0.2, 0.06, -0.12, 0.06, 0.3]
const FLY_FORE = [-0.72, 1.35, -0.9]
const FLY_HIND = [-0.95, -0.35, -0.6]
const LAND_FORE = [0.35, 0.2, 0.1]
const LAND_HIND = [0.25, -0.2, 0.2]

const GATHER = 6
const CHEST = [0, 0.2 / SIZE, -0.7 / SIZE]
const RUMP = [0, 0.2 / SIZE, 1.1 / SIZE]
const JOINTS = {
  fore: [[1.15, -0.35, -2.1], [1.95, -1.75, -1.35], [1.95, -3.3, -2.35]],
  hind: [[1, 0.1, 2.5], [1.95, -1.55, 1.2], [1.9, -2.35, 3.3]],
  wing: [[1.15, 1.35, -1.75], [4.65, 1.95, -0.45], [9.3, 2.2, -3]]
}
const SPINE = [[0, 0.2, 3.5], [0, 0.14, 5.3], [0, 0.08, 7.1], [0, 0.03, 8.8], [0, 0, 10.3], [0, 0, 11.6], [0, 0.7, 13.5]]
const LINKS = SPINE.slice(1).map((v, i) => v.map((c, k) => c - SPINE[i][k]))
const LONG = LINKS.map((v) => Math.hypot(...v))
const GIRTH = [0.9, 0.6, 0.38, 0.26, 0.24, 0.3]
const WALL = 1.7
const STEPS = [[1.95, -3.1], [-1.95, -3.1], [1.9, 2], [-1.9, 2]]
const SIT_STEPS = [[1.6, -2.9], [-1.6, -2.9], [2.5, 1.1], [-2.5, 1.1]]
const LIE_STEPS = [[2.3, -4.6], [-2.3, -4.6], [2.7, 1.7], [-2.7, 1.7]]
const NAP_STEPS = [[2.2, -4], [-1.4, -2.7], [2.7, 1.7], [-2.5, 1.4]]
const BOW_STEPS = [[2.3, -4.2], [-2.3, -4.2], [2, 2.2], [-2, 2.2]]
const CLOAK_STEPS = [[2.1, -2.9], [-2.1, -2.9], [2.25, 2.2], [-2.25, 2.2]]
const FIST = [5.47, -3.1]
const WRIST = 0.92
const ANKLE = [0.6, 1.55]
const HEEL = [0.75, 1.3]
const EDGE = [0.32, 0.22]
const SPLAY = [[1, 0.4, 0.8], [1, 0.5, -0.4]]
const SLUMP = [0, 0.7]
const CLENCH = [0.12, 0.5]
const SLIT = 0.16
const EXHALE = 0.3455
const STARE = 26
const SWELL = 2.4
const COVER = [-0.5, -0.3]
const HARD = 6
const BLOWS = [[0.24, 1], [0.32, 0.55], [0.41, 0.55], [0.52, 0.75]] as const
const SETTLED = 2.7
const HEAVES = 0.12
const CHIN = [-0.05, 0.025]
const TOSS = [-0.36, -0.22, -0.1, 0, 0.04, 0.1]
const SLAP = [0.26, 0.2, 0.14, 0.06, 0, -0.04]
const HASTE = 7
const WOKEN = 2.4
const DROP = 0.8
const HEAD = [2.35, -8.3]
const SNOUT = 2.7

const DIALS = {
  power: [3.6, 0.95, 0.7], fold: [3.4, 0.82, 0], tuck: [5, 0.8, 0], crouch: [5, 0.62, 0.2], jaw: [14, 0.66, 0], lids: [6, 0.95, 0.05], hunt: [4, 0.95, 0], heat: [4, 0.95, 0],
  flare: [5.4, 0.7, 0], tilt: [3, 0.7, 0], droop: [3, 0.9, 0], lean: [3.4, 0.85, 0], rear: [3.4, 0.8, 0], sit: [3.6, 0.72, 0], lie: [2.8, 0.8, 0], curl: [2.2, 0.9, 0], bow: [4.4, 0.7, 0],
  wag: [3, 0.9, 0], spread: [4.6, 0.52, 0], wrap: [6, 0.9, 0], perk: [5, 0.6, 0.2], fork: [7, 0.6, 0], brow: [7, 0.8, 0], slant: [7, 0.85, 0.4], squint: [7, 0.85, 0], grin: [5, 0.8, 0.1],
  snarl: [8, 0.8, 0], pupil: [8, 0.75, 0.3], arch: [4, 0.75, 0], glow: [6, 0.85, 0], stars: [4, 0.9, 0], night: [16, 1, 0], over: [4, 0.75, 0], paw: [5, 0.75, 0], cloak: [4.2, 0.68, 0]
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
const flatFloor = () => 0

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
  tilt: number
  lean: number
  hook: number
}

type Floor = (x: number, z: number) => number

const foot = (): Foot => ({ x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, t: 1, lift: 0, tilt: 0, lean: 0, hook: 0 })
const minus = (a: readonly number[], b: readonly number[]) => a.map((v, i) => (v - b[i]) / SIZE)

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
const share = new Float32Array(SHAPES.length)
const hung = new Float32Array(4)
const laid = new Float32Array(4)

export class BreuBody {
  readonly extra = new Extra('breu', 0)
  readonly flyer: Wing
  readonly springs = new Springs(NAMES.length)
  readonly random = seeded(9091)
  readonly wish = calm()
  readonly gaze: Neck
  readonly face = new Face()
  readonly feet: Foot[] = STEPS.map(foot)
  readonly fists: Foot[] = [foot(), foot()]
  readonly grip = new Float32Array(4)
  readonly holds: (readonly [x: number, z: number] | null)[] = [null, null, null, null]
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
  landed = -1
  weight = 0
  readonly blow = { x: 0, y: 0, z: 0, force: 0 }
  sigh = false
  #banked = 0
  #bones: BreuBones
  #limbs: Limb[]
  #poles: number[][]
  #props: Prop[]
  #poses: Float32Array[] | null = null
  #phase = 0
  #breath = 0
  #nap = 0
  #nod = 0
  #cape = 0
  #up = -1
  #since = -1
  #touched = false
  readonly #end = { x: 0, y: 0, z: 0 }
  #time = 0
  #tail = new Lag(TAIL.length)
  #lids = new Lids(this.random, 7)
  #lift = 0
  #x = 0
  #z = 0
  #shake = -1
  #stride = 0
  #wagged = 0
  #ripple = 1.4
  #below = new Float32Array(LINKS.length)
  #fresh = true
  #jitter = 0
  #idle = 4
  #sink = 0
  #sunk = 0
  #floor: Floor = flatFloor
  #snout = new Float32Array([0, HEAD[0], HEAD[1] - SNOUT])
  #skull = new Float32Array([0, HEAD[0], HEAD[1]])
  #spot = new Float32Array(3)
  #pose: Pose = (puppet) => this.#bend(puppet)

  constructor(field: Field, bones: BreuBones, solid: Solid = field) {
    this.#bones = bones
    this.flyer = new Wing(field, SOLEMN, solid)
    this.gaze = new Neck(bones.chest, NECK.map((name) => bones[name]), bones.head)
    this.face.bind((name) => bones[name as keyof BreuBones])
    this.#poles = []
    this.#limbs = [['fore1R', 'fore2R', JOINTS.fore, 1], ['fore1L', 'fore2L', JOINTS.fore, -1], ['hind1R', 'hind2R', JOINTS.hind, 1], ['hind1L', 'hind2L', JOINTS.hind, -1]].map((row) => {
      const [upper, lower, joints, side] = row as [keyof BreuBones, keyof BreuBones, number[][], number]
      const [a, b, c] = joints.map(([x, y, z]) => [x * side, y, z])
      const one = minus(b, a)
      const two = minus(c, b)
      const t = one.map((v, i) => v + two[i])
      const k = (one[0] * t[0] + one[1] * t[1] + one[2] * t[2]) / (t[0] ** 2 + t[1] ** 2 + t[2] ** 2)
      const pole = one.map((v, i) => v - t[i] * k)
      const size = Math.hypot(...pole)
      this.#poles.push(pole.map((v) => v / size))
      return new Limb(bones[upper], bones[lower], one, two, [t[1] * pole[2] - t[2] * pole[1], t[2] * pole[0] - t[0] * pole[2], t[0] * pole[1] - t[1] * pole[0]])
    })
    this.#props = WING.map((names, i) => {
      const [a, b, c] = JOINTS.wing.map(([x, y, z]) => [i ? -x : x, y, z])
      return new Prop(bones[names[0]], bones[names[1]], minus(b, a), minus(c, b))
    })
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
    const base = lerp(TALL, LOW, clamp(at[AT.crouch], -0.12, 1.2))
    const sat = lerp(base, SITS, clamp(at[AT.sit], 0, 1.1))
    const lain = lerp(sat, lerp(LIES, NAPS, this.#nap), clamp(at[AT.lie], 0, 1.05))
    return lerp(lerp(lain, BOWS, clamp(at[AT.bow], 0, 1.1)), BACK, clamp(at[AT.over], 0, 1)) - this.#sunk + HEAVES * this.#nap * this.breath
  }

  get heave() {
    return -Math.sin(this.#phase - 0.5) * this.springs.at[AT.power] * (1 - this.standing) * 0.95
  }

  get breath() {
    return Math.sin(this.#breath * TAU - 0.6)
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
    this.holds.fill(null)
    this.standing = stand
    springs.set(AT.fold, stand)
    springs.set(AT.power, stand ? 0 : 0.7)
    for (const name of ['tuck', 'flare', 'sit', 'lie', 'curl', 'bow', 'over', 'wrap', 'spread', 'cloak'] as const) springs.set(AT[name], 0)
    this.pitch = flyer.pitch
    this.roll = flyer.roll
    this.#sink = this.#sunk = this.#nap = this.#nod = this.#cape = 0
    this.#up = this.#since = -1
    this.#tail.clear()
    this.gaze.settle(flyer.yaw, 0)
  }

  look(x: number, y: number, z: number, dt: number, quick = 4.6, strong = 1) {
    const { spot, yaw } = this.flyer
    const dx = x - spot[0] + Math.sin(yaw) * 7
    const dy = y - spot[1] - this.#skull[1]
    const dz = z - spot[2] + Math.cos(yaw) * 7
    const way = Math.atan2(-dx, -dz)
    this.gaze.aim(strong < 1 ? wrapAngle(yaw + wrapAngle(way - yaw) * strong) : way, clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.2, 0.9), quick * 0.72, 0.95, dt)
  }

  ahead(dt: number, turn = 0, tip = 0, quick = 3.4) {
    const { yaw, pitch } = this.flyer
    this.gaze.aim(yaw + turn, pitch * 0.55 + tip, quick * 0.8, 0.95, dt)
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
    const cloak = clamp(at[AT.cloak], 0, 1)
    for (let k = 0; k < 2; k++) out[k] = lerp(lerp(lerp(lerp(STEPS[i][k], CLOAK_STEPS[i][k], cloak), SIT_STEPS[i][k], sit), lerp(LIE_STEPS[i][k], NAP_STEPS[i][k], this.#nap), lie), BOW_STEPS[i][k], bow)
  }

  #put(one: Foot, x: number, z: number, floor: Floor) {
    one.x = x
    one.z = z
    one.y = floor(x, z)
    one.t = 1
    one.lift = 0
  }

  plant(floor: Floor) {
    const { spot, yaw } = this.flyer
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    this.#floor = floor
    this.feet.forEach((one, i) => {
      this.#step(i, step)
      const hold = this.holds[i]
      this.#put(one, hold ? hold[0] : spot[0] + c * step[0] + s * step[1], hold ? hold[1] : spot[2] + c * step[1] - s * step[0], floor)
      this.#feel(one, i)
      one.lean = one.tilt
    })
    this.fists.forEach((one, i) => {
      const x = i ? -FIST[0] : FIST[0]
      this.#put(one, spot[0] + c * x + s * FIST[1], spot[2] + c * FIST[1] - s * x, floor)
    })
    this.#x = spot[0]
    this.#z = spot[2]
    this.#fresh = this.#touched = true
  }

  carry(x: number, y: number, z: number) {
    const { spot } = this.flyer
    spot[0] += x
    spot[1] += y
    spot[2] += z
    this.#x += x
    this.#z += z
    for (let i = 0; i < this.#below.length; i++) this.#below[i] += y
    for (const group of [this.feet, this.fists]) for (const one of group) {
      one.x += x
      one.y += y
      one.z += z
      one.ax += x
      one.ay += y
      one.az += z
      one.bx += x
      one.by += y
      one.bz += z
    }
  }

  #feel(one: Foot, i: number) {
    const { yaw } = this.flyer
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const floor = this.#floor
    const at = (d: number) => floor(one.x - s * d, one.z - c * d) - one.y
    const edge = EDGE[i > 1 ? 1 : 0]
    const ahead = at(edge - 0.06)
    const behind = at(edge - 0.9)
    one.hook = ahead > -0.3 && at(edge + 0.3) < -DROP * 0.7 && at(edge + 0.75) < -DROP ? 1 : 0
    one.tilt = Math.abs(ahead) < 0.55 && Math.abs(behind) < 0.55 ? Math.atan2(ahead - behind, 0.84) * 0.9 : 0
  }

  #raise(one: Foot) {
    one.ax = one.x
    one.ay = one.y
    one.az = one.z
    one.t = 0
  }

  #swing(one: Foot, x: number, z: number, dt: number, long: number, high: number, floor: Floor) {
    one.bx = x
    one.bz = z
    one.by = floor(x, z)
    one.t = Math.min(1, one.t + dt / long)
    const k = ease(0.05, 0.92, one.t)
    one.x = lerp(one.ax, one.bx, k)
    one.z = lerp(one.az, one.bz, k)
    one.lift = Math.sin(Math.PI * one.t ** 0.8)
    one.y = lerp(one.ay, one.by, k) + one.lift * high
    return one.t >= 1
  }

  walk(dt: number, floor: Floor, hurry = 1) {
    const { feet, flyer, fists } = this
    const { spot, yaw } = flyer
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const vx = (spot[0] - this.#x) / Math.max(dt, 1e-3)
    const vz = (spot[2] - this.#z) / Math.max(dt, 1e-3)
    this.#floor = floor
    this.#x = spot[0]
    this.#z = spot[2]
    this.landed = -1
    const pace = Math.hypot(vx, vz)
    const long = 0.62 / (1 + pace * 0.09) / hurry
    let worst = 0.85 + Math.min(1.3, pace * 0.16)
    let pick = -1
    this.#idle -= pace > 0.4 ? -dt : dt
    for (let i = 0; i < 4; i++) {
      const one = feet[i]
      this.#step(i, step)
      const lead = one.t < 1 ? 0.42 : 0.3
      const hold = this.holds[i]
      const x = hold ? hold[0] : spot[0] + c * step[0] + s * step[1] + vx * lead
      const z = hold ? hold[1] : spot[2] + c * step[1] - s * step[0] + vz * lead
      if (one.t < 1) {
        if (this.#swing(one, x, z, dt, long, i < 2 ? 1.05 : 0.8, floor)) {
          one.lift = 0
          this.#feel(one, i)
          this.landed = i
          this.weight = clamp(0.55 + pace * 0.07, 0, 1.2)
          this.#sink += 1.1 * this.weight
        }
        continue
      }
      one.lift = 0
      const gap = Math.hypot(x - one.x, z - one.z)
      if (gap > worst && feet[i ^ 1].t >= 1 && feet[i ^ 2].t >= 1) {
        worst = gap
        pick = i
      }
    }
    if (pick < 0 && this.#idle < 0 && feet.every((one) => one.t >= 1)) {
      this.#idle = 4 + this.random() * 6
      if (this.springs.at[AT.lie] < 0.2 && this.springs.at[AT.sit] < 0.2) pick = Math.floor(this.random() * 4)
    }
    if (pick >= 0) this.#raise(feet[pick])
    for (let i = 0; i < 2; i++) {
      const one = fists[i]
      const x = i ? -FIST[0] : FIST[0]
      const px = spot[0] + c * x + s * FIST[1] + vx * 0.34
      const pz = spot[2] + c * FIST[1] - s * x + vz * 0.34
      if (one.t < 1) {
        if (this.#swing(one, px, pz, dt, long * 1.25, 1.5, floor)) {
          one.lift = 0
          if (this.springs.at[AT.cloak] > 0.5) this.#sink += 0.5
        }
      } else if (Math.hypot(px - one.x, pz - one.z) > 1.5 && fists[1 - i].t >= 1) this.#raise(one)
    }
    this.#level(dt, 7)
    const [a, b] = feet
    this.#lift += ((a.t < 1 ? 1 : 0) - (b.t < 1 ? 1 : 0) - this.#lift) * damp(5, dt)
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
    const soft = damp(6, dt)
    flyer.pitch += (clamp(Math.atan2(front - rear, 5.1), -0.95, 0.95) * 0.86 - flyer.pitch) * soft
    flyer.roll += (clamp(Math.atan2((a + d - b - e) / 2, 3.9), -0.5, 0.5) * 0.6 - flyer.roll) * soft
    flyer.spot[1] += ((front + rear) / 2 + this.high + bounce - flyer.spot[1]) * damp(quick, dt)
  }

  gallop(dt: number, floor: Floor, speed: number) {
    const { feet, flyer } = this
    const { spot, yaw } = flyer
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const time = clamp(15 / Math.max(speed, 1), 0.72, 1.3)
    this.#floor = floor
    this.#stride = (this.#stride + dt / time) % 1
    this.landed = -1
    const p = this.#stride
    for (let i = 0; i < 4; i++) {
      const one = feet[i]
      const u = (p + BEATS[i]) % 1
      const [out, along] = STEPS[i]
      const stand = 0.27
      const reach = 2.5
      const z = along + (i < 2 ? -0.7 : 0.2) + (u < stand ? lerp(-reach, reach, u / stand) : lerp(reach, -reach, ease(0, 1, (u - stand) / (1 - stand))))
      const lift = u < stand ? 0 : Math.sin((Math.PI * (u - stand)) / (1 - stand)) * (i < 2 ? 1.7 : 1.4)
      if (one.lift > 0 && lift === 0) {
        this.landed = i
        this.weight = 1.2
      }
      one.lift = lift
      one.x = spot[0] + c * out * 0.82 + s * z
      one.z = spot[2] + c * z - s * out * 0.82
      one.y = floor(one.x, one.z) + lift
      one.t = 1
      one.ax = one.x
      one.az = one.z
      one.ay = one.y
    }
    this.#x = spot[0]
    this.#z = spot[2]
    this.run = Math.min(1, this.run + dt * 4)
    this.#level(dt, 13, -0.2 + Math.abs(Math.sin((p + 0.02) * TAU)) * 0.7)
  }

  #place(local: Float32Array, out: Float32Array | number[]) {
    const { spot, yaw } = this.flyer
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    out[0] = spot[0] + c * local[0] + s * local[2]
    out[1] = spot[1] + this.heave + local[1]
    out[2] = spot[2] + c * local[2] - s * local[0]
    return out
  }

  mouth(out: Float32Array | number[]) {
    return this.#place(this.#snout, out)
  }

  tip(side: number, out: Float32Array | number[]) {
    const { spot, yaw } = this.flyer
    const { at } = this.springs
    const lean = side * (0.06 + 0.72 * at[AT.power] * Math.sin(this.#phase - 0.9))
    const reach = 18.4 * (1 - clamp(at[AT.tuck], 0, 1) * 0.55)
    attitude(yaw, this.pitch, this.roll, quat)
    rotate(quat, 0, side * Math.cos(lean) * reach, 1.2 + side * Math.sin(lean) * reach, 1.4 + clamp(at[AT.tuck], 0, 1) * 7, seat, 0)
    out[0] = spot[0] + seat[0]
    out[1] = spot[1] + this.heave + seat[1]
    out[2] = spot[2] + seat[2]
    return out
  }

  spring(by: number) {
    if (by > HARD && this.#touched) this.#since = 0
    this.springs.kick(AT.crouch, by * 0.7)
  }

  update(dt: number) {
    const { flyer, springs, wish, gaze } = this
    this.#time += dt
    this.standing = clamp(this.standing + clamp(wish.stand - this.standing, -dt * 2.2, dt * 2), 0, 1)
    this.#rouse(dt)
    const heft = this.#crash(dt)
    this.#touched = false
    const up = this.#up
    const loose = up < 0 ? 1 : ease(0.95, 1.4, up)
    const opened = clamp(Math.max(wish.spread, wish.cloak), 0, 1) * loose
    for (let i = 0; i < NAMES.length; i++) {
      const name = NAMES[i]
      let goal = name === 'fold' ? wish.stand * (1 - opened) : name === 'power' ? wish.power * (1 - this.standing) : wish[name]
      if (up >= 0) {
        if (name === 'lie') goal = Math.max(goal, 1 - ease(0.4, 0.75, up))
        else if (name === 'spread' || name === 'cloak') goal *= loose
      }
      if (name === 'crouch') goal = Math.max(goal, 1.1 * heft)
      springs.pull(i, goal, name === 'cloak' && this.#since >= 0 ? HASTE : QUICK[i], CALM[i], dt)
    }
    const { at } = springs
    const power = at[AT.power]
    const before = this.#phase
    this.#phase += dt * TAU * lerp(0.36, 0.68, clamp(power, 0, 1.15)) * wish.pace
    this.beat = Math.floor((this.#phase - 1.9) / TAU) > Math.floor((before - 1.9) / TAU) && power > 0.3 && this.standing < 0.4 ? power : 0
    if (this.#phase > TAU * 64) this.#phase -= TAU * 64
    this.#tail.pull(-flyer.turning * 0.5 * (1 - this.standing * 0.4), flyer.climbing * 0.3, 2.8, dt, 0.4)
    const free = 1 - this.standing
    const bob = this.run > 0.01 ? Math.cos((this.#stride + 0.06) * TAU) * 0.13 * this.run : 0
    if (this.run > 0) this.run = Math.max(0, this.run - dt * 2)
    this.#sink += (-this.#sunk * 46 - this.#sink * 8.4) * dt
    this.#sunk = clamp(this.#sunk + this.#sink * dt, -0.2, 0.4)
    this.pitch = flyer.pitch + (at[AT.flare] * 0.6 + at[AT.lean] + Math.cos(this.#phase - 0.5) * 0.045 * power) * free + this.standing * (at[AT.sit] * 0.5 - at[AT.bow] * 0.12 + at[AT.rear] * 0.3 + at[AT.lean] * 0.5) + bob - 0.1 * this.#dive(0.14, 0.4, 0.55, 1.4) + (up < 0 ? 0 : 0.2 * ease(0.45, 1, up) * (1 - ease(1.3, 2.1, up)))
    this.#banked += (this.bank - this.#banked) * damp(2.2, dt)
    this.roll = flyer.roll + this.spin + this.#banked + Math.sin(this.#time * 0.47) * 0.014 * this.standing + this.#lift * 0.03 + at[AT.over] * Math.PI
    if (this.#shake >= 0) {
      this.#shake += dt * 0.7
      if (this.#shake > 1.5) this.#shake = -1
    }
    this.#wagged += dt * lerp(0.9, 3, clamp(at[AT.wag], 0, 1))
    if (this.#ripple < 1.4) this.#ripple += dt * 1.1
    if (this.#jitter > 0) this.#jitter = Math.max(0, this.#jitter - dt * 2.4)
    const held = this.#breath
    this.#breath = (held + dt / lerp(5.6, 2.6, clamp(Math.max(at[AT.hunt] * 0.7, this.run), 0, 1))) % 1
    this.sigh = held < EXHALE && this.#breath >= EXHALE
    this.#carriage()
    gaze.follow(flyer.yaw, this.pitch, dt)
    this.#mien(dt)
  }

  #rouse(dt: number) {
    const { at } = this.springs
    const low = this.wish.lie > 0.5
    if (this.#up >= 0) this.#up = low || this.#up > WOKEN ? -1 : this.#up + dt
    else if (this.#nap > 0.35 && !low) this.#up = 0
    const up = this.#up
    const asleep = clamp((at[AT.lie] * at[AT.curl]) / 0.8, 0, 1) * this.standing
    this.#nod += ((up < 0.16 ? (up < 0 ? asleep : this.#nod) : 0) - this.#nod) * damp(up < 0 ? 1.5 : 4.4, dt)
    this.#nap += ((up < 0 ? asleep : 1 - ease(0.4, 1.1, up)) - this.#nap) * damp(up < 0 ? 1.5 : 7, dt)
    this.#cape += ((up < 0 ? asleep : 1 - ease(0.85, 1.35, up)) - this.#cape) * damp(up < 0 ? 1.5 : 7, dt)
  }

  #crash(dt: number) {
    const { blow } = this
    const from = this.#since
    blow.force = 0
    if (from < 0) return 0
    const to = (this.#since = from > SETTLED || this.standing < 0.05 ? -1 : from + dt)
    for (let i = 0; i < BLOWS.length; i++) {
      const [when, force] = BLOWS[i]
      if (from >= when || to < when) continue
      if (!i) this.#sink += 1.5
      else if (i < 3 && this.springs.at[AT.cloak] < 0.5) continue
      const { spot, yaw } = this.flyer
      const { x, y, z } = i > 2 ? this.#end : i ? this.fists[i - 1] : { x: spot[0] - Math.sin(yaw) * 2.6, y: (this.feet[0].y + this.feet[1].y) / 2, z: spot[2] - Math.cos(yaw) * 2.6 }
      Object.assign(blow, { x, y, z, force })
    }
    return ease(0, 0.14, to) * (1 - ease(0.36, 1.4, to))
  }

  #dive(rise: number, low: number, back: number, over: number) {
    const since = this.#since
    return since < 0 ? 0 : ease(rise, low, since) * (1 - ease(back, over, since))
  }

  #lash(i: number) {
    const late = BLOWS[3][0] - 0.22 + i * 0.02
    return TOSS[i] * this.#dive(-1, 0, late, late + 0.3) + SLAP[i] * this.#dive(late, late + 0.3, 0.9, 2.1)
  }

  #carriage() {
    const { at } = this.springs
    const { bend } = this.gaze
    const { standing } = this
    const bowed = Math.max(clamp(at[AT.cloak], 0, 1) * ease(0.15, 0.7, at[AT.crouch]), clamp((at[AT.crouch] - 0.35) / 0.65, 0, 1) * (1 - clamp(at[AT.rear], 0, 1)))
    const hunch = lerp(bowed, 0.4 * this.#dive(0.06, 0.48, 0.6, 2.4), this.#dive(-1, 0, 0.6, 2.4))
    const stalk = clamp(at[AT.bow], 0, 1)
    const lie = clamp(at[AT.lie], 0, 1)
    const tower = clamp(at[AT.rear], 0, 1) * (1 - hunch)
    const coil = clamp(at[AT.arch], -1, 1) + this.charge * 0.55
    const run = this.run * Math.sin((this.#stride + 0.12) * TAU) * 0.08
    const nod = Math.cos(this.#phase - 0.9) * 0.05 * at[AT.power] * (1 - standing)
    for (let i = 0; i < bend.length; i++) {
      const up = lerp(lerp(lerp(STAND[i], TOWER[i], tower), HUNCH[i], hunch), STALK[i], stalk)
      const ground = lerp(up, REST_NECK[i], lie)
      bend[i] = lerp(GLIDE[i], ground, standing) + COIL[i] * coil - at[AT.droop] * [0.24, 0.2, 0.1, -0.06][i] + (i < 2 ? nod + run : -nod - run)
    }
  }

  #mien(dt: number) {
    const { face, springs, extra, gaze } = this
    const { at } = springs
    const hunt = clamp(at[AT.hunt], 0, 1)
    const blink = this.#lids.tick(dt, hunt > 0.5 ? 5 : at[AT.lids] > 0.3 ? 1.4 : 3.4)
    face.shut = clamp(Math.max(blink, at[AT.lids]), 0, 1) * (1 - SLIT * this.#nod)
    face.squint = at[AT.squint]
    face.slant = at[AT.slant] + hunt * 0.4
    face.brow = at[AT.brow] - hunt * 0.3
    face.jaw = clamp(at[AT.jaw], 0, 1.1) * 0.6 + Math.max(0, Math.sin(this.#breath * TAU - 0.6)) * 0.02
    face.grin = at[AT.grin]
    face.snarl = at[AT.snarl]
    face.perk = clamp(at[AT.perk], -1, 1.2) + this.charge * 0.5 + this.#jitter * Math.sin(this.#time * 37) * 0.12
    face.pupil = clamp(at[AT.pupil] - hunt * 0.3, 0, 1)
    face.glow = 0.95 + this.dark * 0.3 + at[AT.glow] * 0.75 + this.far * 0.95 + this.charge * 0.5
    const signs = extra.signs!
    face.write(signs)
    signs[NIGHT] = clamp(Math.max(at[AT.night], ease(0.05, 0.4, this.fade)), 0, 1)
    signs[NIGHT + 1] = clamp(Math.max(this.bolt * 0.9, this.charge * 0.55, at[AT.heat] * 0.3), 0, 1.2)
    signs[NIGHT + 2] = this.#time
    signs[NIGHT + 3] = this.dark
    const { charge, bolt } = this
    const lit = charge > 0.001
    signs[FUSE] = lit ? lerp(1.12, -0.2, clamp(charge, 0, 1)) : this.#ripple < 1.35 ? 1.1 - this.#ripple * 1.1 : 1.3
    signs[FUSE + 1] = lit ? 0.07 : 0.1
    signs[FUSE + 2] = bolt
    signs[FUSE + 3] = lit ? 1 : this.#ripple < 1.35 ? 0.34 : 0
    signs[LOOK + 1] = (0.5 + 0.5 * Math.sin(this.#breath * TAU - 0.6)) * (0.6 + 0.4 * this.dark)
    signs[LOOK + 2] = this.rim * (1 + this.far * 0.45 + this.dark * 0.55)
    signs[LOOK + 3] = clamp(Math.max(bolt, charge * 0.8), 0, 1)
    signs[RIM] = this.far
    const fold = clamp(at[AT.fold], 0, 1)
    signs[CLOSE] = GATHER * Math.min(1, fold + clamp(at[AT.cloak], 0, 1) * 0.92 + clamp(at[AT.tuck], 0, 1) * 0.3)
    signs[CLOSE + 1] = GATHER * fold
    signs[CLOSE + 2] = clamp(at[AT.snarl], 0, 1.15)
    signs[CLOSE + 3] = clamp(at[AT.lie], 0, 1) * lerp(0.6, 1, this.#nap)
    this.#clasp(signs, dt)
    gaze.pitch = clamp(gaze.pitch, -1.25, 1)
  }

  #clasp(signs: Float32Array, dt: number) {
    const { feet, grip, standing: still, flyer, run } = this
    const open = clamp(this.springs.at[AT.flare], 0, 1)
    const soft = damp(9, dt)
    for (let i = 0; i < 4; i++) {
      const one = feet[i]
      const down = one.t >= 1 && one.lift < 0.05
      const goal = down && still > 0.3 && run < 0.1 ? Math.max(one.hook, CLENCH[i > 1 ? 1 : 0] * clamp(this.springs.at[AT.lie], 0, 1), 0.7 * this.#dive(0, 0.12, 0.8, 1.6)) : lerp(lerp(0.42, 0.06, open), down ? 0 : 0.34 * one.lift, still)
      grip[i] += (goal - grip[i]) * soft
      one.lean += ((run > 0.1 ? flyer.pitch * 0.8 : one.tilt) - one.lean) * soft
      signs[GRIP + i] = grip[i]
    }
  }

  show(stage: Stage) {
    const { flyer } = this
    const { spot, yaw } = flyer
    const shrink = 1 - ease(0.4, 1, this.fade)
    if (shrink < 0.02) return false
    const heave = this.heave
    this.#poses ??= SHAPES.map((name) => Float32Array.from((stage.zoo.meta.species.breu.tips as unknown as Record<string, number[]>)[name]))
    const seen = stage.draw(this.extra, spot[0], spot[1] + heave, spot[2], SIZE * shrink, yaw + this.twirl, this.pitch, this.roll, this.#pose)
    if (seen) {
      this.#note(stage, this.#bones.nose, this.#snout, heave)
      this.#note(stage, this.#bones.head, this.#skull, heave)
    }
    return seen
  }

  #note(stage: Stage, bone: number, out: Float32Array, heave: number) {
    const { spot, yaw } = this.flyer
    const at = this.#spot
    stage.spot(bone, at)
    const dx = at[0] - spot[0]
    const dz = at[2] - spot[2]
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    out[0] = c * dx - s * dz
    out[1] = at[1] - spot[1] - heave
    out[2] = c * dz + s * dx
  }

  #bend(puppet: Puppet) {
    const b = this.#bones
    const { at } = this.springs
    const { flyer, standing: still } = this
    this.extra.signs![RIM + 1] = clamp(this.extra.away / STARE - 1, 0, SWELL)
    const air = 1 - still
    const phase = this.#phase + Math.sin(this.#phase) * 0.3
    const time = this.#time
    const power = at[AT.power]
    const sit = clamp(at[AT.sit], 0, 1.1)
    const lie = clamp(at[AT.lie], 0, 1.05)
    const curl = at[AT.curl]
    const swell = this.breath
    const nod = Math.cos(phase - 0.8) * 0.04 * power
    const run = this.run * Math.sin((this.#stride + 0.12) * TAU)
    const wag = clamp(at[AT.wag], 0, 1.2)
    const shift = Math.sin(time * 0.47 + 0.7) * still
    twist(puppet, b.chest, swell * 0.016 + nod * 0.5 - run * 0.09 - sit * 0.1, clamp(flyer.turning * 0.14, -0.14, 0.14) + shift * 0.02 + curl * 0.3, shift * 0.026 + this.#lift * 0.05 * still + this.#shiver(3))
    twist(puppet, b.hips, run * 0.15 - nod * 0.4 + sit * 0.12, -clamp(flyer.turning * 0.16, -0.18, 0.18) - curl * 0.34 + Math.sin(this.#wagged) * 0.05 * wag, -shift * 0.02 - this.#lift * 0.04 * still + this.#shiver(4))
    const breathe = 1 + (lerp(0.032, 0.08, this.#nap) + 0.02 * at[AT.heat] + 0.05 * this.charge) * swell + 0.045 * this.charge
    puppet.size[b.chest] = breathe
    puppet.size[b.neck1] = puppet.size[b.wing1R] = puppet.size[b.wing1L] = puppet.size[b.fore1R] = puppet.size[b.fore1L] = 1 / breathe
    for (let side = 0; side < 2; side++) {
      this.#wing(puppet, side, phase - side * 0.04, side ? -1 : 1)
      this.#dangle(puppet, side, side ? -1 : 1, phase, power)
    }
    if (still > 0.001) this.#stand(puppet, still)
    this.gaze.bear(puppet, flyer.yaw, this.pitch, this.roll, at[AT.tilt] * 0.6 + this.#shiver(0), time, lerp(0.03, 0.055, still) * (1 - lie * 0.6), this.#nod, 1 - clamp(at[AT.lids], 0, 1))
    const rest = swell * this.#nap
    twist(puppet, b.neck1, CHIN[0] * rest, 0, CHIN[1] * rest)
    this.face.pose(puppet)
    this.#trail(puppet, phase, power, still, sit, lie, curl, air)
  }

  #shiver(i: number) {
    const local = this.#shake - i * 0.075
    if (this.#shake < 0 || local < 0 || local > 0.8) return 0
    return Math.sin((local / 0.8) * Math.PI) * Math.sin(local * 24) * 0.16
  }

  #trail(puppet: Puppet, phase: number, power: number, still: number, sit: number, lie: number, curl: number, air: number) {
    const b = this.#bones
    const { at } = this.springs
    const time = this.#time
    const hunt = clamp(at[AT.hunt], 0, 1)
    const wag = clamp(at[AT.wag], 0, 1.3)
    const drop = clamp((this.high - 0.9) / 3.3, 0.2, 1.15)
    for (let i = 0; i < TAIL.length; i++) {
      const wave = Math.sin(phase - 1 - i * 0.55) * 0.05 * power * air
      const drift = Math.sin(time * (0.46 + hunt * 0.5) - i * 0.7) * (0.03 + still * 0.05 + hunt * 0.03) * (1 - lie * 0.6)
      const lash = Math.sin(this.#wagged - i * 0.62) * wag * (0.05 + i * 0.035)
      const hang = lerp(TRAIL[i], lerp(HANG[i] * drop - this.pitch * (i < 2 ? 0.5 : 0), lerp(PLOP[i], NAP_DROP[i], this.#nap), lie), still) - sit * still * (i ? 0 : 0.42) - this.run * 0.05
      const round = lerp(curl * -0.42 + (sit + lie * 0.4) * still * [0.06, 0.14, 0.2, 0.24, 0.24, 0.2][i], NAP_TAIL[i], this.#nap)
      twist(puppet, b[TAIL[i]], this.#tail.dip[i] * 0.5 + wave + hang + this.#lash(i), this.#tail.sway[i] * 0.5 + drift + lash + round, this.#shiver(5 + i))
    }
    if (still > 0.3) this.#drag(puppet, ease(0.3, 0.8, still))
  }

  #drag(puppet: Puppet, strong: number) {
    const b = this.#bones
    const { q } = puppet
    const { spot, yaw } = this.flyer
    const below = this.#below
    attitude(yaw + this.twirl, this.pitch, this.roll, quat)
    twine(quat, 0, q, b.hips * 4, parent, 0)
    rotate(quat, 0, RUMP[0], RUMP[1], RUMP[2], joint, 0)
    rotate(parent, 0, SPINE[0][0] / SIZE - RUMP[0], SPINE[0][1] / SIZE - RUMP[1], SPINE[0][2] / SIZE - RUMP[2], seat, 0)
    let x = spot[0] + (joint[0] + seat[0]) * SIZE
    let y = spot[1] + this.heave + (joint[1] + seat[1]) * SIZE
    let z = spot[2] + (joint[2] + seat[2]) * SIZE
    chain.set(parent)
    let last = (this.feet[2].y + this.feet[3].y) / 2
    for (let i = 0; i < LINKS.length; i++) {
      const o = b[TAIL[i]] * 4
      const [lx, ly, lz] = LINKS[i]
      twine(chain, 0, q, o, hung, 0)
      rotate(hung, 0, lx, ly, lz, seat, 0)
      const under = this.#floor(x + seat[0], z + seat[2])
      const goal = under > last + WALL ? last : under
      last = below[i] += (goal - below[i]) * (this.#fresh ? 1 : goal > below[i] ? 0.7 : 0.25)
      const has = clamp(seat[1] / LONG[i], -1, 1)
      const want = clamp((below[i] + GIRTH[i] - y) / LONG[i], -1, 0.8)
      if (want > has) {
        const half = ((Math.asin(want) - Math.asin(has)) * strong) / 2
        const s = Math.sin(half) / (Math.hypot(seat[0], seat[2]) || 1)
        flat[0] = -seat[2] * s
        flat[1] = 0
        flat[2] = seat[0] * s
        flat[3] = Math.cos(half)
        twine(flat, 0, hung, 0, laid, 0)
        rotate(laid, 0, lx, ly, lz, seat, 0)
      } else laid.set(hung)
      undone(parent, 0, back)
      twine(back, 0, laid, 0, q, o)
      parent.set(laid)
      chain.set(hung)
      x += seat[0]
      y += seat[1]
      z += seat[2]
    }
    this.#fresh = false
    const end = this.#end
    end.x = x
    end.y = last
    end.z = z
  }

  #wing(puppet: Puppet, side: number, phase: number, out: number) {
    const b = this.#bones
    const { q } = puppet
    const { at } = this.springs
    const time = this.#time
    const power = at[AT.power]
    const cloak = clamp(at[AT.cloak], 0, 1.04)
    const spread = clamp(at[AT.spread], 0, 1.12) * (1 - Math.min(1, cloak))
    const flare = clamp(at[AT.flare], 0, 1.1) * (1 - this.standing)
    const fold = clamp(at[AT.fold] + clamp(at[AT.wrap], 0, 1), 0, 1.03) * (1 - Math.min(1, cloak)) * (1 - Math.min(1, spread))
    const rest = Math.max(0, 1 - fold - cloak - spread)
    const flying = rest * (1 - clamp(flare, 0, 1) * 0.55)
    const rise = Math.max(0, Math.cos(phase))
    const nest = clamp(Math.max(at[AT.sit] * 0.85, at[AT.lie], at[AT.wrap]), 0, 1)
    const cape = this.#cape
    share[0] = fold * (1 - nest) * (1 - cape)
    share[5] = fold * nest * (1 - cape)
    share[6] = fold * cape
    share[1] = cloak
    share[2] = spread * 0.86
    share[3] = Math.max(spread * 0.14, flare * rest)
    share[4] = clamp(at[AT.tuck], -0.1, 1.08) * rest * (1 - clamp(flare, 0, 1)) + rise * power * 0.2 * flying
    const names = WING[side]
    const poses = this.#poses!
    let open = 1
    for (let k = 0; k < share.length; k++) open -= share[k]
    const breath = Math.sin(this.#breath * TAU - 0.9) * lerp(0.022, 0.014, cape)
    const gust = 0.3 + clamp(this.flyer.speed / 30, 0, 1.2)
    for (let i = 0; i < names.length; i++) {
      const bone = b[names[i]]
      const o = bone * 4
      let x = 0
      let y = 0
      let z = 0
      let w = open
      for (let k = 0; k < share.length; k++) {
        const own = share[k]
        if (own === 0) continue
        const row = poses[k]
        const s = row[i * 4 + 3] < 0 ? -own : own
        x += row[i * 4] * s
        y += row[i * 4 + 1] * s * out
        z += row[i * 4 + 2] * s * out
        w += row[i * 4 + 3] * s
      }
      const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
      q[o] = x * n
      q[o + 1] = y * n
      q[o + 2] = z * n
      q[o + 3] = w * n
      const late = phase - LAGS[i]
      const flutter = Math.sin(time * 5.2 + i * 1.7 + out) * 0.007 * (i > 1 ? 1 : 0.2) * gust
      const lift = flying * (REST[i] + SWING[i] * power * Math.sin(late)) + flutter * (1 - fold) + (i ? 0 : breath * (0.4 + 0.6 * this.standing) + this.#shiver(3) * 0.6)
      twist(puppet, bone, i ? 0 : flying * power * 0.16 * Math.cos(late), i ? 0 : cape * at[AT.curl] * COVER[side], out * lift)
    }
    if (cloak > 0.02 && this.standing > 0.02) this.#lean(puppet, side, out, clamp(cloak, 0, 1) * this.standing)
  }

  #lean(puppet: Puppet, side: number, out: number, strong: number) {
    const { spot, yaw } = this.flyer
    const { q } = puppet
    const one = this.fists[side]
    attitude(yaw + this.twirl, this.pitch, this.roll, quat)
    undone(quat, 0, back)
    rotate(back, 0, (one.x - spot[0]) / SIZE, (one.y + WRIST - spot[1]) / SIZE, (one.z - spot[2]) / SIZE, target, 0)
    const hold = this.#bones.chest * 4
    for (let k = 0; k < 4; k++) parent[k] = q[hold + k]
    const [root] = JOINTS.wing
    rotate(parent, 0, (root[0] * out) / SIZE - CHEST[0], root[1] / SIZE - CHEST[1], root[2] / SIZE - CHEST[2], joint, 0)
    for (let k = 0; k < 3; k++) target[k] -= joint[k] + CHEST[k]
    undone(parent, 0, chain)
    rotate(chain, 0, target[0], target[1], target[2], target, 0)
    this.#props[side].reach(puppet, target[0], target[1], target[2], strong)
  }

  #dangle(puppet: Puppet, side: number, out: number, phase: number, power: number) {
    const b = this.#bones
    const { at } = this.springs
    const drop = clamp(at[AT.flare], 0, 1)
    const swing = Math.sin(phase - 1.3 + side * 0.5) * 0.05 * power
    const paw = clamp(at[AT.paw], 0, 1.2)
    const front = FORE[side]
    const hind = HIND[side]
    for (let i = 0; i < 3; i++) {
      twist(puppet, b[front[i]], lerp(FLY_FORE[i], LAND_FORE[i], drop) + (i ? 0 : swing + paw * 0.6), 0, i ? 0 : out * 0.06)
      twist(puppet, b[hind[i]], lerp(FLY_HIND[i], LAND_HIND[i], drop) + (i ? 0 : swing), 0, i ? 0 : out * (0.05 + drop * 0.06))
    }
  }

  #stand(puppet: Puppet, share: number) {
    const b = this.#bones
    const { spot, yaw } = this.flyer
    const { q } = puppet
    const lifted = clamp(this.springs.at[AT.paw], 0, 1)
    const slack = clamp(this.springs.at[AT.lie], 0, 1)
    attitude(yaw + this.twirl, this.pitch, this.roll, quat)
    undone(quat, 0, back)
    const rise = this.heave
    const blended = ease(0.05, 0.95, share)
    for (let i = 0; i < 4; i++) {
      const one = this.feet[i]
      const hind = i > 1 ? 1 : 0
      const out = i & 1 ? -1 : 1
      const names = (hind ? HIND : FORE)[i & 1]
      const hold = (hind ? b.hips : b.chest) * 4
      const pivot = hind ? RUMP : CHEST
      const socket = (hind ? JOINTS.hind : JOINTS.fore)[0]
      const strong = blended * (i === 0 ? 1 - lifted : 1)
      if (strong < 0.001) continue
      const toes = one.lift * (hind ? 0.5 : 0.55)
      attitude(yaw + this.twirl - out * 0.3 * slack, one.lean - toes + SLUMP[hind] * slack, 0, flat)
      rotate(flat, 0, 0, ANKLE[hind], HEEL[hind], seat, 0)
      rotate(back, 0, (one.x + seat[0] - spot[0]) / SIZE, (one.y + seat[1] - spot[1] - rise) / SIZE, (one.z + seat[2] - spot[2]) / SIZE, target, 0)
      for (let k = 0; k < 4; k++) parent[k] = q[hold + k]
      rotate(parent, 0, (socket[0] * out) / SIZE - pivot[0], socket[1] / SIZE - pivot[1], socket[2] / SIZE - pivot[2], joint, 0)
      for (let k = 0; k < 3; k++) target[k] -= joint[k] + pivot[k]
      const pole = this.#poles[i]
      const wide = SPLAY[hind]
      this.#limbs[i].reach(puppet, target[0], target[1], target[2], lerp(pole[0], wide[0] * out, slack), lerp(pole[1], wide[1], slack), lerp(pole[2], wide[2], slack), strong, parent)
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
