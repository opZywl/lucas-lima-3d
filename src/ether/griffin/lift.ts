import { vec, type Quat, type Vec } from '../../physics/math.ts'
import type { Ride } from '../../physics/vehicle.ts'
import { attitude, clamp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { Griffin } from './griffin.ts'

export type Stage = 'charm' | 'fly' | 'set' | 'done'

const LEAP = 0.35
const FLOAT = [0.55, 2.1] as const
const SLIDE = [1.7, 4] as const
const DOCK = 1.5
const HIGH = 1.15
const SET = 0.5
const DROOP = 0.2
const KEEP = [0.85, 0.34] as const
const PEEKS = [4.4, 6.6] as const
const own = new Float32Array(4)

export class Lift implements Ride {
  readonly hang = true
  readonly tour = true
  readonly leave = vec()
  readonly griffin: Griffin
  readonly from: 'home' | 'ward'
  readonly seat = { x: 0, y: 0, z: 0 }
  stage: Stage = 'charm'
  age = 0
  dock = 0
  dropped = false
  calm = false
  changed: (stage: Stage) => void = () => {}
  #start = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }
  #floor: number
  #gone = false
  #loose = false

  constructor(griffin: Griffin, from: 'home' | 'ward', floor: number, { x, y, z }: Vec, { x: a, y: b, z: c, w }: Quat) {
    this.griffin = griffin
    this.from = from
    this.#floor = floor
    this.#start = {
      x,
      y,
      z,
      yaw: Math.atan2(2 * (a * c + w * b), 1 - 2 * (a * a + b * b)),
      pitch: Math.asin(clamp(2 * (w * a - b * c), -1, 1)),
      roll: Math.atan2(2 * (a * b + w * c), 1 - 2 * (a * a + c * c))
    }
  }

  get open() {
    return this.stage === 'fly' && this.griffin.trip.gate >= 0
  }

  letGo() {
    if (!this.open) return false
    this.#loose = true
    return true
  }

  #enter(stage: Stage) {
    this.stage = stage
    this.age = 0
    this.changed(stage)
  }

  #turn(yaw: number, pitch: number, roll: number, rotation: Quat) {
    attitude(yaw, pitch, roll, own)
    rotation.x = own[0]
    rotation.y = own[1]
    rotation.z = own[2]
    rotation.w = own[3]
  }

  #float(real: number, position: Vec, rotation: Quat) {
    const { age, griffin } = this
    const { cargo, trip } = griffin
    const { halt } = trip
    const start = this.#start
    if (trip.waiting && age > SLIDE[1]) this.dock += real
    const dock = ease(0, DOCK, this.dock)
    const up = ease(FLOAT[0], FLOAT[1], age)
    const over = this.#gone ? ease(SLIDE[0], SLIDE[1], age) : 0
    const sway = this.calm ? 0 : up * (1 - dock)
    position.x = lerp(lerp(start.x, halt.x, over), cargo.x, dock)
    position.y = lerp(start.y + HIGH * up + Math.sin(age * 2.3) * 0.1 * sway, cargo.y, dock)
    position.z = lerp(lerp(start.z, halt.z, over), cargo.z, dock)
    const yaw = start.yaw + wrapAngle(halt.yaw - start.yaw) * over
    const pitch = start.pitch * (1 - up) + Math.sin(age * 1.3 + 1) * 0.06 * sway + cargo.pitch * dock
    const roll = start.roll * (1 - up) + Math.sin(age * 1.7) * 0.07 * sway + cargo.roll * dock
    this.#turn(yaw + wrapAngle(cargo.yaw - yaw) * dock, pitch, roll, rotation)
    griffin.peek = trip.near * (1 - ease(0.5, 1, dock))
    griffin.grip = trip.near * lerp(0.55, 0.96, dock)
    if (this.dock < DOCK) return
    griffin.grab()
    trip.wait = false
    this.#enter('fly')
  }

  #hold(position: Vec, rotation: Quat) {
    const { cargo, trip } = this.griffin
    position.x = cargo.x
    position.y = trip.left < 4 ? Math.max(cargo.y, this.#floor + DROOP) : cargo.y
    position.z = cargo.z
    this.#turn(cargo.yaw, cargo.pitch, cargo.roll, rotation)
    this.griffin.peek = ease(PEEKS[0], PEEKS[0] + 0.7, this.age) * (1 - ease(PEEKS[1] - 0.7, PEEKS[1], this.age)) * 0.9
  }

  carry(real: number, position: Vec, rotation: Quat) {
    this.age += real
    const { griffin, seat } = this
    if (!this.#gone && this.age > LEAP) this.#gone = griffin.fetch(this.from)
    griffin.step(real)
    if (this.stage === 'charm') this.#float(real, position, rotation)
    else this.#hold(position, rotation)
    seat.x = position.x
    seat.y = position.y
    seat.z = position.z
    if (this.stage === 'fly' && this.#loose && griffin.trip.gate > 0) return this.#drop()
    if (this.stage === 'fly' && griffin.trip.over) this.#enter('set')
    if (this.stage === 'set') griffin.grip = 1 - ease(0.1, SET, this.age)
    if (this.stage !== 'set' || this.age < SET) return true
    this.leave.x = this.leave.y = this.leave.z = 0
    return this.#end()
  }

  #drop() {
    const { leave } = this
    const { trip, here } = this.griffin
    const flat = Math.cos(trip.slope) * trip.speed * lerp(KEEP[0], KEEP[1], ease(0.3, 1, trip.gate))
    leave.x = -Math.sin(here.yaw) * flat
    leave.y = clamp(Math.sin(trip.slope) * trip.speed, -3, 3)
    leave.z = -Math.cos(here.yaw) * flat
    this.dropped = true
    return this.#end()
  }

  #end() {
    this.griffin.release()
    this.#enter('done')
    return false
  }

  cancel() {
    if (this.stage === 'done') return
    this.griffin.release()
    this.stage = 'done'
  }
}
