import { Quaternion, Vector3 } from 'three/webgpu'
import { slopeQuat, vec, type Quat, type Vec } from '../physics/math.ts'
import type { Ride, Vehicle } from '../physics/vehicle.ts'
import type { Physics } from '../physics/world.ts'
import { CHOICES, aim, type Launch } from './arc.ts'
import { turnOf } from './hull.ts'
import { Leap, smooth } from './leap.ts'
import { middleOf } from './pose.ts'
import type { Run } from './run.ts'
import { DECK } from './timetable.ts'

export type Phase = 'lift' | 'sit' | 'set' | 'hop' | 'done'

export interface Halt {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly yaw: number
}

const FLAT = 2
const LIFT = 2.6
const SHORT = 1
const HIGH = 2.3
const LOW = 0.7
const RISE = 0.85
const DROOP = 0.265
const HOLD = 1.5
const STAY = 1.5
const FAR = 120
const TRIES = 6
const HOP = 2.7
const KEEP = 0.62
const FLOOR = 0.06

const UP = vec(0, 1, 0)
const spot = new Vector3()
const base = new Quaternion()
const wave = new Quaternion()
const NOD = new Vector3(1, 0, 0)
const TIP = new Vector3(0, 0, 1)

export class Journey implements Ride {
  readonly tour = true
  phase: Phase = 'lift'
  time = 0
  gone = 0
  want = 0
  stood = 0
  changed: ((phase: Phase, at: Vec) => void) | null = null
  readonly #rest = vec()
  readonly #goal = vec()
  readonly #leap = new Leap()
  #physics: Physics
  #vehicle: Vehicle
  #run: Run
  #halt: Halt
  #total: number
  #high: number
  #choice = 0
  #launch: Launch = { from: vec(), s: 0, side: 1, pace: 0, hop: HOP, yaw: null }
  #turn: Quat = { x: 0, y: 0, z: 0, w: 1 }
  #from = new Vector3()
  #to = new Vector3()
  #fromTurn = new Quaternion()
  #toTurn = new Quaternion()

  constructor(physics: Physics, vehicle: Vehicle, run: Run, halt: Halt, at: Vec, turn: Quat, short = false) {
    this.#physics = physics
    this.#vehicle = vehicle
    this.#run = run
    this.#halt = halt
    this.#total = short ? SHORT : LIFT
    this.#high = short ? LOW : HIGH
    this.#local(at, this.#from)
    this.#fromTurn.copy(base).invert().multiply(wave.set(turn.x, turn.y, turn.z, turn.w))
    this.#to.set(0, DECK + DROOP, 0)
  }

  get hang() {
    return this.phase !== 'sit'
  }

  get leave() {
    return this.phase === 'done' && this.#leap.time > 0 ? this.#leap.leave : this.#rest
  }

  get riding() {
    return this.phase === 'sit'
  }

  #basis() {
    const pose = this.#run.poses[FLAT]
    const { x, y, z, w } = turnOf(pose, this.#turn)
    base.set(x, y, z, w)
    return pose
  }

  #local({ x, y, z }: Vec, out: Vector3) {
    const pose = this.#basis()
    out.set(x - pose.x, y - pose.y, z - pose.z).applyQuaternion(wave.copy(base).invert())
  }

  #enter(phase: Phase, at: Vec) {
    this.phase = phase
    this.time = 0
    this.changed?.(phase, at)
  }

  #waft(position: Vec, rotation: Quat) {
    const pose = this.#basis()
    const t = this.time
    const total = this.#total
    const rise = Math.min(RISE, total * 0.4)
    const over = smooth((t - rise * 0.55) / (total - rise * 1.1))
    const up = smooth(t / rise) * (1 - smooth((t - total + rise) / rise)) * this.#high
    spot.lerpVectors(this.#from, this.#to, over)
    spot.y += up
    spot.applyQuaternion(base)
    position.x = pose.x + spot.x
    position.y = pose.y + spot.y
    position.z = pose.z + spot.z
    const loose = smooth(t / 0.5) * (1 - smooth((t - total + 0.6) / 0.6))
    base.multiply(wave.slerpQuaternions(this.#fromTurn, this.#toTurn, over))
    base.multiply(wave.setFromAxisAngle(NOD, Math.sin(t * 4.3) * 0.09 * loose))
    base.multiply(wave.setFromAxisAngle(TIP, Math.sin(t * 3.1 + 0.8) * 0.11 * loose))
    rotation.x = base.x
    rotation.y = base.y
    rotation.z = base.z
    rotation.w = base.w
    return t >= total
  }

  #sit(position: Vec, rotation: Quat) {
    const pose = this.#basis()
    const { time } = this
    const { speed } = this.#run.table
    const settle = Math.exp(-5.2 * time) * Math.cos(12.5 * time) * DROOP
    const shake = Math.sin(this.#run.table.s * 0.9) * 0.012 * Math.min(1, speed / 7)
    const sag = Math.max(-0.07, settle + shake)
    spot.set(0, DECK + sag, 0).applyQuaternion(base)
    position.x = pose.x + spot.x
    position.y = pose.y + spot.y
    position.z = pose.z + spot.z
    rotation.x = base.x
    rotation.y = base.y
    rotation.z = base.z
    rotation.w = base.w
    for (const wheel of this.#vehicle.wheels) {
      wheel.drop = sag
      wheel.contact = true
    }
  }

  #seek({ x, y, z }: Vec, rotation: Quat) {
    const run = this.#run
    const launch = this.#launch
    launch.from.x = x
    launch.from.y = y + 0.1
    launch.from.z = z
    launch.s = run.table.s - middleOf(FLAT)
    launch.pace = run.table.speed
    launch.side = this.want
    launch.yaw = run.poses[FLAT].yaw
    for (let i = 0; i < TRIES; i++) {
      const choice = this.#choice
      this.#choice = (choice + 1) % CHOICES
      if (!aim(this.#physics, run.line, launch, choice, this.#leap.arc)) continue
      this.#leap.start(rotation, 0)
      this.#leap.keep = KEEP
      return true
    }
    return false
  }

  carry(real: number, position: Vec, rotation: Quat) {
    const run = this.#run
    run.tick(real)
    this.time += real
    const { table } = run
    if (this.phase === 'lift') {
      run.held = true
      if (this.#waft(position, rotation)) this.#enter('sit', position)
      return true
    }
    if (this.phase === 'sit') {
      run.held = this.time < HOLD && this.gone < 1
      this.gone += table.speed * real
      this.stood = table.waiting ? this.stood + real : 0
      this.#sit(position, rotation)
      if (this.want && this.time > 0.5 && this.#seek(position, rotation)) {
        run.held = false
        this.#enter('hop', position)
        return true
      }
      if (this.gone < FAR || this.stood < STAY) return true
      const { x, y, z, yaw } = this.#halt
      this.#total = LIFT
      this.#high = HIGH
      this.#from.set(0, DECK, 0)
      this.#fromTurn.identity()
      this.#goal.x = x
      this.#goal.y = y + DROOP + FLOOR
      this.#goal.z = z
      this.#local(this.#goal, this.#to)
      const end = slopeQuat(yaw, UP)
      this.#toTurn.copy(base).invert().multiply(wave.set(end.x, end.y, end.z, end.w))
      this.#enter('set', position)
      return true
    }
    if (this.phase === 'set') {
      run.held = true
      if (!this.#waft(position, rotation)) return true
      run.held = false
      this.#enter('done', position)
      return false
    }
    if (this.#leap.carry(real, position, rotation)) return true
    this.#enter('done', position)
    return false
  }
}
