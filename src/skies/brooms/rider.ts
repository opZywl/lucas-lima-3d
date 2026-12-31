import type { Puppet } from '../../life/skin/puppet.ts'
import { ARM_L, ARM_R, BP, BR, HP, HR, LEG_L, LEG_R, LOOK_Y, LOOSE, NP, NR, PLANT, SQ, act, breathe, chatter, foot, hold, mood, sway, wave as beat, type Act, type Stage as Scene } from '../../people/acting/kit.ts'
import { GRIP } from '../../people/body/pose.ts'
import { BONE } from '../../people/body/bones.ts'
import type { Pose } from '../../people/body/pose.ts'
import type { Order } from '../../people/draw/wardrobe.ts'
import { twist } from '../../wings/draw/turn.ts'
import { TAU, attitude, clamp, damp, ease, lerp, seeded, wrapAngle } from '../../wings/math.ts'
import type { Route } from '../../wings/sky/route.ts'
import { Guest, type Crew } from '../draw/crew.ts'
import { Part, type Stage } from '../draw/stage.ts'
import { BROOM, cloak } from '../draw/tones.ts'
import { span } from '../ways.ts'

export type Role = 'commuter' | 'sweet' | 'learner' | 'baker' | 'kid'

export interface Seat {
  role: Role
  way: string
  from: number
  speed: number
  side?: number
  up?: number
  wear: number
  order?: Order
}

const SEAT = 0.12
const HANDLE = [0, 0.045, -0.44] as const
const SPARKS = 8
const LIFE = 0.95
const EVERY = 0.105
const HARD = 7.5
const BROOMS = ['body', 'tip', 'lamp', 'brush', 'fanU', 'fanD', 'fanR', 'fanL', 'spark0'] as const
const CAPES = ['body', 'c1', 'c2', 'c3', 'c4', 'c5'] as const
const HATS = ['body', 'h1', 'h2', 'h3'] as const

export interface Bones {
  broom: Record<(typeof BROOMS)[number], number>
  cape: Record<(typeof CAPES)[number], number>
  hat: Record<(typeof HATS)[number], number>
}
export const riderBones = (stage: Stage): Bones => ({ broom: stage.bones('broom', BROOMS), cape: stage.bones('cape', CAPES), hat: stage.bones('hat', HATS) })

const here = new Float32Array(3)
const next = new Float32Array(3)
const later = new Float32Array(3)
const spot = new Float32Array(3)
const spin = new Float32Array(4)
const turned = new Float32Array(4)

export class Rider {
  readonly role: Role
  readonly way: string
  route: Route
  readonly guest: Guest
  readonly broom: Part
  readonly cape: Part
  readonly hat: Part
  readonly cruise: number
  readonly size: number
  readonly random: () => number
  along: number
  speed: number
  wish = 1
  side: number
  up: number
  x = 0
  y = 0
  z = 0
  yaw = 0
  pitch = 0
  roll = 0
  extra = 0
  flips = 0
  wave = 0
  brake = 0
  talk = 0
  clock: number
  partner: Rider | null = null
  ahead: Rider | null = null
  gap = 0
  hold = Infinity
  hatless = 0
  grip = HARD
  haste = 1
  nose = 0
  fresh = true
  face = 0
  #bones: Bones
  #rate = 0
  #way = 0
  #facing = 0
  #lean: number
  #rear: number
  #swing = 0
  #swingRate = 0
  #lag = 0
  #lagRate = 0
  #hands = new Float32Array(6)
  #sparks = new Float32Array(SPARKS * 4).fill(9)
  #drops = new Float32Array(SPARKS * 3)
  #spark = 0
  #due = 0
  #act: Act
  #waving = 0
  #seen = false

  constructor(seat: Seat, route: Route, bones: Bones, seed: number) {
    this.role = seat.role
    this.way = seat.way
    this.route = route
    this.along = seat.from * route.length
    this.cruise = this.speed = seat.speed
    this.side = seat.side ?? 0
    this.up = seat.up ?? 0
    this.random = seeded(seed * 104729 + 7)
    this.clock = this.random() * 40
    this.guest = new Guest(seat.order ?? { biome: 'mistico' }, seed)
    this.size = this.guest.look.shape.tall * (seat.role === 'kid' ? 1.15 : 0.98)
    this.broom = new Part('broom', BROOM[Math.floor(this.random() * BROOM.length)])
    this.cape = new Part('cape', cloak(seat.wear))
    this.hat = new Part('hat', cloak(seat.wear))
    this.#bones = bones
    this.#lean = seat.role === 'commuter' ? 0.86 : seat.role === 'kid' ? 0.95 : seat.role === 'learner' ? 0.7 : 0.52
    this.#rear = seat.role === 'commuter' ? 0.06 : seat.role === 'kid' ? 0.1 : 0.24
    this.#act = act({ write: (p, s) => this.#sit(p, s), hands: ['fist', 'fist'], gaze: 1, fade: 0.2 })
    this.guest.actor.play(this.#act)
  }

  look(x: number, z: number) {
    this.face = wrapAngle(Math.atan2(this.x - x, this.z - z) - this.#way)
  }

  greet(seconds = 1.7) {
    this.wave = Math.max(this.wave, seconds)
  }

  update(dt: number) {
    const { route, cruise } = this
    this.clock += dt
    this.wave -= dt
    this.talk -= dt
    route.at(this.along, here)
    route.at(this.along + 2 + this.speed * 0.3, next)
    route.at(this.along + 5 + this.speed * 0.7, later)
    const dx = next[0] - here[0]
    const dz = next[2] - here[2]
    const long = span(dx, dz)
    const flat = long || 1
    const heading = long > 0.05 ? Math.atan2(-dx, -dz) : this.#way
    const reach = span(later[0] - next[0], later[2] - next[2])
    const bend = reach > 0.05 ? Math.abs(wrapAngle(Math.atan2(next[0] - later[0], next[2] - later[2]) - heading)) / reach : 0
    const most = Math.sqrt(this.grip / Math.max(0.01, bend))
    const climb = (next[1] - here[1]) / flat
    const goal = Math.min(Math.max(1.2, Math.min(cruise * this.wish * (1 - clamp(climb, -0.4, 0.4) * 0.35), most)), Math.sqrt(Math.max(0, this.hold) * 6))
    this.brake += (clamp((this.speed - goal) * 0.55, 0, 1) - this.brake) * damp(7, dt)
    this.speed += clamp(goal - this.speed, -5 * this.haste * dt, 3.2 * this.haste * dt)
    this.along += this.speed * dt
    if (this.ahead) this.#keep(this.ahead)
    if (!route.closed) this.along = clamp(this.along, 0, route.length)
    else if (this.along > route.length) this.along -= route.length
    else if (this.along < 0) this.along += route.length
    if (this.fresh) {
      this.#way = heading
      this.#facing = this.face
      this.fresh = false
    }
    const before = this.#way
    this.#way = wrapAngle(this.#way + wrapAngle(heading - this.#way) * damp(6, dt))
    this.#facing = wrapAngle(this.#facing + wrapAngle(this.face - this.#facing) * damp(3.4, dt))
    this.yaw = wrapAngle(this.#way + this.#facing)
    const rate = dt > 0 ? wrapAngle(this.#way - before) / dt : 0
    this.#rate += (rate - this.#rate) * damp(6, dt)
    this.pitch += (Math.atan(climb) * 0.8 - this.pitch) * damp(4, dt)
    this.roll += (clamp(this.#rate * this.speed * 0.13, -0.95, 0.95) - this.roll) * damp(4.5, dt)
    const { clock } = this
    const side = this.side + Math.sin(clock * 0.83) * 0.16
    const up = this.up + Math.sin(clock * 1.9) * 0.09 + Math.sin(clock * 0.7) * 0.08
    const c = Math.cos(this.#way)
    const s = Math.sin(this.#way)
    this.x = here[0] + c * side
    this.y = here[1] + up
    this.z = here[2] - s * side
    this.#swingRate += ((this.roll * -0.7 - this.#swing) * 40 - this.#swingRate * 3.2) * Math.min(dt, 0.033)
    this.#swing += this.#swingRate * Math.min(dt, 0.033)
    this.#lagRate += ((clamp(this.speed * 0.075, 0, 0.75) - this.#lag) * 60 - this.#lagRate * 5 + Math.sin(clock * 9) * 3) * Math.min(dt, 0.033)
    this.#lag += this.#lagRate * Math.min(dt, 0.033)
    this.#waving += ((this.wave > 0 ? 1 : 0) - this.#waving) * damp(9, dt)
    if (this.role === 'learner') this.#wobble(dt)
    else if (this.flips > 0) this.#flip(dt)
    this.#trail(dt)
  }

  #keep(lead: Rider) {
    const { length } = this.route
    const want = lead.along - this.gap
    const off = want - this.along
    this.along += clamp(off - length * Math.round(off / length), -0.12, 0.12)
  }

  #wobble(dt: number) {
    const { clock } = this
    const slip = Math.sin(clock * 0.37) + Math.sin(clock * 0.61 + 1.3)
    const hanging = slip > 1.45 ? Math.PI : 0
    this.extra += (hanging + 0.34 * Math.sin(clock * 3.1) + 0.2 * Math.sin(clock * 5.3) - this.extra) * damp(hanging ? 5 : 3.4, dt)
    this.wish = hanging ? 0.35 : 0.8 + 0.45 * Math.sin(clock * 0.9)
    this.y += 0.16 * Math.sin(clock * 2.7)
    this.#way += 0.02 * Math.sin(clock * 4.3)
  }

  #flip(dt: number) {
    this.extra += dt * 7.4
    if (this.extra < TAU) return
    this.extra = 0
    this.flips--
  }

  #trail(dt: number) {
    const sparks = this.#sparks
    const drops = this.#drops
    for (let i = 0; i < SPARKS; i++) {
      const o = i * 4
      sparks[o + 3] += dt
      sparks[o] += drops[i * 3] * dt
      sparks[o + 1] += drops[i * 3 + 1] * dt
      sparks[o + 2] += drops[i * 3 + 2] * dt
      drops[i * 3 + 1] -= 0.8 * dt
    }
    this.#due -= dt * clamp(this.speed / 6, 0.25, 1.4)
    if (this.#due > 0) return
    this.#due = EVERY
    const { random } = this
    const i = (this.#spark = (this.#spark + 1) % SPARKS)
    const back = 1.28 * this.size
    sparks[i * 4] = this.x + Math.sin(this.yaw) * back + (random() - 0.5) * 0.3
    sparks[i * 4 + 1] = this.y - Math.sin(this.pitch) * back + (random() - 0.5) * 0.3
    sparks[i * 4 + 2] = this.z + Math.cos(this.yaw) * back + (random() - 0.5) * 0.3
    sparks[i * 4 + 3] = 0
    for (let k = 0; k < 3; k++) drops[i * 3 + k] = (random() - 0.5) * 0.9 + (k === 1 ? 0.25 : 0)
  }

  paint(stage: Stage, crew: Crew, dt: number) {
    const { guest, yaw, size, x, y, z } = this
    const pitch = this.pitch + this.nose
    const roll = this.roll + this.extra
    const cr = Math.cos(roll) * SEAT * size
    const sr = -Math.sin(roll) * SEAT * size
    const lift = Math.cos(pitch) * cr
    const deep = Math.sin(pitch) * cr
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    this.#seen = crew.draw(guest, x + c * sr + s * deep, y + lift, z - s * sr + c * deep, yaw, pitch, roll, dt)
    attitude(yaw, pitch + this.#rear, roll, spin)
    stage.draw(this.broom, x, y, z, size, spin, this.#broomed, this.#sparked)
    if (!this.#seen) return
    this.#reach()
    const { tall } = guest.look.shape
    crew.spot(guest, BONE.chest, 0, 1.115, 0.075, spot)
    const droop = lerp(1.15, 0.2, ease(1, 9, this.speed))
    attitude(yaw, pitch * 0.7 + droop, roll * 0.85, spin)
    stage.draw(this.cape, spot[0], spot[1], spot[2], tall * 0.98, spin, this.#flown)
    if (this.hatless > 0) return
    const wide = crew.turn(guest, BONE.head, turned)
    crew.spot(guest, BONE.head, 0, 1.545, 0.012, spot)
    stage.draw(this.hat, spot[0], spot[1], spot[2], wide * 0.98, turned, this.#worn)
  }

  #reach() {
    const { puppet, look } = this.guest.actor
    const { at, turns } = puppet
    const { tall, chest, belly, torso } = look.shape
    const m = turns[BONE.chest]
    const k = this.size / tall
    const cr = Math.cos(this.#rear)
    const sr = Math.sin(this.#rear)
    const depth = 0.15 * (Math.max(belly[1], chest[1]) - 1)
    const wide = 1 + 0.6 * (Math.max(chest[0], belly[0]) - 1)
    const { partner } = this
    for (let i = 0; i < 2; i++) {
      const bz = HANDLE[2] + i * 0.13
      const bx = i ? -0.03 : 0.03
      let dx = bx * k
      let dy = (HANDLE[1] * cr - bz * sr - SEAT) * k
      let dz = (HANDLE[1] * sr + bz * cr) * k
      if (partner && this.side * partner.side < 0 && (this.side > 0 ? i === 1 : i === 0)) {
        dx = (-this.side + (i ? 0.02 : -0.02)) / tall
        dy = 0.3
        dz = -0.1
      }
      this.#clasp(dx - (at[BONE.chest * 3] - at[0]), dy - (at[BONE.chest * 3 + 1] - at[1]), dz - (at[BONE.chest * 3 + 2] - at[2]), i, m, wide, torso, depth)
    }
  }

  #clasp(dx: number, dy: number, dz: number, i: number, m: ArrayLike<number>, wide: number, torso: number, depth: number) {
    const sign = i ? -1 : 1
    this.#hands[i * 3] = (sign * (m[0] * dx + m[3] * dy + m[6] * dz)) / wide
    this.#hands[i * 3 + 1] = (m[1] * dx + m[4] * dy + m[7] * dz) / torso
    this.#hands[i * 3 + 2] = -(m[2] * dx + m[5] * dy + m[8] * dz) - depth
  }

  #sit(p: Pose, s: Scene) {
    const { role } = this
    const hands = this.#hands
    const { stride, torso } = s.shape
    const up = this.#waving
    const lean = this.#lean * (1 - 0.35 * up) * (1 - 0.3 * this.brake)
    const fast = clamp(this.speed / 9, 0, 1.2)
    p[PLANT] = 0
    p[LOOSE] = 1
    p[HP] = lean * 0.4
    p[BP] = lean * 0.6
    p[NP] = -lean * 0.86
    p[NR] = this.roll * 0.55
    p[BR] = this.roll * 0.12 + 0.02 * beat(s.clock * 0.7)
    p[HR] = 0.02 * beat(s.clock * 0.9)
    const high = 0.17 * stride + 0.05 * torso
    const kick = 0.018 * beat(s.clock * 1.3)
    foot(p, LEG_R, 0.055, high + 0.02 * fast + kick, -0.2 - 0.05 * fast, 0.75 + 0.25 * fast, 0.28, 0.12)
    foot(p, LEG_L, 0.055, high + 0.05 * fast - kick, -0.15 - 0.05 * fast, 0.75 + 0.25 * fast, 0.28, 0.12)
    sway(p, ARM_R, 0.3 - 0.1 * up, 0.2 + 1.75 * up + 0.22 * up * beat(s.clock * 2.6), 0.35 + 0.3 * up + 0.5 * up * beat(s.clock * 2.6 + 0.2), 0.1 + 0.9 * up, 0.1)
    if (hands[2] || hands[5]) {
      hold(p, ARM_R, hands[0], hands[1], hands[2], 1)
      hold(p, ARM_L, hands[3], hands[4], hands[5], 1)
    }
    p[ARM_R + GRIP] *= 1 - up
    breathe(p, s)
    p[SQ] += 0.012 * beat(s.clock * 1.9)
    if (role === 'learner') {
      const scared = 0.5 + 0.5 * Math.abs(Math.sin(this.extra))
      p[LOOK_Y] = -0.4
      mood(p, -0.35, 0.25 + 0.4 * scared, 1.25, 0.9, -0.7, 0.9)
    } else if (role === 'kid') mood(p, 1, 0.55 + 0.25 * beat(s.clock * 0.6), 1.1, 0.5)
    else mood(p, 0.8 + 0.2 * up, Math.max(0.4 * up, this.talk > 0 ? chatter(s.clock, s.seed) * 0.8 : 0), 1, 0.35 * up)
  }

  #broomed = (puppet: Puppet) => {
    const { broom: b } = this.#bones
    const { clock, brake } = this
    const flutter = Math.sin(clock * 21) * 0.03 * clamp(this.speed / 8, 0, 1)
    twist(puppet, b.tip, 0.05 * Math.sin(clock * 2.3) + 0.1 * brake, 0.04 * Math.sin(clock * 1.7), 0)
    twist(puppet, b.brush, -0.06 * Math.sin(clock * 2.3 - 0.9), 0, 0)
    const fan = 0.42 * brake + 0.03
    twist(puppet, b.fanU, -fan - flutter, 0, 0)
    twist(puppet, b.fanD, fan - flutter, 0, 0)
    twist(puppet, b.fanR, 0, fan + flutter, 0)
    twist(puppet, b.fanL, 0, -fan + flutter, 0)
    twist(puppet, b.lamp, -this.pitch - this.#rear + 0.3 * brake + 0.1 * Math.sin(clock * 3.3), 0, this.#swing)
  }

  #sparked = (data: Float32Array, start: number) => {
    const first = start + this.#bones.broom.spark0 * 12
    const sparks = this.#sparks
    const k = 1 / this.size
    const grow = 0.75 + this.broom.away * 0.022
    const x = -spin[0]
    const y = -spin[1]
    const z = -spin[2]
    const w = spin[3]
    for (let i = 0; i < SPARKS; i++) {
      const o = first + i * 12
      const at = i * 4
      const age = sparks[at + 3]
      const vx = (sparks[at] - this.x) * k
      const vy = (sparks[at + 1] - this.y) * k
      const vz = (sparks[at + 2] - this.z) * k
      const tx = 2 * (y * vz - z * vy)
      const ty = 2 * (z * vx - x * vz)
      const tz = 2 * (x * vy - y * vx)
      const size = age < LIFE ? grow * ease(0, 0.08, age) * (1 - (age / LIFE) ** 2) : 0
      data.fill(0, o, o + 12)
      data[o] = data[o + 5] = data[o + 10] = size
      data[o + 3] = vx + w * tx + y * tz - z * ty
      data[o + 7] = vy + w * ty + z * tx - x * tz
      data[o + 11] = vz + w * tz + x * ty - y * tx
    }
  }

  #flown = (puppet: Puppet) => {
    const { cape: b } = this.#bones
    const { clock } = this
    const wind = clamp(this.speed / 8, 0.15, 1.2)
    const pace = 7 + 4 * wind
    let i = 0
    for (const bone of [b.c1, b.c2, b.c3, b.c4, b.c5]) {
      const share = 0.35 + i * 0.17
      twist(puppet, bone, 0.26 * share * wind * Math.sin(clock * pace - i * 0.95) - 0.05 * i * (1 - wind), 0.07 * share * Math.sin(clock * 3.1 - i * 0.7) - this.#rate * 0.05, 0.06 * Math.sin(clock * 4.7 - i))
      i++
    }
  }

  #worn = (puppet: Puppet) => {
    const { hat: b } = this.#bones
    const lag = this.#lag
    twist(puppet, b.h1, 0.28 * lag, 0, 0.1 * this.#swing)
    twist(puppet, b.h2, 0.5 * lag, 0, 0.25 * this.#swing)
    twist(puppet, b.h3, 0.7 * lag, 0, 0.45 * this.#swing)
  }
}
