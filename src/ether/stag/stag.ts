import { attitude, clamp, curve, damp, ease, lerp, seeded, TAU, wrapAngle } from '../../wings/math.ts'
import { Springs } from '../../wings/beasts/spring.ts'
import { Bones, multiply, type BoneRow } from '../bones.ts'
import { Limb } from '../limb.ts'
import type { Step } from '../way.ts'
import { Feet } from '../feet.ts'
import { AIR, CENTRE, Leap, LOOSE, NECK as SPRING, REACH } from './leap.ts'
import { Path } from './path.ts'
import { BOW, DRINK, LEVEL, PACE, POISE, SING, STRIDE, WALK, WORLDS } from './plan.ts'

export type Act = 'stand' | 'walk' | 'drink' | 'raise' | 'shake' | 'ready' | 'leap' | 'sing' | 'bow' | 'bless'
export type Cue = 'step' | 'sip' | 'shake' | 'call' | 'paw' | 'spring' | 'land' | 'bless'

export interface Sense {
  x: number
  y: number
  z: number
  near: boolean
}

const NECK = ['neck', 'neck2', 'neck3', 'neck4', 'head'] as const
const FACE = ['jaw', 'earR', 'earL', 'hornR', 'hornL', 'tail', 'tail2'] as const
const SHARE = [0.12, 0.2, 0.22, 0.22, 0.24]
const NOD = [0.1, 0.16, 0.2, 0.24, 0.3]
const LEGS = ['R', 'L'] as const
const HIPS = [0, 20.4, 7]
const LEAN = [HIPS[1] - CENTRE[1], HIPS[2] - CENTRE[2]]
const ABOVE = 6.6
const REST = [170, 90]
const FREE: ReadonlySet<Act> = new Set<Act>(['stand', 'walk', 'raise', 'shake'])
const GRAVITY = 9.8
const CHEER = [0.012, 0.01, 0.008]

const S = { drop: 0, pitch: 1, roll: 2, yaw: 3, tilt: 4, neck: 5, jaw: 10, earR: 11, earL: 12, tail: 13, side: 14, thump: 15 } as const
const goal: Step = { x: 0, z: 0, yaw: 0 }
const q = new Float32Array(4)
const p = new Float32Array(3)
const r = new Float32Array(3)
const own = new Float32Array(4)

export class Stag {
  readonly bones: Bones
  readonly feet: Feet
  readonly limbs: Limb[]
  readonly path = new Path()
  readonly leap = new Leap()
  readonly here: Step = { x: 0, z: 0, yaw: 0 }
  readonly sense: Sense = { x: 1e4, y: 0, z: 1e4, near: false }
  readonly drift = new Float32Array(3)
  readonly pulse = new Float32Array(4).fill(9)
  act: Act = 'raise'
  clock = 0
  time = 0
  speed = 0
  breath = 0
  blink = 0
  shake = 0
  flare = 0
  festive = 0
  cue: (cue: Cue, x: number, y: number, z: number, power: number) => void = () => {}
  clear: (waited: number) => boolean = (waited) => waited > 6
  #ids: Record<string, number> = {}
  #springs = new Springs(16)
  #gaze = 0
  #want = 0
  #left = 0
  #base = 0
  #rest = 0
  #low = 1
  #bow = 0
  #song = 0
  #jaw = 0
  #paw = 0
  #dip = 0
  #tight = 0
  #next = 0
  #wink = 3
  #ear = 2
  #sipped = 0
  #random = seeded(8127)
  #hung = new Float32Array(WORLDS.length * 3)
  #was = new Float32Array(WORLDS.length * 3)
  #chest = new Float32Array(3)
  #fresh = true
  #ahead = (far: number, out: Step) => this.path.at(far, out)

  constructor(data: BoneRow[]) {
    this.bones = new Bones(data)
    for (const name of this.bones.names) this.#ids[name] = this.bones.index(name)
    this.limbs = [
      ...LEGS.map((side, i) => new Limb(this.bones, { bones: [`arm${side}`, `fore${side}`, `shank${side}`, `hoof${side}`], ground: [i ? -2.3 : 2.3, 0, -8.55], toe: 1.7, share: 0 })),
      ...LEGS.map((side, i) => new Limb(this.bones, { bones: [`thigh${side}`, `shin${side}`, `hock${side}`, `toe${side}`], ground: [i ? -2.5 : 2.5, 0, 7.95], toe: 1.7, share: 0.72 }))
    ]
    this.feet = new Feet(this.limbs, STRIDE)
    this.feet.landed = (foot, x, z, long) => {
      this.pulse[foot] = 0
      const power = clamp(long / STRIDE.long, 0.15, 1)
      this.#springs.kick(S.thump, -0.75 * power)
      this.cue('step', x, LEVEL, z, power)
    }
    this.leap.sprung = (x, z) => this.#burst('spring', x, z, 1.4)
    this.leap.landed = (hind, x, z) => this.#burst('land', x, z, hind ? 2.6 : 1.5)
    this.reset()
  }

  reset() {
    this.path.reset()
    this.leap.along = this.leap.high = this.leap.tip = this.leap.arch = 0
    this.speed = 0
    this.path.at(0, this.here)
    this.feet.ahead.fill(0)
    this.#lay(DRINK.ahead, 1)
    this.feet.stand(this.here)
    this.#low = 1
    this.#begin('raise')
    this.#fresh = true
    this.step(1 / 60)
    this.#fresh = true
    this.step(1 / 60)
  }

  get aloft() {
    return this.act === 'leap' && this.leap.time > -0.7 && this.leap.time < AIR + 0.4
  }

  #burst(cue: Cue, x: number, z: number, power: number) {
    this.pulse.fill(0)
    this.#springs.kick(S.thump, cue === 'land' ? -1.2 : 0.8)
    this.cue(cue, x, LEVEL, z, power)
  }

  #lay(ahead: number[], k: number) {
    this.feet.ahead[0] = ahead[0] * k
    this.feet.ahead[1] = ahead[1] * k
  }

  #begin(act: Act) {
    this.act = act
    this.clock = 0
    this.#sipped = 0
    if (act === 'stand') this.#next = (this.path.route === 'tour' ? 2 : 7) + this.#random() * 6
    if (act === 'walk') {
      this.#left = this.path.route === 'tour' ? this.path.left : 26 + this.#random() * 44
    }
    if (act === 'drink') this.#lay(DRINK.ahead, 1)
    if (act === 'bow') this.#lay(BOW.ahead, 1)
    if (act === 'leap') {
      this.#base = this.path.along
      this.path.at(REACH, goal)
      this.leap.begin(this.here, goal, this.feet)
      this.feet.phase = 0.74
    }
  }

  force(act: Act) {
    this.#begin(act)
  }

  answer(act: 'sing' | 'bow' | 'bless') {
    if (!FREE.has(this.act)) return false
    this.#begin(act)
    return true
  }

  hurry() {
    if (this.act === 'drink' && this.clock > 4.8 && this.clock < 13) this.clock = 13
  }

  #decide() {
    const roll = this.#random()
    const { path } = this
    if (path.left < 0.6) this.#begin('ready')
    else if (this.act === 'ready') this.#begin('leap')
    else if (this.act === 'leap') this.#begin('sing')
    else if (this.act === 'raise' || this.act === 'bless' || this.act === 'bow') this.#begin('stand')
    else if (path.route === 'tour') this.#begin('walk')
    else if (this.act === 'walk') this.#begin(roll < 0.45 ? 'drink' : 'stand')
    else if (this.act === 'drink') this.#begin(roll < 0.3 ? 'stand' : 'walk')
    else this.#begin(roll < 0.24 ? 'shake' : roll < 0.42 ? 'drink' : 'walk')
  }

  #once() {
    if (this.#sipped) return false
    this.#sipped = 1
    return true
  }

  #play(dt: number) {
    const { clock: t } = this
    let low = 0
    let flare = 0
    this.#want = this.#bow = this.#song = this.#jaw = this.#paw = 0
    this.shake = 0
    switch (this.act) {
      case 'raise':
        low = curve([0, 1, 0.9, 1, 4.9, 0], t)
        if (t > 1.7) this.#lay(DRINK.ahead, 0)
        if (t > 6) this.#decide()
        break
      case 'drink':
        low = this.#drink(t)
        break
      case 'walk':
        this.#want = Math.min(PACE, Math.sqrt(Math.max(0, this.#left) * 0.95), 0.27 / Math.max(this.#bend(), 0.02))
        if (this.#left < 0.25 && this.speed < 0.2) this.#decide()
        break
      case 'shake':
        this.shake = curve([0, 0, 0.5, 0.15, 1.1, 1, 2.6, 0.8, 3.6, 0], t)
        if (t > 1 && this.#once()) this.cue('shake', this.here.x, LEVEL + 24, this.here.z, 1)
        if (t > 4.4) this.#decide()
        break
      case 'ready':
        flare = ease(1, 6, t)
        this.#paw = Math.max(0, Math.sin(((t - 1.9) / 1.3) * Math.PI)) * (t > 1.9 && t < 4.5 ? 1 : 0)
        if (t > 3.2 + this.#sipped * 1.3 && this.#sipped < 2) {
          this.#sipped++
          this.cue('paw', this.feet.x[0], LEVEL, this.feet.z[0], 1)
        }
        if (t > 5 && this.feet.settled(this.here) && this.clear(t)) this.#begin('leap')
        break
      case 'leap':
        flare = 1
        if (this.leap.done) this.#decide()
        break
      case 'sing':
        this.#song = curve([0, 0, 0.9, 1, 4, 1, 5.4, 0], t)
        this.#jaw = curve([0.5, 0, 0.9, 1, 3.6, 0.8, 4.2, 0], t)
        flare = this.#song
        if (t > 0.7 && this.#once()) this.#say('call', 1)
        if (t > 6) this.#decide()
        break
      case 'bow':
        this.#bow = curve([0, 0, 1.7, 1, 4.6, 1, 6.4, 0], t)
        if (t > 4.4) this.#lay(BOW.ahead, 0)
        if (t > 7) this.#decide()
        break
      case 'bless':
        low = this.#bless(t, dt)
        break
      default:
        if (t > this.#next) this.#decide()
    }
    flare = Math.max(flare, this.festive)
    this.flare += (flare - this.flare) * damp(flare > this.flare ? 1.6 : 0.8, dt)
    this.#low = low
  }

  #drink(t: number) {
    if (t > 14) this.#lay(DRINK.ahead, 0)
    if (t > 18.4) this.#decide()
    const sip = Math.floor((t - 5.4) / 2.3)
    if (t > 5.4 && t < 12.6 && sip >= this.#sipped) {
      this.#sipped = sip + 1
      this.#mouth(p)
      this.cue('sip', p[0], LEVEL, p[2], sip ? 0.8 : 2.2)
    }
    return curve([0, 0, 0.9, -0.07, 4.8, 1, 13, 1, 17.6, 0], t)
  }

  #bless(t: number, dt: number) {
    this.#mouth(p)
    const { sense } = this
    const over = p[1] - sense.y - ABOVE
    const gone = (sense.x - p[0]) ** 2 + (sense.z - p[2]) ** 2 > 40 * 40
    if (!this.#sipped && !gone) {
      this.#dip = clamp(this.#dip + clamp(over * 0.036, -0.4, 0.4) * dt, 0, 0.86)
      if (this.#dip > 0.3) this.#lay(DRINK.ahead, this.#dip)
      if ((t > 1.6 && Math.abs(over) < 1.6) || t > 6) {
        this.#next = t + 3.4
        this.#once()
        this.#say('bless', 1)
      }
    } else if (gone || t > this.#next) {
      this.#dip += (0 - this.#dip) * damp(0.9, dt)
      if (this.#dip < 0.45) this.#lay(DRINK.ahead, 0)
      if (this.#dip < 0.04) this.#decide()
    }
    return this.#dip
  }

  #say(cue: Cue, power: number) {
    this.#mouth(p)
    this.cue(cue, p[0], p[1], p[2], power)
  }

  #mouth(out: Float32Array) {
    this.bones.spot(this.#ids.head, 0, 29.6, -20, out)
  }

  #bend() {
    this.path.at(1.5, goal)
    const { yaw } = goal
    this.path.at(7.5, goal)
    return Math.abs(wrapAngle(goal.yaw - yaw)) / 6
  }

  #look(dt: number) {
    const { sense, here } = this
    const dx = sense.x - this.#chest[0]
    const dz = sense.z - this.#chest[2]
    const far = Math.sqrt(dx * dx + dz * dz)
    const facing = wrapAngle(Math.atan2(-dx, -dz) - here.yaw)
    const close = this.act === 'bless'
    const keen = close || (sense.near && far < 150 && Math.abs(facing) < 2.1 && this.#low < 0.4 && this.act !== 'shake' && this.act !== 'leap' && this.act !== 'sing' && this.act !== 'bow')
    const idle = Math.sin(this.time * 0.23) * 0.35 + Math.sin(this.time * 0.11 + 2) * 0.3
    const watch = keen ? (this.act === 'walk' ? 0.55 : 1) : 0
    this.#gaze += (watch - this.#gaze) * damp(0.7, dt)
    const yaw = lerp(idle * (1 - Math.max(0, this.#low)), clamp(facing, -1.35, 1.35), this.#gaze)
    const drop = Math.atan2(this.#chest[1] + 9 - sense.y, far)
    const pitch = close ? -0.2 * this.#dip : lerp(0, clamp(0.12 - drop, -0.75, 0.16), this.#gaze)
    this.#springs.pull(S.yaw, yaw, 1.25, 0.95, dt)
    this.#springs.pull(S.tilt, pitch, 1.4, 1, dt)
  }

  step(dt: number) {
    const { feet, here, path } = this
    this.time += dt
    this.clock += dt
    if (path.route === 'ring' && !path.eager && (this.#rest -= dt) < 0) path.eager = true
    this.#play(dt)
    if (this.act === 'leap') this.#spring(dt)
    else {
      this.speed += clamp(this.#want - this.speed, -1.1 * dt, 0.62 * dt)
      if (this.speed < 0.02 && this.#want === 0) this.speed = 0
      const moved = this.speed * dt
      this.#left -= moved
      if (path.go(moved) && path.route === 'ring') this.#calm()
      if (this.act === 'walk') this.#left = Math.min(this.#left, path.left)
      path.at(0, here)
      feet.step(dt, this.speed, here, this.#ahead)
    }
    for (let i = 0; i < 4; i++) this.pulse[i] += dt
    this.#look(dt)
    this.#pose(dt)
  }

  #calm() {
    this.path.eager = false
    this.#left = Math.min(this.#left, 12 + this.#random() * 30)
    this.#rest = REST[0] + this.#random() * REST[1]
  }

  #spring(dt: number) {
    const { leap, path, here, feet } = this
    this.speed = 0
    leap.step(dt, feet)
    path.along = this.#base + leap.along
    path.at(0, here)
    leap.place(here)
    if (leap.time > LOOSE) feet.step(dt, 0, here, this.#ahead)
  }

  #pose(dt: number) {
    const { bones, feet, here, time } = this
    const ids = this.#ids
    const springs = this.#springs
    const go = clamp(this.speed / PACE, 0, 1)
    const beat = feet.phase * TAU
    const low = this.#low
    const kneel = this.#bow
    const song = this.#song
    const bow = Math.min(1, Math.max(0, low) + kneel)
    const { leap } = this
    const flying = this.act === 'leap'
    this.breath += dt / lerp(5.4, 3.6, go)
    const air = Math.sin(this.breath * TAU)
    const calm = flying ? 0 : 1 - go
    const hipsUp = Math.cos(2 * (beat - 0.17 * TAU)) * go
    const swayHips = Math.cos(beat - 0.17 * TAU) * go
    const swayChest = Math.cos(beat - 0.42 * TAU) * go
    const idleSway = Math.sin(time * 0.52) * 0.22 * calm * (1 - bow)
    const shiver = this.shake * Math.sin(time * 15)

    let tight = 0
    if (!flying) for (let i = 0; i < 4; i++) tight = Math.max(tight, this.limbs[i].short)
    this.#tight += (tight * 2.5 - this.#tight) * damp(tight * 2.5 > this.#tight ? 7 : 0.8, dt)
    const drop = springs.pull(S.drop, -this.#tight - 0.3 * go - DRINK.drop * low - BOW.drop * kneel - 0.12, 2.4, 0.9, dt)
    const thump = springs.pull(S.thump, 0, 5.2, 0.62, dt)
    const pitch = springs.pull(S.pitch, DRINK.pitch * low + BOW.pitch * kneel + hipsUp * -0.022, 3.2, 0.9, dt)
    const lift = drop + thump * 0.62 + hipsUp * 0.24 + air * 0.05 * calm
    const side = swayHips * 0.42 + idleSway

    const c = Math.cos(here.yaw)
    const s = Math.sin(here.yaw)
    const ct = Math.cos(leap.tip)
    const st = Math.sin(leap.tip)
    const hx = HIPS[0] + side
    const hy = CENTRE[1] + leap.high + LEAN[0] * ct - LEAN[1] * st
    const hz = CENTRE[2] + LEAN[1] * ct + LEAN[0] * st + DRINK.back * Math.max(0, low) + BOW.back * kneel
    attitude(here.yaw + swayHips * 0.035, pitch + leap.tip, -swayHips * 0.035 - idleSway * 0.03 + shiver * 0.05, q)
    bones.seat(ids.hips, here.x + hx * c + hz * s, LEVEL + hy + lift, here.z - hx * s + hz * c, q)
    const bend = (swayChest - swayHips) * 0.5
    const lead = this.#lead()
    bones.turn(ids.loin, 0.012 * air - DRINK.pitch * low * 0.12 + leap.arch, bend * 0.045 + lead * 0.35, (swayHips - swayChest) * 0.03 - shiver * 0.07)
    bones.turn(ids.chest, 0.01 * air + leap.arch * 0.8, bend * 0.045 + lead * 0.35, (swayHips - swayChest) * 0.035 + shiver * 0.1)
    bones.hang(ids.loin)
    bones.hang(ids.chest)

    const nod = -Math.cos(2 * (beat - 0.47 * TAU)) * go
    const yaw = springs.at[S.yaw]
    const tilt = springs.at[S.tilt]
    for (let i = 0; i < 5; i++) {
      const want = lerp(POISE[i], WALK[i], go) * (1 - bow) + DRINK.neck[i] * low + BOW.neck[i] * kneel + SING[i] * song + (flying ? curve(SPRING[i], leap.time) : 0) + nod * 0.052 * (i < 4 ? 0.6 : -1.3) + Math.sin(this.breath * TAU - 0.5 - i * 0.25) * CHEER[Math.min(i, 2)]
      const bent = springs.pull(S.neck + i, want, 3.4 - i * 0.22, 0.86, dt)
      bones.turn(ids[NECK[i]], bent + tilt * NOD[i], yaw * SHARE[i] - bend * 0.03 + shiver * 0.09, -yaw * 0.05 * (i === 4 ? 1.6 : 0.4) - shiver * 0.12)
      bones.hang(ids[NECK[i]])
    }
    this.#face(dt, bow)
    for (let i = 0; i < 4; i++) this.#leg(i)
    for (let i = 0; i < WORLDS.length; i++) this.#hang(i, dt)
    this.#follow(dt)
    bones.write()
    this.#fresh = false
  }

  #lead() {
    if (this.speed < 0.05) return 0
    this.path.at(9, goal)
    return clamp(wrapAngle(goal.yaw - this.here.yaw) * 0.5, -0.16, 0.16)
  }

  #face(dt: number, bow: number) {
    const { bones, time } = this
    const ids = this.#ids
    const springs = this.#springs
    if (time > this.#wink) this.#wink = time + 2.6 + this.#random() * 4.6
    const left = this.#wink - time
    this.blink = Math.max(left < 0.42 ? Math.sin((left / 0.42) * Math.PI) : 0, bow * 0.42)
    if (time > this.#ear) {
      this.#ear = time + 1.6 + this.#random() * 3.4
      springs.kick(this.#random() < 0.5 ? S.earR : S.earL, 5 + this.#random() * 3)
    }
    const alert = this.#gaze * 0.22
    const right = springs.pull(S.earR, alert, 9, 0.34, dt)
    const other = springs.pull(S.earL, alert, 9, 0.34, dt)
    bones.turn(ids.jaw, this.act === 'drink' && bow > 0.9 ? -0.1 * Math.max(0, Math.sin(this.clock * 5.4)) : this.#jaw * -0.3)
    bones.turn(ids.earR, right * 0.3, -right, right * 0.55)
    bones.turn(ids.earL, other * 0.3, other, -other * 0.55)
    const wag = springs.pull(S.tail, Math.sin(time * 0.9) * 0.12, 2.4, 0.5, dt)
    bones.turn(ids.tail, 0.05 * Math.sin(this.breath * TAU), wag)
    bones.turn(ids.tail2, 0.1 * Math.sin(this.breath * TAU - 0.8), wag * 1.4)
    for (let i = 0; i < FACE.length; i++) bones.hang(ids[FACE[i]])
  }

  #leg(i: number) {
    const { feet } = this
    const limb = this.limbs[i]
    const heel = feet.heel[i]
    const yaw = feet.yaw[i]
    const back = limb.toe * (Math.cos(heel) - 1)
    const x = feet.x[i] + Math.sin(yaw) * back
    const z = feet.z[i] + Math.cos(yaw) * back
    const paw = i ? 0 : this.#paw
    limb.reach(x - Math.sin(yaw) * paw * 1.1, LEVEL + feet.y[i] + paw * 2.7 + limb.toe * Math.max(0, Math.sin(heel)), z - Math.cos(yaw) * paw * 1.1, yaw, heel + paw * 0.8, feet.flex[i] + paw * 1.05)
  }

  #hang(i: number, dt: number) {
    const { bones, time } = this
    const hung = this.#hung
    const was = this.#was
    const { name, long, spin } = WORLDS[i]
    const id = this.#ids[name]
    if (!long) {
      bones.turn(id, 0, Math.sin(time * spin) * 0.95)
      bones.hang(id)
      return
    }
    bones.hang(id)
    const at = id * 3
    const k = i * 3
    const px = bones.wp[at]
    const py = bones.wp[at + 1]
    const pz = bones.wp[at + 2]
    if (this.#fresh) {
      hung[k] = was[k] = px
      hung[k + 1] = was[k + 1] = py - long
      hung[k + 2] = was[k + 2] = pz
    }
    const keep = Math.exp(-0.55 * dt)
    for (let n = 0; n < 3; n++) {
      const v = (hung[k + n] - was[k + n]) * keep
      was[k + n] = hung[k + n]
      hung[k + n] += v - (n === 1 ? GRAVITY * dt * dt : 0)
    }
    let dx = hung[k] - px
    let dy = hung[k + 1] - py
    let dz = hung[k + 2] - pz
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
    dx /= far
    dy /= far
    dz /= far
    hung[k] = px + dx * long
    hung[k + 1] = py + dy * long
    hung[k + 2] = pz + dz * long
    const w = Math.sqrt(Math.max(1e-6, (1 - dy) / 2))
    q[0] = (-dz * 0.5) / w
    q[1] = 0
    q[2] = (dx * 0.5) / w
    q[3] = w
    attitude(spin ? time * spin : this.here.yaw + Math.sin(time * 0.4 + i) * 0.3, 0, 0, own)
    multiply(q, 0, own, 0, bones.wq, id * 4)
  }

  #follow(dt: number) {
    const { bones, drift } = this
    bones.spot(this.#ids.neck2, 0, 24, -11, r)
    const chest = this.#chest
    if (this.#fresh) chest.set(r)
    const soft = damp(1.6, dt)
    for (let k = 0; k < 3; k++) {
      const v = clamp((r[k] - chest[k]) / Math.max(dt, 1e-3), -14, 14)
      drift[k] += (v - drift[k]) * soft
      chest[k] = r[k]
    }
  }

  spot(name: string, x: number, y: number, z: number, out: Float32Array) {
    this.bones.spot(this.#ids[name], x, y, z, out)
  }

  get heart(): ArrayLike<number> {
    return this.#chest
  }
}

