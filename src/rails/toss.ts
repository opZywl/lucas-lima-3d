import { Quaternion, Vector3 } from 'three/webgpu'
import { vec, type Quat, type Vec } from '../physics/math.ts'
import type { Ride } from '../physics/vehicle.ts'
import type { Physics } from '../physics/world.ts'
import { CHOICES, aim, type Launch } from './arc.ts'
import { Leap, smooth } from './leap.ts'
import type { Line } from './line.ts'

export type TossState = 'push' | 'fly' | 'done'

export interface Nose {
  readonly s: number
  readonly speed: number
  readonly spot: Vec
  readonly turn: Quat
  tick(real: number): void
}

export interface TossOptions {
  side: number
  hop: number
  flips: number
  tries?: number
}

const CATCH = 0.18
const TRIES = 7

export class Toss implements Ride {
  readonly hang = true
  state: TossState = 'push'
  time = 0
  pushed = 0
  #physics: Physics
  #line: Line
  #nose: Nose
  #leap = new Leap()
  #flips: number
  #launch: Launch
  #choice = 0
  #start = new Vector3()
  #from = new Quaternion()
  #to = new Quaternion()
  #turn = new Quaternion()

  constructor(physics: Physics, line: Line, nose: Nose, at: Vec, turn: Quat, { side, hop, flips, tries = CHOICES }: TossOptions) {
    this.#physics = physics
    this.#line = line
    this.#nose = nose
    this.#flips = flips
    this.#launch = { from: vec(), s: 0, side, pace: 0, hop, yaw: null }
    this.#start.set(at.x, at.y, at.z)
    this.#from.set(turn.x, turn.y, turn.z, turn.w)
    this.#search(at, turn, tries)
  }

  get leave() {
    return this.#leap.leave
  }

  #search({ x, y, z }: Vec, turn: Quat, tries: number) {
    const launch = this.#launch
    launch.from.x = x
    launch.from.y = y
    launch.from.z = z
    launch.s = this.#nose.s
    launch.pace = this.#nose.speed
    for (let i = 0; i < tries; i++) {
      const choice = this.#choice
      this.#choice = (choice + 1) % CHOICES
      if (!aim(this.#physics, this.#line, launch, choice, this.#leap.arc)) continue
      this.state = 'fly'
      this.#leap.start(turn, this.#flips)
      return
    }
  }

  carry(real: number, position: Vec, rotation: Quat) {
    this.#nose.tick(real)
    this.time += real
    if (this.state === 'push') {
      const { spot, turn } = this.#nose
      const k = smooth(this.time / CATCH)
      position.x = this.#start.x + (spot.x - this.#start.x) * k
      position.y = this.#start.y + (spot.y - this.#start.y) * k
      position.z = this.#start.z + (spot.z - this.#start.z) * k
      this.#to.set(turn.x, turn.y, turn.z, turn.w)
      this.#turn.slerpQuaternions(this.#from, this.#to, k)
      rotation.x = this.#turn.x
      rotation.y = this.#turn.y
      rotation.z = this.#turn.z
      rotation.w = this.#turn.w
      this.pushed += real
      if (k >= 1) this.#search(position, rotation, TRIES)
      return true
    }
    if (this.#leap.carry(real, position, rotation)) return true
    this.state = 'done'
    return false
  }
}
