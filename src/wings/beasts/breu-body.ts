import type { Puppet } from '../../life/skin/puppet.ts'
import { tone } from '../../people/draw/tone.ts'
import { Extra, type Pose } from '../draw/extra.ts'
import { Lids } from '../draw/lids.ts'
import type { Stage } from '../draw/stage.ts'
import { twist } from '../draw/turn.ts'
import { TAU, attitude, clamp, damp, ease, lerp, rotate, seeded, wrapAngle } from '../math.ts'
import type { Field } from './field.ts'
import { Flyer, type Agility } from './flyer.ts'
import { Gaze } from './gaze.ts'
import { Lag } from './lag.ts'
import { Limb, blend, undone } from './limb.ts'
import { Springs } from './spring.ts'

export const BREU_BONES = [
  'body', 'chest', 'neck1', 'neck2', 'neck3', 'head', 'jaw', 'glare', 'ant1R', 'ant1L', 'ant2R', 'ant2L', 'fore1R', 'fore1L', 'fore2R', 'fore2L', 'fore3R', 'fore3L',
  'hind1R', 'hind1L', 'hind2R', 'hind2L', 'legR', 'legL', 'shinR', 'shinL', 'tail1', 'tail2', 'tail3', 'tail4', 'fan'
] as const
export type BreuBones = Record<(typeof BREU_BONES)[number], number>

export const SIZE = 2.75
export const TALL = 0.5 * SIZE
export const LOW = 0.29 * SIZE
export const SOLEMN: Agility = { span: 6.6, belly: 2.6, cruise: 13, slow: 6, fast: 34, turn: 1.05, climb: 0.85, bank: 1.1, push: 11 }

const FORE = [['fore1R', 'fore2R', 'fore3R'], ['fore1L', 'fore2L', 'fore3L']] as const
const HIND = [['hind1R', 'hind2R'], ['hind1L', 'hind2L']] as const
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4'] as const
const SHOULDER = [0.2, 0.17, -0.4]
const CHEST = [0, 0.02, -0.26]
const HIP = [0.15, -0.02, 0.26]
const STEPS = [
  [0.6, -0.66],
  [-0.6, -0.66],
  [0.36, 0.36],
  [-0.36, 0.36]
]
const POWER = 0
const FOLD = 1
const TUCK = 2
const CROUCH = 3
const JAW = 4
const LIDS = 5
const HUNT = 6
const HEAT = 7
const FLARE = 8
const TILT = 9
const DROOP = 10
const LEAN = 11
const REAR = 12
const WHITE = 4
const BLUSH = 5
const GEAR = 6
const BELL = 7
const MARK = 8
const HORN = 9
const MOON = tone('#fff1cf')
const EMBER = tone('#ff6a1c')
const COAL = tone('#3a1730')
const FLAME = tone('#ffa63a')
const THROAT = tone('#2b1230')
const MIST = tone('#3f4a86')

export interface BreuWish {
  power: number
  pace: number
  tuck: number
  stand: number
  crouch: number
  jaw: number
  lids: number
  hunt: number
  heat: number
  flare: number
  tilt: number
  droop: number
  lean: number
  rear: number
}

const calm = (): BreuWish => ({ power: 0.7, pace: 1, tuck: 0, stand: 0, crouch: 0.5, jaw: 0, lids: 0.1, hunt: 0, heat: 0, flare: 0, tilt: 0, droop: 0, lean: 0, rear: 0 })
const CALM = calm()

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
}

const quat = new Float32Array(4)
const back = new Float32Array(4)
const seat = new Float32Array(3)
const joint = new Float32Array(3)
const target = new Float32Array(3)
const pole = new Float32Array(3)

export class BreuBody {
  readonly extra = new Extra('breu', 0)
  readonly flyer: Flyer
  readonly springs = new Springs(13)
  readonly random = seeded(9091)
  readonly wish = calm()
  readonly gaze: Gaze
  readonly feet: Foot[] = STEPS.map(() => ({ x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, t: 1 }))
  fade = 0
  standing = 0
  far = 0
  pitch = 0
  roll = 0
  beat = 0
  spin = 0
  bank = 0
  #banked = 0
  #bones: BreuBones
  #base: Float32Array
  #limbs: Limb[]
  #phase = 0
  #breath = 0
  #time = 0
  #tail = new Lag(TAIL.length)
  #lids = new Lids(this.random, 7)
  #lift = 0
  #x = 0
  #z = 0
  #pose: Pose = (puppet) => this.#bend(puppet)

  constructor(field: Field, bones: BreuBones) {
    this.#bones = bones
    this.flyer = new Flyer(field, SOLEMN)
    this.gaze = new Gaze(bones.chest, [bones.neck1, bones.neck2, bones.neck3], bones.head, [0.24, 0.26, 0.24], 2.05)
    this.extra.live = true
    this.#base = this.extra.tones.slice()
    const b = bones
    this.#limbs = [
      new Limb(b.fore1R, b.fore2R, [0.66, 0.17, -0.04], [0.68, -0.02, -0.3], [0, 0, 1]),
      new Limb(b.fore1L, b.fore2L, [-0.66, 0.17, -0.04], [-0.68, -0.02, -0.3], [0, 0, -1]),
      new Limb(b.legR, b.shinR, [0.18, -0.15, -0.16], [0, -0.33, 0.11], [0.75, 0.2, 0.63]),
      new Limb(b.legL, b.shinL, [-0.18, -0.15, -0.16], [0, -0.33, 0.11], [0.75, -0.2, -0.63])
    ]
  }

  easy() {
    Object.assign(this.wish, CALM)
  }

  get high() {
    return lerp(TALL, LOW, clamp(this.springs.at[CROUCH], -0.25, 1.35))
  }

  get heave() {
    return -Math.sin(this.#phase - 0.4) * this.springs.at[POWER] * (1 - this.standing) * 0.17 * SIZE
  }

  get hunting() {
    return this.springs.at[HUNT]
  }

  get heat() {
    return this.springs.at[HEAT]
  }

  settle(stand: number) {
    const { springs, flyer } = this
    this.standing = stand
    springs.set(FOLD, stand)
    springs.set(POWER, stand ? 0 : 0.7)
    springs.set(TUCK, 0)
    springs.set(FLARE, 0)
    this.pitch = flyer.pitch
    this.roll = flyer.roll
    this.#tail.clear()
    this.gaze.settle(flyer.yaw, 0)
  }

  look(x: number, y: number, z: number, dt: number, quick = 4.6, strong = 1) {
    const { spot, yaw } = this.flyer
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const dx = x - spot[0] + s * 3.4
    const dy = y - spot[1] - 1
    const dz = z - spot[2] + c * 3.4
    const own = Math.atan2(-dx, -dz)
    this.gaze.aim(strong < 1 ? wrapAngle(yaw + wrapAngle(own - yaw) * strong) : own, clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.2, 1), quick, 0.9, dt)
  }

  ahead(dt: number, turn = 0, tip = 0, quick = 3.4) {
    const { yaw, pitch } = this.flyer
    this.gaze.aim(yaw + turn, pitch * 0.55 + tip, quick, 0.92, dt)
  }

  plant(floor: (x: number, z: number) => number) {
    const { spot, yaw } = this.flyer
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    this.feet.forEach((foot, i) => {
      const [out, along] = STEPS[i]
      foot.x = spot[0] + (c * out + s * along) * SIZE
      foot.z = spot[2] + (c * along - s * out) * SIZE
      foot.y = floor(foot.x, foot.z)
      foot.t = 1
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

  walk(dt: number, floor: (x: number, z: number) => number, hurry = 1) {
    const { feet, flyer } = this
    const { spot, yaw } = flyer
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const vx = (spot[0] - this.#x) / Math.max(dt, 1e-3)
    const vz = (spot[2] - this.#z) / Math.max(dt, 1e-3)
    this.#x = spot[0]
    this.#z = spot[2]
    const pace = Math.hypot(vx, vz)
    const long = (0.42 / (1 + pace * 0.16)) / hurry
    let worst = 0.42 + Math.min(0.5, pace * 0.12)
    let pick = -1
    for (let i = 0; i < 4; i++) {
      const foot = feet[i]
      const [out, along] = STEPS[i]
      const lead = foot.t < 1 ? 0.3 : 0.22
      const x = spot[0] + (c * out + s * along) * SIZE + vx * lead
      const z = spot[2] + (c * along - s * out) * SIZE + vz * lead
      if (foot.t < 1) {
        foot.bx = x
        foot.bz = z
        foot.by = floor(x, z)
        foot.t = Math.min(1, foot.t + dt / long)
        const k = ease(0, 1, foot.t)
        foot.x = lerp(foot.ax, foot.bx, k)
        foot.z = lerp(foot.az, foot.bz, k)
        foot.y = lerp(foot.ay, foot.by, k) + Math.sin(Math.PI * foot.t) * (i < 2 ? 0.55 : 0.36)
        continue
      }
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
    const [a, b, d, e] = feet
    const front = (Math.min(a.y, a.t < 1 ? a.ay : a.y) + Math.min(b.y, b.t < 1 ? b.ay : b.y)) / 2
    const rear = (Math.min(d.y, d.t < 1 ? d.ay : d.y) + Math.min(e.y, e.t < 1 ? e.ay : e.y)) / 2
    const right = (Math.min(a.y, a.t < 1 ? a.ay : a.y) + Math.min(d.y, d.t < 1 ? d.ay : d.y)) / 2
    const left = (Math.min(b.y, b.t < 1 ? b.ay : b.y) + Math.min(e.y, e.t < 1 ? e.ay : e.y)) / 2
    const soft = damp(9, dt)
    const slope = clamp(Math.atan2(front - rear, 1.02 * SIZE), -0.95, 0.95) * 0.82
    flyer.pitch += (slope - flyer.pitch) * soft
    flyer.roll += (clamp(Math.atan2(right - left, 0.96 * SIZE), -0.5, 0.5) * 0.6 - flyer.roll) * soft
    this.#lift += ((a.t < 1 ? 1 : 0) - (b.t < 1 ? 1 : 0) - this.#lift) * damp(8, dt)
    const goal = (front + rear) / 2 + this.high
    spot[1] += (goal - spot[1]) * damp(11, dt)
  }

  mouth(out: Float32Array | number[]) {
    const { spot } = this.flyer
    const { yaw, pitch } = this.gaze
    attitude(this.flyer.yaw, this.pitch, 0, quat)
    rotate(quat, 0, 0, 0.42 * SIZE, -1.32 * SIZE, seat, 0)
    const flat = Math.cos(pitch) * 0.55 * SIZE
    out[0] = spot[0] + seat[0] - Math.sin(yaw) * flat
    out[1] = spot[1] + seat[1] + Math.sin(pitch) * 0.55 * SIZE
    out[2] = spot[2] + seat[2] - Math.cos(yaw) * flat
    return out
  }

  tip(side: number, out: Float32Array | number[]) {
    const { spot, yaw } = this.flyer
    const wave = 0.14 + 1.25 * this.springs.at[POWER] * Math.sin(this.#phase - 0.8)
    const lean = side * Math.min(1.3, wave) - this.roll
    const reach = 2.5 * SIZE
    attitude(yaw, this.pitch, 0, quat)
    rotate(quat, 0, side * Math.cos(lean) * reach, 0.2 * SIZE + side * Math.sin(lean) * reach, 0.2 * SIZE, seat, 0)
    out[0] = spot[0] + seat[0]
    out[1] = spot[1] + this.heave + seat[1]
    out[2] = spot[2] + seat[2]
    return out
  }

  spring(by: number) {
    this.springs.kick(CROUCH, by)
  }

  update(dt: number) {
    const { flyer, springs, wish } = this
    this.#time += dt
    this.standing = clamp(this.standing + clamp(wish.stand - this.standing, -dt * 3.2, dt * 2.6), 0, 1)
    const power = springs.pull(POWER, wish.power * (1 - this.standing), 5, 0.9, dt)
    springs.pull(FOLD, wish.stand, 5.2, 0.86, dt)
    springs.pull(TUCK, wish.tuck, 7.5, 0.72, dt)
    springs.pull(CROUCH, wish.crouch, 9, 0.52, dt)
    springs.pull(JAW, wish.jaw, 17, 0.8, dt)
    springs.pull(LIDS, wish.lids, 6, 0.92, dt)
    springs.pull(HUNT, wish.hunt, 4.4, 0.95, dt)
    springs.pull(HEAT, wish.heat, 5, 0.95, dt)
    springs.pull(FLARE, wish.flare, 8, 0.62, dt)
    springs.pull(TILT, wish.tilt, 3.4, 0.7, dt)
    springs.pull(DROOP, wish.droop, 4.2, 0.85, dt)
    springs.pull(LEAN, wish.lean, 5, 0.8, dt)
    springs.pull(REAR, wish.rear, 5, 0.75, dt)
    const before = this.#phase
    this.#phase += dt * TAU * lerp(0.4, 0.92, clamp(power, 0, 1.15)) * wish.pace
    this.beat = Math.floor((this.#phase - 1.9) / TAU) > Math.floor((before - 1.9) / TAU) && power > 0.3 && this.standing < 0.4 ? power : 0
    if (this.#phase > TAU * 64) this.#phase -= TAU * 64
    this.#tail.pull(-flyer.turning * 0.42 * (1 - this.standing), flyer.climbing * 0.36, 4.4, dt, 0.42)
    const share = 1 - this.standing
    this.pitch = flyer.pitch + (springs.at[FLARE] * 0.7 + springs.at[LEAN] + Math.cos(this.#phase - 0.4) * 0.05 * power) * share
    this.#banked += (this.bank - this.#banked) * damp(2.6, dt)
    this.roll = flyer.roll + this.spin + this.#banked + Math.sin(this.#time * 0.93) * 0.024 * this.standing + this.#lift * 0.05
    const blink = this.#lids.tick(dt, springs.at[HUNT] > 0.5 ? 4 : 1.5)
    this.extra.shut = Math.max(blink * (1 - this.wish.hunt * 0.8), springs.at[LIDS])
    this.#burn(dt)
  }

  #burn(dt: number) {
    this.#breath = (this.#breath + dt / lerp(4.2, 1.9, clamp(this.springs.at[HUNT], 0, 1))) % 1
    const { tones } = this.extra
    const base = this.#base
    const hunt = clamp(this.springs.at[HUNT], 0, 1)
    const heat = this.springs.at[HEAT]
    const pull = this.#breath
    const breath = (pull < 0.42 ? ease(0, 0.42, pull) : 1 - ease(0.46, 0.92, pull)) ** 1.4
    const ribs = Math.max(breath * 0.75, ease(0, 1, heat))
    const throat = ease(0.7, 1.7, heat)
    const mouth = ease(1.6, 2.5, heat)
    const haze = ease(0.1, 0.9, this.fade)
    for (let i = 0; i < 10; i++) {
      const o = i * 4
      let light = base[o + 3] - 1
      for (let k = 0; k < 3; k++) {
        let own = base[o + k]
        if (i === MARK) own = lerp(COAL[k], lerp(EMBER[k], FLAME[k], ease(0.6, 1.4, heat)), ribs)
        else if (i === GEAR) own = lerp(THROAT[k], FLAME[k], throat)
        else if (i === BLUSH) own = lerp(THROAT[k], FLAME[k], mouth)
        else if (i === BELL) own = lerp(MOON[k], EMBER[k], ease(0.15, 0.8, hunt))
        tones[o + k] = lerp(own, MIST[k], haze * (i === MARK || i === BELL ? 0.35 : 0.88))
      }
      if (i === MARK) light = (0.12 + ribs * lerp(2, 3.4, ease(0, 1, heat))) * (1 + this.far * 0.8)
      else if (i === GEAR) light = throat * 3.4
      else if (i === BLUSH) light = mouth * 4
      else if (i === BELL) light = lerp(1.25, 2.9, hunt) * (1 + this.far * 1.5)
      else if (i === WHITE) light = 0.32 + hunt * 0.15
      else if (i === HORN) light = 0.16
      tones[o + 3] = 1 + (light > 0 ? light * (1 - haze * 0.6) : light)
    }
  }

  show(stage: Stage) {
    const { flyer } = this
    const { spot, yaw } = flyer
    const shrink = 1 - ease(0.66, 1, this.fade)
    if (shrink < 0.02) return false
    return stage.draw(this.extra, spot[0], spot[1] + this.heave - (1 - shrink) * TALL, spot[2], SIZE * shrink, yaw, this.pitch, this.roll, this.#pose)
  }

  #bend(puppet: Puppet) {
    const b = this.#bones
    const { at } = this.springs
    const { flyer, standing: still } = this
    const air = 1 - still
    const phase = this.#phase + Math.sin(this.#phase) * 0.26
    const time = this.#time
    const power = at[POWER]
    const tuck = clamp(at[TUCK], -0.15, 1.15)
    const flare = at[FLARE]
    const hunt = clamp(at[HUNT], 0, 1.1)
    const swell = Math.sin(this.#breath * TAU - 0.6)
    const nod = Math.cos(phase - 0.8) * 0.07 * power
    twist(puppet, b.chest, swell * 0.022 + nod * 0.6 + still * 0.05 + at[REAR] * 0.32, clamp(flyer.turning * 0.16, -0.18, 0.18) * air + Math.sin(time * 0.93 + 0.7) * 0.035 * still, Math.sin(time * 0.93) * 0.05 * still + this.#lift * 0.1 * still)
    for (let side = 0; side < 2; side++) {
      const out = side ? -1 : 1
      this.#wing(puppet, FORE[side], phase - side * 0.05, out, power, tuck, flare)
      this.#veil(puppet, HIND[side], phase - 0.7 - side * 0.05, out, power, tuck, still)
      const alert = (1 - hunt) * still
      const twitch = Math.max(0, Math.sin(time * 1.3 + side * 2.4) - 0.9) * 4 * (1 - hunt)
      const flat = clamp(flyer.speed * 0.02, 0, 0.35) * air + hunt * 0.66
      twist(puppet, b[side ? 'ant1L' : 'ant1R'], flat - alert * 0.3 + Math.sin(time * 1.5 + side * 1.4) * 0.06 + swell * 0.03, out * (hunt * 0.3 - twitch * 0.12), -out * (0.04 + hunt * 0.12 + twitch * 0.16))
      twist(puppet, b[side ? 'ant2L' : 'ant2R'], flat * 0.32 - alert * 0.26 + Math.sin(time * 1.5 + side * 1.4 - 0.9) * 0.13 + nod * 0.6, out * hunt * 0.12, -out * (hunt * 0.1 - alert * 0.12))
      const trail = -1.75 + Math.sin(phase - 1.3 + side * 0.5) * 0.1 * power + flare * 1.5
      twist(puppet, b[side ? 'legL' : 'legR'], trail * 0.62, 0, out * (0.1 + flare * 0.2))
      twist(puppet, b[side ? 'shinL' : 'shinR'], trail * 0.42 - tuck * 0.2, 0, 0)
    }
    if (still > 0.001) this.#stand(puppet, still)
    this.gaze.pose(puppet, flyer.yaw, this.pitch, this.roll, at[TILT], at[DROOP] * 1 - at[REAR] * 0.9, lerp(0.9, 1, still))
    twist(puppet, b.jaw, -0.82 * clamp(at[JAW], 0, 1.1) - 0.02 - Math.max(0, swell) * 0.03, 0, 0)
    const streak = clamp(hunt * clamp((flyer.speed - 7) / 9, 0, 1) * air, 0, 1)
    puppet.size[b.glare] = streak < 0.03 ? 0.001 : streak
    for (let i = 0; i < TAIL.length; i++) {
      const wave = Math.sin(phase - 1 - i * 0.8) * 0.11 * power
      const curl = Math.sin(time * (0.9 + hunt * 0.6) - i * 0.95) * (0.05 + still * 0.16)
      twist(puppet, b[TAIL[i]], this.#tail.dip[i] * 0.6 + wave + still * [0.16, 0.12, -0.1, -0.16][i] - tuck * 0.02, this.#tail.sway[i] * 0.6 + curl, 0)
    }
    const flick = Math.max(0, Math.sin(time * 2.3) - 0.72) * 1.6 * still
    twist(puppet, b.fan, Math.sin(phase - 4.4) * 0.22 * power - flare * 0.4 - still * 0.1, flick * Math.sin(time * 17) * 0.7 + this.#tail.sway[3] * 0.5, clamp(-flyer.roll, -0.6, 0.6) * 0.6 * air)
  }

  #wing(puppet: Puppet, names: readonly (keyof BreuBones)[], phase: number, out: number, power: number, tuck: number, flare: number) {
    const b = this.#bones
    const open = 1 - clamp(tuck, 0, 1)
    const time = this.#time
    for (let i = 0; i < 3; i++) {
      const bone = b[names[i]]
      const wave = phase - i * 0.82
      const rise = Math.cos(wave)
      const up = Math.max(0, rise)
      const ripple = Math.sin(time * 7 + i * 1.6 + out) * 0.012 * (i + 1) * (0.4 + clamp(this.flyer.speed / 20, 0, 1.4))
      const swing = [0.7, 0.46, 0.44][i]
      const rest = [0.17, -0.06, -0.03][i]
      const lift = rest + swing * power * Math.sin(wave) - (i ? 0.2 * power * up : 0) + ripple
      twist(puppet, bone, (power * (i ? 0.1 : 0.26) * rise + flare * (i ? 0.08 : 0.42)) * open, 0, 0)
      twist(puppet, bone, 0, -out * (power * (i ? 0.2 : 0.1) * up - flare * (i ? 0.02 : 0.26)) * open, 0)
      twist(puppet, bone, 0, 0, out * (lift * (0.25 + open * 0.75) + flare * [0.36, 0.14, 0.2][i]))
      if (tuck > 0.001 || tuck < -0.001) {
        twist(puppet, bone, 0, -out * tuck * [-0.1, 1.02, 0.62][i], 0)
        twist(puppet, bone, 0, 0, out * tuck * [0.12, -0.1, -0.08][i])
      }
    }
  }

  #veil(puppet: Puppet, names: readonly (keyof BreuBones)[], phase: number, out: number, power: number, tuck: number, still: number) {
    const b = this.#bones
    const time = this.#time
    for (let i = 0; i < 2; i++) {
      const bone = b[names[i]]
      const wave = phase - i * 0.9
      const drift = Math.sin(time * 1.3 - i * 1.1 + out) * 0.05 * (1 + i)
      twist(puppet, bone, Math.sin(wave) * 0.16 * power + drift * 0.6 - this.#tail.dip[i] * 0.4 + still * (i ? 0.1 : 0.12), 0, 0)
      twist(puppet, bone, 0, -out * (tuck * (i ? 0.12 : 0.24) + still * (i ? 0.1 : 0.3)) + this.#tail.sway[i] * 0.4, 0)
      twist(puppet, bone, 0, 0, out * (0.05 + Math.sin(wave) * [0.34, 0.24][i] * power + drift) * (1 - still * 0.7) - out * still * (i ? 0.1 : 0.22))
    }
  }

  #stand(puppet: Puppet, share: number) {
    const b = this.#bones
    const { spot, yaw } = this.flyer
    const { q } = puppet
    const own = b.chest * 4
    attitude(yaw, this.pitch, this.roll, quat)
    undone(quat, 0, back)
    const rise = this.heave
    for (let i = 0; i < 4; i++) {
      const foot = this.feet[i]
      const out = i & 1 ? -1 : 1
      rotate(back, 0, (foot.x - spot[0]) / SIZE, (foot.y + 0.1 - spot[1] - rise) / SIZE, (foot.z - spot[2]) / SIZE, target, 0)
      if (i < 2) {
        rotate(q, own, SHOULDER[0] * out - CHEST[0], SHOULDER[1] - CHEST[1], SHOULDER[2] - CHEST[2], joint, 0)
        for (let k = 0; k < 3; k++) target[k] -= joint[k] + CHEST[k]
        hold[0] = q[own]
        hold[1] = q[own + 1]
        hold[2] = q[own + 2]
        hold[3] = q[own + 3]
        pole[0] = 0.62 * out
        pole[1] = 1
        pole[2] = 0.42
        this.#limbs[i].reach(puppet, target[0], target[1], target[2], pole[0], pole[1], pole[2], ease(0.05, 0.95, share), hold)
        const hand = b[i ? 'fore3L' : 'fore3R']
        const k = ease(0.1, 1, share)
        const at = hand * 4
        for (let j = 0; j < 4; j++) keep[j] = q[at + j]
        q[at] = q[at + 1] = q[at + 2] = 0
        q[at + 3] = 1
        twist(puppet, hand, 0, 0, out * 2.62)
        twist(puppet, hand, 0.24, 0, 0)
        const [x, y, z, w] = [q[at], q[at + 1], q[at + 2], q[at + 3]]
        for (let j = 0; j < 4; j++) q[at + j] = keep[j]
        blend(q, at, x, y, z, w, k)
        puppet.size[hand] = 1 - 0.2 * k
      } else {
        target[0] -= HIP[0] * out
        target[1] -= HIP[1]
        target[2] -= HIP[2]
        this.#limbs[i].reach(puppet, target[0], target[1], target[2], 0.7 * out, 0.35, -1, ease(0.05, 0.95, share))
      }
    }
  }
}

const hold = new Float32Array(4)
const keep = new Float32Array(4)
