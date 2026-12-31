import type { Puppet } from '../../life/skin/puppet.ts'
import { twist } from '../../wings/draw/turn.ts'
import { TAU, attitude, clamp, damp, ease, lerp, rotate, wrapAngle } from '../../wings/math.ts'
import { lay } from '../draw/lay.ts'
import { Part, type Stage } from '../draw/stage.ts'
import { GOODS } from '../draw/tones.ts'
import type { Eye } from '../owls/roost.ts'
import { span } from '../ways.ts'

export type Mood = 'none' | 'fall' | 'wait' | 'open' | 'read' | 'leave' | 'taken'

export const FALL = 1.5
export const OPENING = 1.05
const LEAVING = 1.25
const TAKEN = 0.55
const MID = 1
const SMALL = 0.21
const SLIDE = 0.66
const SPECKS = 5
const KEEN = 11
const UNDER = 2.5
const ABOVE = 2.35
const TURN = 0.5
const spin = new Float32Array(4)
const level = new Float32Array(4)
const lean = new Float32Array(4)
const shift = new Float32Array(3)

export class Letter {
  readonly part: Part
  mood: Mood = 'none'
  x = 0
  y = 0
  z = 0
  age = 0
  away = 99
  near = 0
  #bones: Record<'body' | 'flap' | 'page' | 'ring' | 'speck0', number>
  #joints: ArrayLike<number>
  #from = new Float32Array(3)
  #clock = 0
  #yaw = 0
  #whirl = 0
  #rise = 0
  #lift = 0
  #pitch = 0
  #roll = 0
  #size = 1
  #flap = 0
  #page = 0
  #halo = 0
  #hop = 2
  #side = 1

  constructor(stage: Stage) {
    this.part = new Part('letter', GOODS.letter)
    this.#bones = stage.bones('letter', ['body', 'flap', 'page', 'ring', 'speck0'])
    this.#joints = stage.casts.get('letter')!.puppet.rig.joints
  }

  get out() {
    return this.mood !== 'none'
  }

  get heart() {
    return this.y + MID + this.#rise
  }

  drop(spot: ArrayLike<number>, x: number, y: number, z: number, yaw: number) {
    this.x = spot[0]
    this.y = spot[1]
    this.z = spot[2]
    this.#from[0] = x
    this.#from[1] = y
    this.#from[2] = z
    this.#yaw = yaw
    this.#side = Math.random() > 0.5 ? 1 : -1
    this.#rise = y - this.y - MID
    this.#lift = this.#whirl = this.#flap = this.#page = this.#halo = 0
    this.#size = SMALL
    this.#hop = 2
    this.#turn('fall')
  }

  open() {
    this.#turn('open')
  }

  read() {
    this.#turn('read')
  }

  leave() {
    this.#turn('leave')
  }

  taken(x: number, y: number, z: number) {
    this.#from[0] = x
    this.#from[1] = y
    this.#from[2] = z
    this.#lift = this.#rise
    this.#turn('taken')
  }

  hide() {
    this.#turn('none')
  }

  jolt(push: number) {
    if (this.mood !== 'wait') return
    this.#lift += push
    this.#whirl += push * 2.2 * this.#side
    this.#side = -this.#side
  }

  #turn(mood: Mood) {
    this.mood = mood
    this.age = 0
  }

  #face(eye: Eye, rate: number, dt: number) {
    this.#yaw = wrapAngle(this.#yaw + wrapAngle(Math.atan2(this.x - eye.x, this.z - eye.z) - this.#yaw) * damp(rate, dt))
  }

  update(dt: number, car: Eye, eye: Eye, pace: number, calm: boolean) {
    if (this.mood === 'none') return
    this.age += dt
    this.#clock += dt
    this.away = span(car.x - this.x, car.z - this.z)
    const { mood, age } = this
    const t = this.#clock
    this.near += ((this.away < KEEN ? 1 : 0) - this.near) * damp(4, dt)
    this.#whirl *= Math.exp(-1.7 * dt)
    if (mood === 'fall') {
      const k = clamp(age / FALL, 0, 1)
      this.#rise = lerp(this.#from[1] - this.y - MID, 0, k * k * 0.35 + k * 0.65) + (calm ? 0 : 0.24 * Math.sin(k * 9.4) * Math.sin(k * Math.PI))
      this.#roll = calm ? 0 : this.#side * 0.85 * Math.cos(k * 9.4) * (1 - ease(0.6, 1, k))
      this.#pitch = calm ? 0 : -0.55 * Math.sin(k * 9.4) * (1 - ease(0.6, 1, k))
      this.#size = SMALL + (1 - SMALL) * spring(clamp((k - 0.12) / 0.7, 0, 1))
      this.#yaw = wrapAngle(this.#yaw + this.#side * 1.4 * dt)
      this.#lift = -1.6
      if (k >= 1) this.#turn('wait')
      return
    }
    const under = Math.abs(car.y - this.y) < 3.2 ? 1 - ease(UNDER * 0.75, UNDER * 1.3, this.away) : 0
    if (mood === 'wait') {
      this.#halo += (1 - this.#halo) * damp(3.4, dt)
      this.#hop -= dt * this.near
      if (this.#hop <= 0 && !calm) {
        this.#hop = 2.6
        this.#lift += 2.5
      }
      const goal = under * ABOVE + (calm ? 0 : 0.06 * Math.sin(t * 1.7))
      this.#lift += ((goal - this.#rise) * 46 - this.#lift * 6.4) * dt
      this.#rise += this.#lift * dt
      this.#yaw = wrapAngle(this.#yaw + (TURN * (1 - this.near) + this.#whirl) * dt)
      if (this.near > 0.4 && Math.abs(this.#whirl) < 1.5) this.#face(eye, 3.2 * this.near, dt)
      this.#roll = calm ? 0 : 0.07 * Math.sin(t * 1.3) + clamp(this.#lift * 0.05, -0.3, 0.3) * this.#side
      this.#pitch = calm ? 0 : 0.05 * Math.sin(t * 1.1 + 1) - clamp(pace * 0.004, 0, 0.1)
      this.#size += (1 - this.#size) * damp(9, dt)
      this.#flap += (0.05 + 0.05 * Math.sin(t * 3) * this.near - this.#flap) * damp(8, dt)
      this.#page += (0 - this.#page) * damp(10, dt)
      return
    }
    if (mood === 'open' || mood === 'read') {
      const k = mood === 'read' ? 1 : clamp(age / OPENING, 0, 1)
      this.#face(eye, 12, dt)
      this.#rise += (under * ABOVE + (calm ? 0 : 0.22 * Math.sin(Math.min(1, k * 1.6) * Math.PI)) - this.#rise) * damp(9, dt)
      this.#roll += (0 - this.#roll) * damp(8, dt)
      this.#pitch += (0.1 - this.#pitch) * damp(8, dt)
      this.#flap = calm ? ease(0, 0.4, k) : spring(clamp(k / 0.5, 0, 1))
      this.#page = calm ? ease(0.3, 0.8, k) : spring(clamp((k - 0.26) / 0.5, 0, 1))
      return
    }
    if (mood === 'leave') {
      const k = clamp(age / LEAVING, 0, 1)
      this.#page = 1 - ease(0, 0.26, k)
      this.#flap = 1 - ease(0.16, 0.36, k)
      this.#halo *= Math.exp(-5 * dt)
      const go = ease(0.3, 1, k)
      this.#rise = this.#rise + (calm ? 0 : go * go * 26 * dt - 0.6 * dt * (k < 0.3 ? 1 : 0))
      this.#yaw = wrapAngle(this.#yaw + (calm ? 0 : go * 22) * dt)
      this.#size = 1 - ease(0.62, 1, k)
      if (k >= 1) this.hide()
      return
    }
    const k = clamp(age / TAKEN, 0, 1)
    this.#halo *= Math.exp(-7 * dt)
    this.#size = lerp(1, SMALL, ease(0, 1, k))
    this.#flap *= Math.exp(-9 * dt)
    this.#rise = lerp(this.#lift, this.#from[1] - this.y - MID, ease(0, 1, k))
    if (k >= 1) this.hide()
  }

  paint(stage: Stage) {
    if (this.mood === 'none') return
    const falling = this.mood === 'fall' ? 1 - ease(0, 1, this.age / FALL) : this.mood === 'taken' ? ease(0, 1, this.age / TAKEN) : 0
    const x = lerp(this.x, this.#from[0], falling)
    const z = lerp(this.z, this.#from[2], falling)
    attitude(this.#yaw, 0, 0, spin)
    stage.draw(this.part, x, this.y, z, 1, spin, this.pose, this.touch)
  }

  pose = (puppet: Puppet) => {
    const { q, size, root } = puppet
    const { body, flap } = this.#bones
    root[0] = root[2] = root[3] = 0
    root[1] = this.#rise
    attitude(0, this.#pitch, this.#roll, lean)
    q.set(lean, body * 4)
    size[body] = Math.max(0.001, this.#size)
    twist(puppet, flap, 2.95 * this.#flap, 0, 0)
  }

  touch = (data: Float32Array, start: number) => {
    const { page, ring, speck0 } = this.#bones
    const size = Math.max(0.001, this.#size)
    rotate(lean, 0, 0, this.#page * SLIDE * size, -0.012 * size, shift, 0)
    lay(data, start, page, this.#joints, shift[0], MID + this.#rise + shift[1], shift[2], lean, size)
    const halo = this.#halo
    attitude(this.#clock * 0.5 - this.#yaw, 0, 0, level)
    const pulse = halo * (1 + 0.07 * Math.sin(this.#clock * 3.1)) * (0.85 + 0.25 * this.near)
    lay(data, start, ring, this.#joints, 0, 0.02, 0, level, Math.max(0.001, pulse))
    for (let i = 0; i < SPECKS; i++) {
      const t = (this.#clock * 0.33 + i / SPECKS) % 1
      const a = i * 2.4 + this.#clock * 0.6 - this.#yaw
      const wide = 0.95 - 0.35 * t
      const grown = Math.max(0.001, halo * Math.sin(t * Math.PI) * (0.8 + 0.5 * this.near))
      attitude(a, this.#clock * 2 + i, 0, level)
      lay(data, start, speck0 + i, this.#joints, Math.cos(a) * wide, 0.1 + t * 2.1, Math.sin(a) * wide, level, grown)
    }
  }
}

const spring = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * Math.cos(t * TAU * 1.12))
