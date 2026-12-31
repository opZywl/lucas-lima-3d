import type { Puppet } from '../../life/skin/puppet.ts'
import { twist } from '../../wings/draw/turn.ts'
import { attitude, clamp, damp, ease, lerp, rotate, seeded, wrapAngle } from '../../wings/math.ts'
import { Part, type Stage } from '../draw/stage.ts'
import { GOODS } from '../draw/tones.ts'
import type { Scene } from '../owls/roost.ts'
import { span } from '../ways.ts'
import { BREATH } from './acts.ts'
import type { Floater, Passenger } from './floater.ts'

export type Ware = keyof typeof GOODS

const turn = new Float32Array(4)
const tip = new Float32Array(3)

const lay = (data: Float32Array, start: number, bone: number, joints: ArrayLike<number>, x: number, y: number, z: number, q: ArrayLike<number>, sx: number, sy = sx, sz = sx) => {
  const i = start + bone * 12
  const j = bone * 3
  const qx = q[0]
  const qy = q[1]
  const qz = q[2]
  const qw = q[3]
  const jx = joints[j]
  const jy = joints[j + 1]
  const jz = joints[j + 2]
  data[i] = (1 - 2 * (qy * qy + qz * qz)) * sx
  data[i + 1] = 2 * (qx * qy - qw * qz) * sy
  data[i + 2] = 2 * (qx * qz + qw * qy) * sz
  data[i + 4] = 2 * (qx * qy + qw * qz) * sx
  data[i + 5] = (1 - 2 * (qx * qx + qz * qz)) * sy
  data[i + 6] = 2 * (qy * qz - qw * qx) * sz
  data[i + 8] = 2 * (qx * qz - qw * qy) * sx
  data[i + 9] = 2 * (qy * qz + qw * qx) * sy
  data[i + 10] = (1 - 2 * (qx * qx + qy * qy)) * sz
  data[i + 3] = x - data[i] * jx - data[i + 1] * jy - data[i + 2] * jz
  data[i + 7] = y - data[i + 4] * jx - data[i + 5] * jy - data[i + 6] * jz
  data[i + 11] = z - data[i + 8] * jx - data[i + 9] * jy - data[i + 10] * jz
}

export abstract class Good<Bone extends string = string> {
  readonly part: Part
  readonly bones: Record<Bone, number>
  readonly joints: ArrayLike<number>
  clock = 0

  constructor(stage: Stage, name: Ware, bones: readonly Bone[]) {
    this.part = new Part(name, GOODS[name])
    this.bones = stage.bones(name, bones)
    this.joints = stage.casts.get(name)!.puppet.rig.joints
  }

  update(dt: number, _floater: Floater, _scene: Scene) {
    this.clock += dt
  }

  paint(stage: Stage, x: number, y: number, z: number, spin: ArrayLike<number>) {
    stage.draw(this.part, x, y, z, 1, spin, this.pose, this.touch)
  }

  pose = (_puppet: Puppet) => {}
  touch: ((data: Float32Array, start: number) => void) | null = null
}

const REST = [0, 0.86, -0.1] as const
const LIP = [-0.385, 0.115, 0] as const
const LID = 0.135
const ROUND = 7.4
const GO = 2.1
const POUR = 3.3
const STOP = 5
const HOME = 5.5
const ABOVE = 0.3
const STEAM = 1.9

export class Picnic extends Good {
  readonly pot = new Float32Array([REST[0], REST[1], REST[2]])
  yaw = 0.6
  tilt = 0
  flow = 0
  who = 0
  #t = 0
  #lid = 0
  #joy = 0
  #cups: Passenger[] | null = null

  constructor(stage: Stage) {
    super(stage, 'picnic', ['pot', 'cover', 'stream', 'steam0', 'steam1', 'steam2', 'basket', 'jar'])
    this.touch = this.#touch
  }

  override update(dt: number, floater: Floater, scene: Scene) {
    super.update(dt, floater, scene)
    const { pot } = this
    const cups = (this.#cups ??= floater.folk.filter(sips))
    const before = this.#t
    this.#t += dt
    if (this.#t >= ROUND) {
      this.#t -= ROUND
      this.who = (this.who + 1) % Math.max(1, cups.length)
    }
    const t = this.#t
    const guest = cups[this.who]
    const near = floater.away < 18
    if (before < POUR + 0.25 && t >= POUR + 0.25 && near) scene.say('bubbles', { position: floater.rug, volume: 0.4, rate: 1.2 })
    const going = ease(GO, POUR, t) * (1 - ease(STOP, HOME + 0.7, t))
    const pouring = ease(POUR - 0.1, POUR + 0.3, t) * (1 - ease(STOP - 0.25, STOP + 0.15, t))
    for (const cup of cups) cup.mind.tea += ((cup === guest && t > GO - 0.4 && t < HOME ? 1 : 0) - cup.mind.tea) * damp(5, dt)
    this.#joy = pouring
    for (const one of floater.folk) if (one.role === 'treat') one.mind.keen += (Math.max(pouring, floater.wave > 0 ? 1 : 0) - one.mind.keen) * damp(5, dt)
    this.tilt = 0.62 * pouring
    this.flow += ((pouring > 0.6 ? 1 : 0) - this.flow) * damp(14, dt)
    this.#lid = 0.012 * Math.abs(Math.sin(this.clock * 19)) * (0.4 + 0.6 * Math.sin(this.clock * 0.9) ** 2)
    let x = REST[0] + 0.05 * Math.sin(this.clock * 0.8)
    let y = REST[1] + 0.045 * Math.sin(this.clock * 1.7)
    let z = REST[2] + 0.05 * Math.cos(this.clock * 0.63)
    let yaw = 0.6 + 0.25 * Math.sin(this.clock * 0.5)
    if (guest && going > 0.001) {
      const { cup } = guest
      const aim = Math.atan2(cup[2] - REST[2], -(cup[0] - REST[0]))
      yaw += wrapAngle(aim - yaw) * going
      attitude(yaw, 0, this.tilt, turn)
      rotate(turn, 0, LIP[0], LIP[1], LIP[2], tip, 0)
      x += (cup[0] - tip[0] - x) * going
      y += (cup[1] + ABOVE - tip[1] - y) * going + 0.12 * Math.sin(going * Math.PI)
      z += (cup[2] - tip[2] - z) * going
    }
    this.yaw = yaw
    pot[0] = x
    pot[1] = y
    pot[2] = z
  }

  lip(out: number[] | Float32Array) {
    const { pot } = this
    attitude(this.yaw, 0, this.tilt, turn)
    rotate(turn, 0, LIP[0], LIP[1], LIP[2], out, 0)
    out[0] += pot[0]
    out[1] += pot[1]
    out[2] += pot[2]
    return out
  }

  override pose = (puppet: Puppet) => {
    const { bones: b } = this
    twist(puppet, b.basket, 0.05 * Math.sin(this.clock * 1.1), 0, 0)
    puppet.size[b.jar] = 1 + 0.03 * Math.sin(this.clock * 5.3) + 0.05 * this.#joy
  }

  #touch = (data: Float32Array, start: number) => {
    const { bones: b, joints, pot, flow } = this
    attitude(this.yaw, 0, this.tilt + 0.03 * Math.sin(this.clock * 2.1), turn)
    lay(data, start, b.pot, joints, pot[0], pot[1], pot[2], turn, 1)
    rotate(turn, 0, 0, LID + this.#lid, 0, tip, 0)
    lay(data, start, b.cover, joints, pot[0] + tip[0], pot[1] + tip[1], pot[2] + tip[2], turn, 1)
    rotate(turn, 0, LIP[0], LIP[1], LIP[2], tip, 0)
    const x = pot[0] + tip[0]
    const y = pot[1] + tip[1]
    const z = pot[2] + tip[2]
    attitude(this.clock * 3, 0, 0, turn)
    lay(data, start, b.stream, joints, x, y, z, turn, Math.max(0.001, flow), Math.max(0.001, flow * (ABOVE + 0.01)), Math.max(0.001, flow))
    for (let i = 0; i < 3; i++) {
      const age = (this.clock / STEAM + i / 3) % 1
      const size = Math.sin(Math.min(1, age * 3) * Math.PI * 0.5) * (1 - age) * (1 - 0.7 * flow)
      lay(data, start, b.steam0 + i, joints, x + 0.05 * Math.sin(this.clock * 1.3 + i * 2), y + 0.04 + 0.42 * age, z + 0.12 * age, turn, Math.max(0.001, size))
    }
  }
}

const sips = ({ role }: { role: string }) => role === 'sip'

const BOOK = [0, 0.84, -0.34] as const
const SLOPE = 0.72
const LEAF = 0.95
const TURNS = 6.4

export class Shelf extends Good {
  flip = 0
  #t = 0
  #line = 0

  constructor(stage: Stage) {
    super(stage, 'books', ['tome', 'pageA', 'pageB', 'quill', 'flame'])
    this.touch = this.#touch
  }

  override update(dt: number, floater: Floater, scene: Scene) {
    super.update(dt, floater, scene)
    const before = this.#t
    this.#t = (this.#t + dt) % TURNS
    const t = this.#t
    if (before < 0.35 && t >= 0.35 && floater.away < 20) scene.say('pageTurn', { position: floater.rug, volume: 0.6 })
    this.flip = t < LEAF + 0.4 ? t : 0
    for (const one of floater.folk) one.mind.flip = ease(0, 0.3, t) * (1 - ease(LEAF, LEAF + 0.5, t))
    this.#line += dt * (t > LEAF + 0.6 ? 0.55 : 0)
  }

  override pose = (puppet: Puppet) => {
    const { bones: b, clock } = this
    puppet.size[b.flame] = 1 + 0.12 * Math.sin(clock * 11) + 0.08 * Math.sin(clock * 17.3)
    twist(puppet, b.flame, 0.1 * Math.sin(clock * 6.1), 0, 0.12 * Math.sin(clock * 4.7))
  }

  #touch = (data: Float32Array, start: number) => {
    const { bones: b, joints, clock, flip } = this
    const x = BOOK[0]
    const y = BOOK[1] + 0.035 * Math.sin(clock * 1.3)
    const z = BOOK[2]
    const yaw = 0.06 * Math.sin(clock * 0.7)
    const roll = 0.05 * Math.sin(clock * 0.9)
    attitude(yaw, SLOPE, roll, turn)
    lay(data, start, b.tome, joints, x, y, z, turn, 1)
    rotate(turn, 0, 0, 0.03, 0, tip, 0)
    const px = x + tip[0]
    const py = y + tip[1]
    const pz = z + tip[2]
    const across = (this.#line % 1) * 0.19 + 0.05
    const down = -0.12 + 0.075 * (Math.floor(this.#line) % 4)
    const scribble = flip > 0 ? 0 : 1
    rotate(turn, 0, across, 0.075 + (flip > 0 ? 0.12 : 0.008 * Math.abs(Math.sin(clock * 21))), down, tip, 0)
    const qx = x + tip[0]
    const qy = y + tip[1]
    const qz = z + tip[2]
    for (let i = 0; i < 2; i++) {
      const open = ease(0, LEAF - 0.15 * i, flip - 0.16 * i)
      attitude(yaw, SLOPE, roll + Math.PI * 0.97 * open, turn)
      lay(data, start, b.pageA + i, joints, px, py, pz, turn, open > 0 && open < 1 ? 1 : 0.001)
    }
    attitude(-0.25, 0.25 + 0.1 * scribble * Math.sin(clock * 19), -0.15 + 0.12 * scribble * Math.sin(clock * 23), turn)
    lay(data, start, b.quill, joints, qx, qy, qz, turn, 1)
  }
}

const RING = 27
const LONG = 2.6

export class Bed extends Good {
  ringing = 0
  #next = 9
  #air = 0

  constructor(stage: Stage) {
    super(stage, 'quilt', ['belly', 'toes', 'hem', 'clock'])
    this.touch = this.#touch
  }

  override update(dt: number, floater: Floater, scene: Scene) {
    super.update(dt, floater, scene)
    this.#next -= dt
    this.ringing = Math.max(0, this.ringing - dt)
    const air = Math.sin(this.clock * BREATH * Math.PI * 2)
    if (air > 0 && this.#air <= 0 && floater.away < 24) scene.say('houseSnore', { position: floater.rug, volume: 0.35, rate: 1.35 })
    this.#air = air
    if (this.#next < 0) {
      this.#next = RING
      this.ringing = LONG
      if (floater.away < 34) scene.say('crossingBell', { position: floater.rug, volume: 0.22, rate: 2.1 })
    }
    for (const { mind, guest } of floater.folk) {
      mind.deep += ((this.ringing > 0 || floater.wave > 0 ? 1 : 0) - mind.deep) * damp(2, dt)
      this.clock = guest.actor.clock
    }
  }

  ring() {
    this.ringing = LONG
    this.#next = RING
  }

  override pose = (puppet: Puppet) => {
    const { bones: b, clock } = this
    const air = Math.sin(clock * BREATH * Math.PI * 2)
    puppet.size[b.belly] = 1 + 0.055 * air
    twist(puppet, b.toes, 0.04 * Math.sin(clock * 0.9), 0, 0.09 * Math.sin(clock * 1.9) * clamp(Math.sin(clock * 0.31) * 3, 0, 1))
    twist(puppet, b.hem, 0.16 * Math.sin(clock * 3.3), 0, 0.05 * Math.sin(clock * 2.2))
  }

  #touch = (data: Float32Array, start: number) => {
    const { bones: b, joints, clock, ringing } = this
    const loud = clamp(ringing * 2, 0, 1) * clamp((LONG - ringing) * 6, 0, 1)
    const o = b.clock * 3
    attitude(0.35 + 0.2 * loud * Math.sin(clock * 9), 0, 0.22 * loud * Math.sin(clock * 47), turn)
    lay(data, start, b.clock, joints, joints[o] + 0.02 * loud * Math.sin(clock * 13), joints[o + 1] + 0.09 * loud * Math.abs(Math.sin(clock * 21)), joints[o + 2], turn, 1 + 0.06 * loud)
  }
}

export class Stall extends Good {
  #x = 0
  #z = 0
  #xRate = 0
  #zRate = 0
  #offer = 0
  #pitch = 0
  #roll = 0

  constructor(stage: Stage) {
    super(stage, 'wares', ['bar', 'lamp1', 'lamp2', 'lamp3', 'chest'])
  }

  override update(dt: number, floater: Floater, scene: Scene) {
    super.update(dt, floater, scene)
    const { rug } = floater
    const h = Math.min(dt, 0.033)
    this.#xRate += (-this.#x * 26 - this.#xRate * 1.6 + clamp(floater.pull, -3, 3) * 5 + 1.4 * Math.sin(this.clock * 1.9)) * h
    this.#zRate += (-this.#z * 26 - this.#zRate * 1.6 + clamp(floater.rate * floater.speed, -3, 3) * 6 + 1.2 * Math.sin(this.clock * 1.3)) * h
    this.#x += this.#xRate * h
    this.#z += this.#zRate * h
    this.#pitch = rug.pitch
    this.#roll = rug.roll
    const keen = floater.car < 46 ? 1 : 0
    this.#offer += (keen - this.#offer) * damp(3, dt)
    for (const { mind } of floater.folk) mind.keen = this.#offer
  }

  override pose = (puppet: Puppet) => {
    const { bones: b, clock } = this
    const x = this.#x - this.#pitch
    const z = this.#z - this.#roll
    twist(puppet, b.bar, 0.025 * Math.sin(clock * 1.1), 0, 0.012 * Math.sin(clock * 0.8))
    twist(puppet, b.lamp1, x + 0.05 * Math.sin(clock * 2.3), 0, z * 1.1)
    twist(puppet, b.lamp2, x * 1.2 + 0.05 * Math.sin(clock * 2.9 + 1), 0.7 * Math.sin(clock * 0.9), z)
    twist(puppet, b.lamp3, x + 0.05 * Math.sin(clock * 2.1 + 2), 0, z * 0.9)
    twist(puppet, b.chest, 0.3 + 0.12 * Math.sin(clock * 1.7) - 0.45 * this.#offer, 0, 0)
  }
}

const DROWSE = 0.62

export class Cat extends Good {
  #yaw = 0
  #pitch = 0
  #lid = DROWSE
  #wish = 0
  #look = 0
  #hold = 0
  #blink = 3
  #ear = 9
  #random = seeded(4242)

  constructor(stage: Stage) {
    super(stage, 'cat', ['chest', 'head', 'earR', 'earL', 'lidR', 'lidL', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5'])
  }

  override update(dt: number, floater: Floater, scene: Scene) {
    super.update(dt, floater, scene)
    const { rug } = floater
    const { car } = scene
    this.#hold -= dt
    this.#blink -= dt
    this.#ear -= dt
    if (this.#blink < -0.3) this.#blink = 2 + this.#random() * 5
    if (this.#ear < -0.35) this.#ear = 2 + this.#random() * 6
    let open = DROWSE
    if (floater.car < 42) {
      const dx = car.x - rug.x
      const dz = car.z - rug.z
      this.#wish = clamp(wrapAngle(Math.atan2(-dx, -dz) - rug.yaw), -1.2, 1.2)
      this.#look = clamp(Math.atan2(car.y - rug.y, span(dx, dz)), -0.7, 0.3)
      open = 1
    } else if (this.#hold < 0) {
      this.#hold = 2.5 + this.#random() * 5
      this.#wish = (this.#random() * 2 - 1) * 0.9
      this.#look = -0.1 + this.#random() * 0.3
    }
    if (floater.wave > 0) open = 1.1
    this.#yaw += (this.#wish - this.#yaw) * damp(5, dt)
    this.#pitch += (this.#look - this.#pitch) * damp(5, dt)
    this.#lid += (open - this.#lid) * damp(6, dt)
  }

  override pose = (puppet: Puppet) => {
    const { bones: b, clock } = this
    const air = Math.sin(clock * 1.6)
    puppet.size[b.chest] = 1 + 0.018 * air
    twist(puppet, b.chest, 0, this.#yaw * 0.2, 0)
    twist(puppet, b.head, 0, this.#yaw * 0.8, 0)
    twist(puppet, b.head, this.#pitch, 0, 0)
    const flick = this.#ear < 0 ? Math.sin(this.#ear * 40) * 0.3 : 0
    twist(puppet, b.earR, 0, 0, flick)
    twist(puppet, b.earL, 0, 0, 0.06 * air)
    const shut = this.#blink < 0 ? Math.sin((-this.#blink / 0.3) * Math.PI) : 0
    const lid = lerp(1.15, -0.35, clamp(this.#lid * (1 - shut), 0, 1.1))
    twist(puppet, b.lidR, -lid, 0, 0)
    twist(puppet, b.lidL, -lid, 0, 0)
    for (let i = 0; i < 5; i++) {
      const share = 0.1 + i * 0.07
      twist(puppet, b.tail1 + i, 0, share * Math.sin(clock * 1.9 - i * 0.8), 0)
      twist(puppet, b.tail1 + i, i > 2 ? 0.16 * Math.sin(clock * 1.3 - i) : 0, 0, 0)
    }
  }
}

export class Camp extends Good {
  constructor(stage: Stage) {
    super(stage, 'camp', ['mast', 'flag1', 'flag2', 'flag3', 'jar'])
  }

  override pose = (puppet: Puppet) => {
    const { bones: b, clock } = this
    twist(puppet, b.mast, 0.04 * Math.sin(clock * 1.7), 0, 0.03 * Math.sin(clock * 1.2))
    for (let i = 0; i < 3; i++) twist(puppet, b.flag1 + i, 0, (0.16 + 0.12 * i) * Math.sin(clock * 6.2 - i * 1.1), 0.05 * Math.sin(clock * 2.7 - i))
    puppet.size[b.jar] = 1 + 0.03 * Math.sin(clock * 5.3)
  }
}

export class Held extends Good {
  constructor(stage: Stage, name: 'glass' | 'mug') {
    super(stage, name, ['body'])
  }

  hold(stage: Stage, x: number, y: number, z: number, size: number, spin: ArrayLike<number>) {
    stage.draw(this.part, x, y, z, size, spin, this.pose)
  }
}
