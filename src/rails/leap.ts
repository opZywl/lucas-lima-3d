import { Quaternion, Vector3 } from 'three/webgpu'
import { slopeQuat, vec, type Quat, type Vec } from '../physics/math.ts'
import { blankArc, flown } from './arc.ts'

const HEART = 0.85
const KEEP = 0.32
const DRY = 0.2
const WET = 0.05
const AXIS = new Vector3(0, 0, 1)
const heart = new Vector3()
const roll = new Quaternion()

export const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t))
  return k * k * (3 - 2 * k)
}

export class Leap {
  readonly arc = blankArc()
  readonly leave = vec()
  time = 0
  flips = 0
  keep = KEEP
  #from = new Quaternion()
  #to = new Quaternion()
  #turn = new Quaternion()

  start({ x, y, z, w }: Quat, flips = 0) {
    this.time = 0
    this.flips = flips
    this.#from.set(x, y, z, w)
    const end = slopeQuat(this.arc.yaw, this.arc.up)
    this.#to.set(end.x, end.y, end.z, end.w)
  }

  get share() {
    return Math.min(1, this.time / this.arc.time)
  }

  carry(real: number, position: Vec, rotation: Quat) {
    this.time += real
    const { arc, share } = this
    flown(arc, share * arc.time, position)
    const eased = smooth(share)
    const turn = this.#turn.slerpQuaternions(this.#from, this.#to, eased)
    if (this.flips) turn.multiply(roll.setFromAxisAngle(AXIS, eased * this.flips * Math.PI * 2))
    heart.set(0, HEART, 0).applyQuaternion(turn)
    position.x -= heart.x
    position.y += HEART - heart.y
    position.z -= heart.z
    rotation.x = turn.x
    rotation.y = turn.y
    rotation.z = turn.z
    rotation.w = turn.w
    if (share < 1) return true
    const { goal, up, speed, wet } = arc
    const lift = wet ? WET : DRY
    position.x = goal.x + up.x * lift
    position.y = goal.y + up.y * lift
    position.z = goal.z + up.z * lift
    this.leave.x = speed.x * this.keep
    this.leave.y = wet ? -4 : -1.5
    this.leave.z = speed.z * this.keep
    return false
  }
}
