import { vec, type Quat, type Vec } from '../../physics/math.ts'
import type { Ride, Vehicle } from '../../physics/vehicle.ts'
import { attitude, clamp, ease, lerp, rotate, wrapAngle } from '../../wings/math.ts'
import type { Seat } from './cloth.ts'
import type { Course, Pose } from './course.ts'
import type { Rug } from './rug.ts'

export type Phase = 'hug' | 'fly' | 'set' | 'done'

export const HUG = 1.25
export const SET = 0.55
const FACE = 2.6
const HOP = 0.34
const KEEP = 0.9
const THROW = 4.6
const SIDE = 1.2
const BOB = 0.07
const own = [0, 0, 0, 1]
const rel = [0, 0, 0, 1]
const spot = [0, 0, 0]

const mix = (a: number[], b: number[], out: Quat) => {
  out.x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1]
  out.y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0]
  out.z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3]
  out.w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
}

export class Flight implements Ride {
  readonly hang = false
  readonly tour = true
  readonly leave = vec()
  readonly course: Course
  readonly pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0 }
  phase: Phase = 'hug'
  time = 0
  age = 0
  way = 0
  jumped = false
  calm = false
  changed: ((phase: Phase, at: Vec) => void) | null = null
  #vehicle: Vehicle
  #rug: Rug
  #from = [0, 0, 0]
  #turn = 0
  #tip = [0, 0]
  #seat: Seat = { y: 0, pitch: 0, roll: 0 }
  #jump = false

  constructor(vehicle: Vehicle, course: Course, rug: Rug, at: Vec, turn: Quat) {
    this.#vehicle = vehicle
    this.#rug = rug
    this.course = course
    course.at(0, this.pose)
    const s = Math.sin(rug.yaw)
    const c = Math.cos(rug.yaw)
    const dx = at.x - rug.x
    const dz = at.z - rug.z
    this.#from[0] = dx * c - dz * s
    this.#from[1] = at.y - rug.y
    this.#from[2] = dx * s + dz * c
    const { x, y, z, w } = turn
    const yaw = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y))
    this.#turn = wrapAngle(yaw - rug.yaw)
    this.#tip[0] = Math.asin(clamp(2 * (w * x - y * z), -1, 1))
    this.#tip[1] = Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z))
  }

  get left() {
    return this.course.time - this.time
  }

  jump() {
    if (this.phase !== 'fly' || !this.course.open(this.way)) return false
    this.#jump = true
    return true
  }

  #enter(phase: Phase, at: Vec) {
    this.phase = phase
    this.age = 0
    this.changed?.(phase, at)
  }

  #sit(position: Vec, rotation: Quat, share: number, facing: number, hop: number) {
    const rug = this.#rug
    const seat = rug.seat(0, 0, this.#seat)
    const settle = this.phase === 'fly' && this.age < 1.4 ? Math.exp(-4.6 * this.age) * Math.sin(this.age * 13) * -0.09 : 0
    const sag = clamp(settle, -0.07, 0.12)
    attitude(rug.yaw, rug.pitch, rug.roll, own)
    rotate(own, 0, this.#from[0] * (1 - share), lerp(this.#from[1], seat.y, share) + hop + sag, this.#from[2] * (1 - share), spot, 0)
    position.x = rug.x + spot[0]
    position.y = rug.y + spot[1]
    position.z = rug.z + spot[2]
    attitude(this.#turn * (1 - facing), seat.pitch * share + this.#tip[0] * (1 - share), seat.roll * share + this.#tip[1] * (1 - share), rel)
    mix(own, rel, rotation)
    for (const wheel of this.#vehicle.wheels) {
      wheel.drop = sag
      wheel.contact = hop < 0.05
    }
  }

  #lay() {
    const { pose } = this
    const rug = this.#rug
    const bob = this.calm ? 0 : Math.sin(this.time * 1.9) * BOB * ease(0.5, 3, this.time) * (1 - ease(this.course.time - 3, this.course.time - 0.8, this.time))
    rug.x = pose.x
    rug.y = pose.y + bob
    rug.z = pose.z
    rug.yaw = pose.yaw
    rug.pitch = pose.pitch
    rug.roll = pose.roll * (this.calm ? 0.4 : 1)
  }

  tick(real: number, rate = 1) {
    this.time = Math.min(this.course.time, this.time + real * rate)
    this.way = this.course.way(this.time)
    this.course.at(this.way, this.pose)
    this.#lay()
    return this.time >= this.course.time
  }

  carry(real: number, position: Vec, rotation: Quat) {
    this.age += real
    if (this.phase === 'hug') {
      const t = clamp(this.age / HUG, 0, 1)
      const share = ease(0.12, 0.72, t)
      this.#sit(position, rotation, share, ease(0.1, FACE / HUG, t), Math.sin(ease(0.12, 0.7, t) * Math.PI) * HOP)
      if (t >= 1) this.#enter('fly', position)
      return true
    }
    if (this.phase === 'fly') {
      if (this.#jump) {
        const { pose, leave } = this
        const s = Math.sin(pose.yaw)
        const c = Math.cos(pose.yaw)
        leave.x = -s * pose.speed * KEEP + c * SIDE
        leave.y = THROW
        leave.z = -c * pose.speed * KEEP - s * SIDE
        position.y += 0.35
        this.jumped = true
        this.#enter('done', position)
        return false
      }
      const ended = this.tick(real)
      this.#sit(position, rotation, 1, ease(0.1, FACE / HUG, 1 + this.age / HUG), 0)
      if (ended) this.#enter('set', position)
      return true
    }
    this.#sit(position, rotation, 1, 1, 0)
    if (this.phase === 'set' && this.age < SET) return true
    this.leave.x = this.leave.y = this.leave.z = 0
    this.#enter('done', position)
    return false
  }
}
