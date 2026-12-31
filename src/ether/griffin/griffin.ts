import { attitude, clamp, curve, damp, ease, lerp, rotate, seeded, TAU, wrapAngle } from '../../wings/math.ts'
import { Springs } from '../../wings/beasts/spring.ts'
import { Bones, type BoneRow } from '../bones.ts'
import { Feet } from '../feet.ts'
import { Limb } from '../limb.ts'
import type { Step } from '../way.ts'
import { GRIP, HIPS, POSE, POSES, ROOF, STRIDE, type Pose } from './plan.ts'
import { Trip, type Place } from './trip.ts'
import { beat, press, Wings } from './wings.ts'

export type Act = 'sleep' | 'wake' | 'stand' | 'sit' | 'stretch' | 'groom' | 'claws' | 'yawn' | 'cry' | 'roar' | 'watch' | 'leave' | 'sky' | 'settle'
export type Cue = 'cry' | 'roar' | 'purr' | 'claws' | 'beat' | 'land' | 'grab'

export interface Sense {
  x: number
  y: number
  z: number
  near: boolean
}

const LEGS = ['R', 'L'] as const
const NECK = ['neck', 'neck2', 'neck3', 'head'] as const
const TAIL = ['tail', 'tail2', 'tail3', 'tail4', 'tuft'] as const
const PACE = [1.7, 1.9, 1.9, 1.9, 2.1, 2.2, 2.3, 2.6, 1.5, 1.4, 1.4, 4, 1.8, 3] as const
const N = POSE.length
const at = (name: (typeof POSE)[number]) => POSE.indexOf(name)
const Y = at('y')
const PITCH = at('pitch')
const NECK0 = at('neck')
const TAIL0 = at('tail')
const EAR = at('ear')
const RAISE = at('raise')
const LID = at('lid')
const FRONT = at('front')
const HIND = at('hind')
const S = { yaw: N, tilt: N + 1, jaw: N + 2, fold: N + 3, lift: N + 4, thump: N + 5, swing: N + 6, curl: N + 7, bank: N + 8, slope: N + 9, up: N + 10, high: N + 11, tilted: N + 12, grip: N + 13, nod: N + 14, sway: N + 15 } as const
const SPREAD = 0.4
const TUCK = [0.62, 1.3, -1.35, 0.55, 1.62, 2.75] as const

const q = new Float32Array(4)
const p = new Float32Array(3)
const box = new Float32Array(4)
const goal: Step = { x: 0, z: 0, yaw: 0 }

export class Griffin {
  readonly bones: Bones
  readonly wings: Wings
  readonly feet: Feet
  readonly limbs: Limb[]
  readonly trip = new Trip()
  readonly here = { x: 0, y: 0, z: 0, yaw: 0 }
  readonly sense: Sense = { x: 1e4, y: 0, z: 1e4, near: false }
  readonly lids = new Float32Array(2)
  readonly cargo = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }
  act: Act = 'stand'
  place: Place = 'home'
  clock = 0
  time = 0
  breath = 0
  wave = 0
  glow = 0
  swell = 0
  dream = 0
  raise = 0
  puff = 9
  loaded = false
  grip = 0
  peek = 0
  cue: (cue: Cue, x: number, y: number, z: number, power: number) => void = () => {}
  #ids: Record<string, number> = {}
  #springs = new Springs(N + 16)
  #goal = new Float64Array(N)
  #jaw = 0
  #fold = 1
  #lift = 0
  #turn = 0
  #tilt = 0
  #curl = 0
  #side = 1
  #next = 5
  #done = 0
  #flap = 0
  #power = 0
  #wink = 2
  #tail = 0
  #wag = 0
  #song = 1e3
  #tips: number[][]
  #random = seeded(4099)
  #still = (_: number, out: Step) => Object.assign(out, goal)

  constructor(rows: BoneRow[], fold: number[][], quills: number[][]) {
    this.bones = new Bones(rows)
    for (const name of this.bones.names) this.#ids[name] = this.bones.index(name)
    this.wings = new Wings(this.bones, fold, quills)
    const { joints } = this.bones
    this.#tips = LEGS.map((side) => {
      const bone = this.#ids[`prime5${side}`]
      const [, x, y, z, long] = quills.find(([id]) => id === bone) ?? [bone, 0, 0, 1, 2]
      return [bone, joints[bone * 3] + x * long, joints[bone * 3 + 1] + y * long, joints[bone * 3 + 2] + z * long]
    })
    this.limbs = [
      ...LEGS.map((side, i) => new Limb(this.bones, { bones: [`arm${side}`, `fore${side}`, `shank${side}`, `claw${side}`], ground: [i ? -0.9 : 0.9, 0, -1.2], toe: 0.45, share: 0, give: 0.08 })),
      ...LEGS.map((side, i) => new Limb(this.bones, { bones: [`thigh${side}`, `shin${side}`, `hock${side}`, `paw${side}`], ground: [i ? -0.86 : 0.86, 0, 1.3], toe: 0.42, share: 0.7, give: 0.08 }))
    ]
    this.feet = new Feet(this.limbs, STRIDE)
    this.stay('home')
  }

  stay(place: Place, act: Act = 'stand') {
    const { x, y, z, yaw } = this.trip.spot(place)
    this.place = place
    Object.assign(this.here, { x, y, z, yaw })
    this.feet.ahead.fill(0)
    this.feet.stand(this.here)
    this.#springs.set(S.up, 0)
    this.#springs.set(S.fold, 1)
    this.begin(act)
    for (let i = 0; i < 40; i++) this.step(1 / 30)
  }

  go(to: Place, rounds = 1) {
    if (this.aloft) return
    this.trip.plan(this.place, to, rounds)
    this.begin('leave')
  }

  fetch(from: 'home' | 'ward') {
    if (this.aloft) return false
    this.loaded = true
    this.grip = this.peek = 0
    this.trip.plan(from === 'home' ? 'homelift' : 'wardlift', 'drop', 1, this.here.yaw)
    this.begin('leave')
    return true
  }

  grab() {
    this.grip = 1
    this.#tell('grab')
  }

  release() {
    const { trip, act } = this
    if (!this.loaded) return
    this.loaded = false
    this.grip = this.peek = 0
    if (act === 'leave') this.begin('stand')
    else if (!trip.over) trip.settle()
    else {
      trip.plan('ward', 'home', 1)
      trip.start(this.here.yaw, true)
    }
  }

  get aloft() {
    return this.act === 'leave' || this.act === 'sky'
  }

  begin(act: Act) {
    this.act = act
    this.clock = 0
    this.#done = 0
    this.#side = this.#random() < 0.5 ? 1 : -1
    if (act === 'stand') this.#next = 3.5 + this.#random() * 4
    if (act === 'sit') this.#next = 7 + this.#random() * 7
    if (act === 'watch') this.#next = 5 + this.#random() * 4
    if (act === 'sleep') this.#next = 26 + this.#random() * 24
  }

  #set(pose: Pose, k = 1) {
    const list = POSES[pose]
    for (let i = 0; i < N; i++) this.#goal[i] += (list[i] - this.#goal[i]) * k
  }

  #once(time: number) {
    if (this.clock < time || this.#done > 0) return false
    this.#done = 1
    return true
  }

  #tell(cue: Cue, power = 1) {
    this.bones.spot(this.#ids.head, 0, 4.85, -3, p)
    this.cue(cue, p[0], p[1], p[2], power)
  }

  #decide() {
    const roll = this.#random()
    if (this.act === 'sleep') this.begin('wake')
    else if (this.act === 'wake') this.begin('stretch')
    else if (this.act === 'stretch') this.begin(roll < 0.5 ? 'yawn' : 'stand')
    else if (this.act === 'settle') this.begin(roll < 0.5 ? 'groom' : 'stand')
    else if (this.act === 'sit') this.begin(roll < 0.35 ? 'groom' : roll < 0.6 ? 'yawn' : 'stand')
    else if (this.act === 'groom' || this.act === 'claws' || this.act === 'cry' || this.act === 'roar') this.begin(roll < 0.4 ? 'sit' : 'stand')
    else if (this.act === 'yawn') this.begin(roll < 0.6 && this.place === 'home' ? 'sleep' : 'sit')
    else if (this.sense.near && roll < 0.5) this.begin('watch')
    else this.begin(roll < 0.22 ? 'groom' : roll < 0.4 ? 'claws' : roll < 0.58 ? 'cry' : roll < 0.8 ? 'sit' : 'yawn')
  }

  #play(dt: number) {
    const { clock: t } = this
    this.#jaw = this.#tilt = this.#lift = this.#curl = this.#wag = 0
    this.#fold = 1
    this.#turn = Math.sin(this.time * 0.31) * 0.4 + Math.sin(this.time * 0.17 + 1) * 0.35
    let want = 0
    switch (this.act) {
      case 'stand':
        this.#set('stand')
        if (t > this.#next) this.#decide()
        break
      case 'watch':
        this.#set('alert')
        this.#tilt = Math.sin(t * 0.9) > 0.2 ? 0.42 * this.#side : 0
        if (t > this.#next) this.#decide()
        break
      case 'sit':
        this.#set('sit')
        if (t > this.#next) this.#decide()
        break
      case 'sleep':
        this.#set('sleep')
        this.#turn = -1.5 * ease(0.4, 2.4, t)
        this.#curl = 1
        this.dream += (1 - this.dream) * damp(t > 3 ? 0.6 : 0, dt)
        if (this.#once(3.5)) this.#tell('purr', 0.7)
        if (t > this.#next) this.#decide()
        break
      case 'wake':
        this.#set(t < 2.2 ? 'lie' : 'stand')
        this.#turn *= ease(1.4, 2.4, t)
        this.#curl = 1 - ease(0.8, 2, t)
        if (t > 3.4) this.#decide()
        break
      case 'stretch':
        this.#set(t < 2.7 ? 'reach' : t < 4.6 ? 'trail' : 'stand')
        this.#turn *= 0.15
        this.#jaw = curve([0, 0, 1, 0.1, 1.8, 0.55, 2.7, 0], t)
        this.#fold = curve([0, 1, 1.5, 0.5, 2.5, 0.42, 3.8, 0.9, 4.8, 1], t)
        this.#lift = curve([0, 0, 1.5, 0.5, 2.5, 0.6, 3.8, 0.1, 4.8, 0], t) + Math.sin(t * 31) * 0.014 * ease(1.4, 1.9, t) * (1 - ease(2.4, 2.9, t))
        if (t > 5.6) this.#decide()
        break
      case 'yawn':
        this.#set(t < 2.3 ? 'yawn' : 'stand')
        this.#turn *= 0.2
        this.#jaw = curve([0, 0, 0.7, 0.35, 1.3, 1, 1.9, 0.9, 2.5, 0], t)
        if (t > 3.4) this.#decide()
        break
      case 'groom':
        this.#set(t < 6.4 ? 'preen' : 'stand')
        this.#turn = (t < 6.4 ? 1.95 : 0.2) * this.#side
        this.#jaw = t > 1.3 && t < 6.2 ? 0.14 + 0.14 * Math.sin(t * 15 + Math.sin(t * 2.3) * 2) : 0
        this.#fold = curve([0, 1, 1.2, 0.86, 5.8, 0.84, 7, 1], t)
        this.#lift = curve([0, 0, 1.2, 0.22, 5.8, 0.24, 7, 0], t)
        if (t > 7.6) this.#decide()
        break
      case 'claws':
        this.#set(t < 5 ? 'scratch' : 'stand')
        this.#turn *= 0.25
        if (t < 5 && Math.floor(t * 1.7) > Math.max(1, this.#done)) {
          this.#done = Math.floor(t * 1.7)
          this.#tell('claws', 0.55 + 0.35 * this.#random())
        }
        if (t > 6) this.#decide()
        break
      case 'cry':
        this.#set(t < 5.4 ? 'cry' : 'stand')
        this.#turn *= 0.12
        this.#fold = curve([0, 1, 0.5, 0.9, 1.7, 0, 5, 0, 7.6, 1], t)
        this.#lift = curve([0, 0, 1.7, 0.62, 3.4, 0.5, 5, 0.58, 7.6, 0], t)
        this.#jaw = curve([1.7, 0, 2.1, 0.95, 3.6, 0.8, 4.1, 0], t)
        want = t > 1.2 && t < 5.4 ? 1 : 0
        if (this.#once(1.95)) this.#tell('cry')
        if (t > 8.4) this.#decide()
        break
      case 'roar':
        this.#set(t < 0.55 ? 'crouch' : t < 2.3 ? 'roar' : 'stand')
        this.#turn *= 0.1
        this.#jaw = curve([0.4, 0, 0.75, 1, 1.9, 0.85, 2.3, 0], t)
        this.#fold = curve([0, 1, 0.8, 0.62, 1.9, 0.66, 3.4, 1], t)
        this.#lift = curve([0, 0, 0.8, 0.7, 1.9, 0.6, 3.4, 0], t)
        want = t > 0.5 && t < 2.4 ? 0.8 : 0
        if (this.#once(0.8)) {
          this.puff = 0
          this.#tell('roar')
        }
        if (t > 4) this.#decide()
        break
      case 'leave':
        this.#leave(t)
        want = 1
        break
      case 'sky':
        want = 1
        break
      case 'settle':
        this.#set(t < 0.5 ? 'crouch' : t < 3 ? 'alert' : 'stand')
        this.#turn *= 0.3
        this.#fold = curve([0, 0.14, 0.45, 0.2, 1.7, 0.86, 2.6, 0.92, 3.4, 1], t)
        this.#lift = curve([0, 1.2, 0.8, 1.15, 1.9, 0.5, 2.9, 0.06, 3.4, 0], t)
        want = 1 - ease(0.8, 2.2, t)
        if (t > 4.6) this.#decide()
    }
    if (this.place === 'gate' && this.act !== 'leave' && this.act !== 'sky' && this.act !== 'settle') this.#fold = Math.max(this.#fold, 0.86)
    if (this.act !== 'sleep') this.dream += (0 - this.dream) * damp(2.4, dt)
    this.glow += (want - this.glow) * damp(want > this.glow ? 2.6 : 1.3, dt)
    this.wave = want > 0 ? Math.min(1.4, this.wave + dt * 0.95) : this.glow < 0.05 ? 0 : this.wave
  }

  #leave(t: number) {
    this.#set('crouch')
    this.#turn = 0
    this.#wag = Math.sin(t * 20) * 0.075 * ease(0.2, 0.45, t) * (1 - ease(0.9, 1.1, t))
    this.#fold = curve([0, 1, 0.7, 0.92, 1.15, 0.14], t)
    this.#lift = curve([0, 0, 0.7, 0.2, 1.15, 1.2], t)
    if (t < 1.18) return
    this.trip.start(this.here.yaw)
    this.begin('sky')
    this.#flap = 0
    this.#power = 1
  }

  dawn() {
    const { trip, here } = this
    trip.plan('dawn', 'home', 1)
    trip.start(0)
    here.x = trip.x
    here.y = trip.y
    here.z = trip.z
    here.yaw = trip.yaw
    this.begin('sky')
    this.#flap = 0
    this.#power = 1
    this.#springs.set(S.up, 1)
    this.#springs.set(S.fold, 0)
    this.wave = 0
    this.#song = 1e3
    this.#pose(0)
  }

  sing() {
    this.#song = 0
    this.wave = 0
    this.#tell('cry')
  }

  #fly(dt: number) {
    const { trip, here } = this
    const springs = this.#springs
    trip.step(dt)
    here.x = trip.x
    here.y = trip.y
    here.z = trip.z
    const swing = wrapAngle(trip.yaw - here.yaw)
    const rate = clamp(swing * 3.4, -1.5, 1.5)
    here.yaw = wrapAngle(here.yaw + rate * dt)
    const flare = trip.flare
    this.#set('sky')
    const proud = trip.show
    if (flare > 0) this.#set('flare', flare)
    if (proud > 0) this.#set('proud', proud)
    if (this.peek > 0) this.#set('peek', this.peek)
    this.#turn = clamp(rate * 0.5, -0.5, 0.5) * (1 - proud)
    const effort = clamp(trip.effort, 0, 1)
    this.#power += (effort - this.#power) * damp(2.2, dt)
    const before = this.#flap
    const pace = lerp(lerp(0.72, 1.3, Math.max(this.#power * 0.6, flare, trip.hover)), 0.62, proud)
    this.#flap = trip.leap > 0.5 ? 0 : this.#flap + dt * pace
    if (Math.floor(this.#flap) !== Math.floor(before) && this.#power > 0.25) this.#tell('beat', clamp(this.#power, 0.3, 1))
    const wide = lerp(0.1, 0.78, this.#power)
    this.#fold = lerp(0.1 * Math.max(0, -press(this.#flap)) * this.#power * 2.2 + trip.tight * 0.24, 0.14, trip.leap)
    const low = this.loaded ? 1 - ease(1.5, 9, trip.left) : 0
    this.#lift = lerp(lerp(0.12 + wide * (1 - low * 0.5) * beat(this.#flap) + flare * 0.42 + low * 0.34, 0.06 + 0.34 * beat(this.#flap), proud), 1.2, trip.leap)
    this.#song += dt
    this.#jaw = curve([0, 0, 0.25, 0.95, 1.7, 0.8, 2.2, 0], this.#song)
    if (trip.show > 0.92 && this.#song > 9) this.sing()
    springs.pull(S.bank, clamp(rate * trip.speed * 0.075, -0.75, 0.75) * (1 - proud), 1.1, 0.95, dt)
    const nose = this.loaded ? clamp(trip.slope * 0.55 * (1 - ease(0.7, 1.3, Math.abs(trip.slope))), -0.34, 0.34) + flare * 0.14 : clamp(trip.slope * 0.72, -0.5, 0.75) + flare * 0.42
    springs.pull(S.slope, lerp(nose, 0.98, proud), 1.2, 0.95, dt)
    this.feet.stand(trip.nearing ? trip.end : here)
    if (!trip.over || this.loaded) return
    this.place = trip.to as Place
    Object.assign(here, { x: trip.end.x, y: trip.end.y, z: trip.end.z })
    here.yaw = trip.end.yaw
    this.feet.stand(here)
    springs.kick(S.thump, -2.6)
    this.begin('settle')
    this.#tell('land')
  }

  step(dt: number) {
    const { feet, here, trip } = this
    const springs = this.#springs
    this.time += dt
    this.clock += dt
    this.puff += dt
    this.breath += dt / (this.act === 'sleep' ? 5.2 : this.aloft ? 2 : 3.4)
    this.#play(dt)
    if (this.act === 'sky') this.#fly(dt)
    else {
      springs.pull(S.bank, 0, 1.4, 1, dt)
      springs.pull(S.slope, 0, 1.6, 1, dt)
      const spot = trip.spot(this.place)
      if (this.act !== 'settle' || this.clock > 3.2) here.yaw = wrapAngle(here.yaw + clamp(wrapAngle(spot.yaw - here.yaw), -0.7 * dt, 0.7 * dt))
    }
    for (let i = 0; i < 4; i++) feet.ahead[i] = this.aloft ? 0 : this.#goal[i < 2 ? FRONT : HIND]
    if (this.act !== 'sky') {
      goal.x = here.x
      goal.z = here.z
      goal.yaw = here.yaw
      feet.step(dt, 0, here, this.#still)
    }
    this.#pose(dt)
  }

  #pose(dt: number) {
    const { bones, here, wings, time } = this
    const ids = this.#ids
    const springs = this.#springs
    const sky = this.act === 'sky'
    const wanted = this.#goal
    for (let i = 0; i < N; i++) springs.pull(i, wanted[i], PACE[i], 0.92, dt)
    const now = springs.at
    const up = clamp(springs.pull(S.up, sky && !(this.trip.nearing && this.trip.left < 5) ? 1 : 0, 2.4, 1, dt), 0, 1)
    const air = Math.sin(this.breath * TAU)
    this.swell = (this.act === 'sleep' ? 0.075 : 0.04) * air
    const thump = springs.pull(S.thump, 0, 3.4, 0.55, dt)
    const push = sky ? press(this.#flap) * this.#power : 0
    const high = springs.pull(S.high, push * 0.42, 3, 0.8, dt)
    const calm = this.loaded ? ease(0, 5, this.trip.left) : 1
    const bank = springs.at[S.bank] * calm
    const slope = springs.at[S.slope] * calm
    const lift = now[Y] + thump * 0.5 + high * up * calm + air * 0.012 * (1 - up)
    const pitch = now[PITCH] + slope - push * 0.05 * up * calm
    const c = Math.cos(here.yaw)
    const s = Math.sin(here.yaw)
    attitude(here.yaw + this.#wag, pitch, bank, q)
    bones.seat(ids.hips, here.x + HIPS[2] * s, here.y + HIPS[1] + lift, here.z + HIPS[2] * c, q)
    if (sky) this.#hang(dt, lift, pitch, bank)
    bones.turn(ids.belly, now[2] + air * 0.012)
    bones.hang(ids.belly)
    bones.turn(ids.chest, now[3] + air * 0.014 + push * 0.04 * up)
    bones.hang(ids.chest)
    this.#head(dt, bank)
    wings.fold = springs.pull(S.fold, this.#fold, sky ? 3.4 : 1.8, 0.95, dt)
    wings.lift = springs.pull(S.lift, this.#lift, sky ? 4.2 : 1.8, 0.9, dt)
    wings.hand = sky ? 0.1 + beat(this.#flap - 0.13) * this.#power * 0.62 : wings.lift * 0.35
    wings.twist = -push * 0.16 - Math.max(0, now[PITCH] - 0.16) * 0.8 * (1 - up)
    wings.load = sky ? 0.35 + push : 0.25 * (1 - wings.fold)
    wings.fan = sky ? 1 : 0.6
    wings.sweep = sky ? -0.05 - push * 0.08 + this.trip.show * SPREAD : 0
    wings.pose()
    const hold = clamp(springs.pull(S.grip, this.loaded && sky ? this.grip : 0, 3.2, 1, dt), 0, 1)
    for (let i = 0; i < 4; i++) this.#leg(i, up, hold)
    this.#follow(dt, up)
    bones.write()
  }

  #hang(dt: number, lift: number, pitch: number, bank: number) {
    const { cargo, here } = this
    const springs = this.#springs
    cargo.yaw = here.yaw
    cargo.pitch = springs.pull(S.nod, pitch * 0.8, 1.9, 0.6, dt)
    cargo.roll = springs.pull(S.sway, bank * 0.9, 1.7, 0.6, dt)
    const calm = ease(0, 4, this.trip.left)
    cargo.pitch *= calm
    cargo.roll *= calm
    attitude(cargo.yaw, cargo.pitch, cargo.roll, box)
    rotate(box, 0, 0, -HIPS[1] - ROOF, -HIPS[2], p, 0)
    cargo.x = here.x + HIPS[2] * Math.sin(here.yaw) + p[0]
    cargo.y = here.y + HIPS[1] + lift + p[1]
    cargo.z = here.z + HIPS[2] * Math.cos(here.yaw) + p[2]
  }

  #head(dt: number, bank: number) {
    const { bones, sense, here } = this
    const ids = this.#ids
    const springs = this.#springs
    const now = springs.at
    bones.spot(ids.chest, 0, 4.8, -2, p)
    const dx = sense.x - p[0]
    const dz = sense.z - p[2]
    const far = Math.sqrt(dx * dx + dz * dz)
    const facing = wrapAngle(Math.atan2(-dx, -dz) - here.yaw)
    const keen = sense.near && Math.abs(facing) < 2.3 && (this.act === 'stand' || this.act === 'watch' || this.act === 'sit' || this.act === 'roar')
    const yaw = springs.pull(S.yaw, keen ? clamp(facing, -1.7, 1.7) : this.#turn, keen ? 1.5 : 1.2, 0.92, dt)
    const drop = keen ? clamp(-Math.atan2(p[1] - 0.6 - sense.y, far) + 0.1, -0.9, 0.2) : 0
    const nod = springs.pull(S.tilted, drop, 1.4, 1, dt)
    const tilt = springs.pull(S.tilt, this.#tilt, 2.6, 0.7, dt)
    const jaw = springs.pull(S.jaw, this.#jaw, 7, 0.9, dt)
    const share = 0.25
    for (let i = 0; i < 4; i++) {
      bones.turn(ids[NECK[i]], now[NECK0 + i] + nod * (i === 3 ? 0.55 : 0.15) + Math.sin(this.breath * TAU - 0.4 * i) * 0.01, yaw * share, (i === 3 ? tilt : tilt * 0.1) - bank * share * 0.9)
      bones.hang(ids[NECK[i]])
    }
    bones.turn(ids.jaw, -jaw * 0.62)
    bones.hang(ids.jaw)
    if (this.time > this.#wink) this.#wink = this.time + 2 + this.#random() * 4
    const left = this.#wink - this.time
    const wink = left < 0.3 ? Math.sin((left / 0.3) * Math.PI) : 0
    const shut = clamp(Math.max(now[LID], wink), 0, 1)
    const awake = this.act === 'sleep' && sense.near && far < 34 ? 0.5 : 0
    this.lids[0] = shut - (yaw < 0 ? awake : 0)
    this.lids[1] = shut - (yaw >= 0 ? awake : 0)
    this.raise = clamp(now[RAISE], 0, 1.1)
    const flick = Math.sin(this.time * 1.7) * Math.sin(this.time * 0.61) > 0.72 ? 0.3 : 0
    const ear = now[EAR]
    bones.turn(ids.earR, ear + flick, 0, -flick * 0.4)
    bones.turn(ids.earL, ear, 0, 0)
    bones.hang(ids.earR)
    bones.hang(ids.earL)
    const frown = this.act === 'roar' || this.act === 'cry' ? -0.12 : now[LID] * -0.1
    bones.turn(ids.browR, frown)
    bones.turn(ids.browL, frown)
    bones.hang(ids.browR)
    bones.hang(ids.browL)
  }

  #leg(i: number, up: number, hold: number) {
    const { bones, feet, here } = this
    const ids = this.#ids
    const limb = this.limbs[i]
    const side = i % 2 ? -1 : 1
    const front = i < 2
    const heel = feet.heel[i]
    const yaw = feet.yaw[i]
    const back = limb.toe * (Math.cos(heel) - 1)
    let x = feet.x[i] + Math.sin(yaw) * back
    let z = feet.z[i] + Math.cos(yaw) * back
    let y = here.y + feet.y[i] + limb.toe * Math.max(0, Math.sin(heel))
    let lifted = heel
    let flex = feet.flex[i]
    if (front && this.act === 'claws' && this.clock > 0.7 && this.clock < 5) {
      const k = (this.clock * 1.7 + (i ? 0.5 : 0)) % 1
      const pull = k < 0.6 ? 0.42 - k * 1.3 : -0.36 + (k - 0.6) * 1.95
      const rise = k < 0.6 ? 0 : Math.sin(((k - 0.6) / 0.4) * Math.PI) * 0.34
      x -= Math.sin(yaw) * pull
      z -= Math.cos(yaw) * pull
      y += rise
      flex += rise * 2.2
      lifted += k < 0.6 ? 0.16 : rise * 1.4
    }
    if (up > 0.001) {
      bones.spot(front ? ids.chest : ids.hips, TUCK[front ? 0 : 3] * side, TUCK[front ? 1 : 4], TUCK[front ? 2 : 5], p)
      const k = ease(0, 1, up)
      x += (p[0] - x) * k
      y += (p[1] - y) * k
      z += (p[2] - z) * k
      lifted = lerp(lifted, front ? 0.75 : 1.35, k)
      flex = lerp(flex, front ? 1.1 : 0, k)
    }
    if (hold > 0.001) {
      const { cargo } = this
      rotate(box, 0, GRIP[0] * side, GRIP[1], front ? -GRIP[2] : GRIP[2], p, 0)
      x += (cargo.x + p[0] - x) * hold
      y += (cargo.y + p[1] - y) * hold
      z += (cargo.z + p[2] - z) * hold
      lifted = lerp(lifted, 0.12, hold)
      flex = lerp(flex, 0.3, hold)
    }
    limb.reach(x, y, z, up > 0.5 ? here.yaw : yaw, lifted, flex)
    if (!front) return
    const toes = i ? ids.toesL : ids.toesR
    bones.turn(toes, -lifted * 0.35 - up * 0.5 - hold * 0.35)
    bones.hang(toes)
  }

  #follow(dt: number, up: number) {
    const { bones, time } = this
    const ids = this.#ids
    const springs = this.#springs
    const base = springs.at[TAIL0]
    const curl = springs.pull(S.curl, this.#curl, 1.1, 1, dt)
    this.#tail += dt * lerp(0.9, 0.5, up)
    const swish = Math.sin(this.#tail * 1.9) * 0.16 + Math.sin(this.#tail * 0.83 + 1) * 0.12
    const swing = springs.pull(S.swing, -springs.at[S.bank] * 0.5, 1.2, 0.6, dt)
    const floor = this.here.y + 0.16
    for (let i = 0; i < 5; i++) {
      const bone = ids[TAIL[i]]
      const late = Math.sin(this.#tail * 1.9 - i * 0.7) * (0.05 + i * 0.045)
      const pitch = (i === 0 ? base : i > 2 ? -0.08 - 0.1 * up + 0.06 * Math.sin(time * 1.3 - i) : 0.04 * up) - curl * (i > 2 ? 0.16 : -0.02)
      const yaw = swish * 0.3 + late + swing * 0.3 - curl * (i ? 0.62 : 0.4)
      bones.turn(bone, pitch, yaw)
      bones.hang(bone)
      if (up > 0.5 || i > 3) continue
      const next = ids[TAIL[i + 1]] * 3
      const { joints } = bones
      bones.spot(bone, joints[next], joints[next + 1], joints[next + 2], p)
      const deep = floor - p[1]
      if (deep <= 0) continue
      bones.turn(bone, pitch - Math.min(1, deep / 0.62), yaw)
      bones.hang(bone)
    }
  }

  tip(side: number, out: Float32Array) {
    const at = this.#tips[side]
    this.bones.spot(at[0], at[1], at[2], at[3], out)
  }

  spot(name: string, x: number, y: number, z: number, out: Float32Array, to = 0) {
    this.bones.spot(this.#ids[name], x, y, z, out, to)
  }
}
