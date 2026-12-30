import type { Puppet } from '../../../life/skin/puppet.ts'
import { attitude, clamp, damp, lerp, rotate, wrapAngle } from '../../math.ts'
import { Gaze } from '../gaze.ts'
import { twine, undone } from '../limb.ts'

const TURNS = [0.16, 0.4, 0.66, 0.86]
const TIPS = [0.1, 0.26, 0.46, 0.68]
const RATES = [2.2, 3, 4.2, 6]
const MOST = 1.9
const RISE = 0.95
const FALL = -1.25
const NAP_TURNS = [0.45, 1.05, 1.7, 2.3]
const NAP_TIPS = [-0.62, -0.78, -0.37, 0.1]
const NAP = [2.75, -0.06, 0.12]

const body = new Float32Array(4)
const head = new Float32Array(4)
const own = new Float32Array(4)
const rel = new Float32Array(4)
const before = new Float32Array(4)
const now = new Float32Array(4)
const way = new Float32Array(3)

export class Neck extends Gaze {
  readonly bend = new Float32Array(TURNS.length)
  #joints: readonly number[]
  #chest: number
  #head: number
  #sway = new Float32Array(TURNS.length)
  #lift = new Float32Array(TURNS.length)

  constructor(chest: number, joints: readonly number[], skull: number) {
    super(chest, joints, skull, TURNS, MOST)
    this.#chest = chest
    this.#joints = joints
    this.#head = skull
  }

  override settle(yaw: number, pitch = 0) {
    super.settle(yaw, pitch)
    this.#sway.fill(0)
    this.#lift.fill(0)
  }

  follow(yaw: number, pitch: number, dt: number) {
    const aside = clamp(wrapAngle(this.yaw - yaw), -MOST, MOST)
    const rise = clamp(this.pitch - pitch, FALL, RISE)
    for (let i = 0; i < TURNS.length; i++) {
      const soft = damp(RATES[i], dt)
      this.#sway[i] += (aside * TURNS[i] - this.#sway[i]) * soft
      this.#lift[i] += (rise * TIPS[i] - this.#lift[i]) * soft
    }
  }

  bear(puppet: Puppet, yaw: number, pitch: number, roll: number, tilt: number, time: number, drift: number, nap = 0, wake = 0) {
    attitude(yaw, pitch, roll, body)
    undone(body, 0, own)
    attitude(this.yaw, clamp(this.pitch, FALL, RISE), tilt, head)
    twine(own, 0, head, 0, rel, 0)
    rotate(rel, 0, 0, 0, -1, way, 0)
    const aside = Math.atan2(-way[0], -way[2])
    const lift = Math.asin(clamp(way[1], -1, 1))
    const held = clamp(aside, -MOST, MOST)
    const kept = clamp(lift, FALL, RISE)
    if (held !== aside || kept !== lift || nap > 0) attitude(lerp(held, NAP[0] + clamp(wrapAngle(aside - NAP[0]), -0.7, 0.7) * wake, nap), lerp(kept, NAP[1] + 0.16 * wake, nap), lerp(tilt, NAP[2], nap), rel)
    const { q } = puppet
    undone(q, this.#chest * 4, own)
    twine(own, 0, rel, 0, head, 0)
    before[0] = before[1] = before[2] = 0
    before[3] = 1
    let sum = 0
    for (let i = 0; i < this.#joints.length; i++) {
      sum += this.bend[i]
      attitude(lerp(this.#sway[i] + Math.sin(time * 0.43 - i * 0.8) * drift * (0.4 + i * 0.3), NAP_TURNS[i], nap), lerp(sum + this.#lift[i] + Math.sin(time * 0.31 - i * 0.7) * drift * 0.5, NAP_TIPS[i] + 0.05 * wake, nap), 0, now)
      undone(before, 0, own)
      twine(own, 0, now, 0, q, this.#joints[i] * 4)
      before.set(now)
    }
    undone(before, 0, own)
    twine(own, 0, head, 0, q, this.#head * 4)
  }
}
