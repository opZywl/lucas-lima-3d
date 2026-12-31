import { quat, vec, type Quat, type Vec } from '../physics/math.ts'
import type { Vehicle } from '../physics/vehicle.ts'
import type { Physics } from '../physics/world.ts'
import { CHOICES } from './arc.ts'
import { Hull, turnOf } from './hull.ts'
import type { Line } from './line.ts'
import { blankMeet, meets } from './meet.ts'
import { blankPose, outside, poseOf, type Pose } from './pose.ts'
import { LENGTH, TRAIN, Timetable } from './timetable.ts'
import { Toss, type Nose } from './toss.ts'

const REACH = 100
const SLOW = 1.2
const BEAK = -6.55
const LIFT = 0.14
const PAUSE = 0.4

export const headingOf = ({ x, y, z, w }: Quat) => Math.atan2(2 * (w * y + x * z), 1 - 2 * (x * x + y * y))

export class Run {
  readonly line: Line
  readonly table: Timetable
  readonly hull: Hull
  readonly poses: Pose[] = TRAIN.map(blankPose)
  readonly nose: Nose & { s: number; speed: number }
  s = 0
  pull = 0
  held = false
  close = false
  awake = true
  toss: Toss | null = null
  bumped: ((at: Vec, side: number) => void) | null = null
  decked: (() => boolean) | null = null
  #physics: Physics
  #vehicle: Vehicle
  #meet = blankMeet()
  #back = 0
  #stamp = -1
  #calm = 0
  #at: Vec = vec()
  #here: Vec = vec()
  #turn: Quat = quat()

  constructor(physics: Physics, vehicle: Vehicle, line: Line) {
    this.#physics = physics
    this.#vehicle = vehicle
    this.line = line
    this.table = new Timetable(line)
    this.hull = new Hull(physics)
    this.nose = { s: 0, speed: 0, spot: vec(), turn: quat(), tick: (real) => this.tick(real) }
    this.s = this.#back = this.table.s
  }

  tick(real: number) {
    const { time, focus } = this.#physics
    if (time === this.#stamp) return
    this.#stamp = time
    const { table, line, nose } = this
    const old = table.speed
    this.#back = table.s
    table.advance(real, this.held)
    this.pull = (table.speed - old) / Math.max(1e-4, real)
    line.at(table.s - LENGTH / 2, this.#at)
    this.close = Math.hypot(this.#at.x - focus.x, this.#at.z - focus.z) < REACH
    if (!this.close && !this.hull.awake && !this.#vehicle.ride) return
    for (let i = 0; i < TRAIN.length; i++) poseOf(line, table.s, table.speed, i, this.poses[i])
    const front = this.poses[0]
    nose.s = table.s
    nose.speed = table.speed
    outside(front, 0, LIFT, BEAK, nose.spot)
    const back = Math.cos(headingOf(this.#turn) - front.yaw) < 0
    turnOf({ yaw: front.yaw + (back ? Math.PI : 0), pitch: back ? -front.pitch : front.pitch, roll: 0 }, nose.turn)
  }

  step(real: number) {
    this.tick(real)
    const { body } = this.#vehicle
    body.rotation(this.#turn)
    if (!this.close && !this.hull.awake) return
    this.hull.move(this.poses)
    this.#touch(real, body.translation(this.#here), this.#turn)
  }

  blend(alpha: number) {
    const { line, table } = this
    const gone = line.ahead(this.#back, table.s)
    this.s = line.wrap(this.#back + (gone < line.long / 2 ? gone : 0) * alpha)
  }

  settle() {
    this.s = this.#back = this.table.s
    this.#stamp = -1
    this.hull.rest()
  }

  #touch(real: number, at: Vec, turn: Quat) {
    const vehicle = this.#vehicle
    this.#calm = Math.max(0, this.#calm - real)
    if (this.toss && vehicle.ride !== this.toss) {
      this.toss = null
      this.#calm = PAUSE
    }
    if (!this.awake || vehicle.ride || this.#calm > 0) return
    const yaw = headingOf(turn)
    const meet = this.#meet
    const { speed } = this.table
    if (!meets(this.poses, speed, at.x, at.y, at.z, yaw, meet)) {
      this.hull.open = false
      return
    }
    if (vehicle.wrecked) {
      this.hull.open = true
      return
    }
    if (meet.deck && this.decked?.()) return
    if (speed < SLOW) return
    const side = meet.side || (Math.sin(this.poses[meet.car].yaw - yaw) >= 0 ? 1 : -1)
    const calm = vehicle.calm
    const toss = new Toss(this.#physics, this.line, this.nose, at, turn, { side, hop: calm ? 2.4 : 3.2 + speed * 0.15, flips: calm ? 0 : -side, tries: meet.nose ? 12 : CHOICES })
    if (!meet.nose && toss.state === 'push') return
    if (!vehicle.carry(toss)) return
    this.toss = toss
    this.bumped?.(at, side)
  }

  dispose() {
    this.hull.dispose()
  }
}
