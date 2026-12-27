import type { Puppet } from '../../life/skin/puppet.ts'
import { attitude, clamp, rotate, wrapAngle } from '../math.ts'
import { twine, undone } from './limb.ts'

const head = new Float32Array(4)
const body = new Float32Array(4)
const own = new Float32Array(4)
const rel = new Float32Array(4)
const sum = new Float32Array(4)
const part = new Float32Array(4)
const way = new Float32Array(3)

export class Gaze {
  yaw = 0
  pitch = 0
  #turn = 0
  #tip = 0
  #neck: readonly number[]
  #share: readonly number[]
  #chest: number
  #head: number
  #limit: number

  constructor(chest: number, neck: readonly number[], head: number, share: readonly number[], limit = 1.95) {
    this.#chest = chest
    this.#neck = neck
    this.#head = head
    this.#share = share
    this.#limit = limit
  }

  settle(yaw: number, pitch = 0) {
    this.yaw = yaw
    this.pitch = pitch
    this.#turn = this.#tip = 0
  }

  aim(yaw: number, pitch: number, quick: number, calm: number, dt: number) {
    const steps = dt > 0.02 ? 2 : 1
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      this.#turn += (wrapAngle(yaw - this.yaw) * quick * quick - this.#turn * 2 * calm * quick) * h
      this.#tip += ((pitch - this.pitch) * quick * quick - this.#tip * 2 * calm * quick) * h
      this.#turn = clamp(this.#turn, -5.5, 5.5)
      this.yaw = wrapAngle(this.yaw + this.#turn * h)
      this.pitch += this.#tip * h
    }
  }

  pose(puppet: Puppet, yaw: number, pitch: number, roll: number, tilt: number, droop: number, level = 1) {
    attitude(yaw, pitch, roll, body)
    undone(body, 0, own)
    attitude(this.yaw, clamp(this.pitch, -1.25, 1.1), roll * (1 - level) + tilt, head)
    twine(own, 0, head, 0, rel, 0)
    rotate(rel, 0, 0, 0, -1, way, 0)
    const aside = Math.atan2(-way[0], -way[2])
    const lift = Math.asin(clamp(way[1], -1, 1))
    const held = clamp(aside, -this.#limit, this.#limit)
    const kept = clamp(lift, -1.15, 0.95)
    if (held !== aside || kept !== lift) attitude(held, kept, tilt, rel)
    const { q } = puppet
    undone(q, this.#chest * 4, own)
    twine(own, 0, rel, 0, sum, 0)
    rel.set(sum)
    const w = clamp(rel[3], -1, 1)
    let angle = 2 * Math.acos(Math.abs(w))
    const s = Math.sqrt(Math.max(1e-9, 1 - w * w)) * (w < 0 ? -1 : 1)
    const ax = rel[0] / s
    const ay = rel[1] / s
    const az = rel[2] / s
    if (angle < 1e-4) angle = 0
    own[0] = own[1] = own[2] = 0
    own[3] = 1
    for (let i = 0; i < this.#neck.length; i++) {
      const at = this.#neck[i] * 4
      const half = angle * this.#share[i] * 0.5
      const k = Math.sin(half)
      part[0] = ax * k
      part[1] = ay * k
      part[2] = az * k
      part[3] = Math.cos(half)
      const bend = droop * (i === 0 ? -0.62 : i === 1 ? -0.1 : 0.5) * 0.5
      const c = Math.cos(bend)
      const d = Math.sin(bend)
      const bx = part[0] * c + part[3] * d
      const by = part[1] * c + part[2] * d
      const bz = part[2] * c - part[1] * d
      const bw = part[3] * c - part[0] * d
      q[at] = bx
      q[at + 1] = by
      q[at + 2] = bz
      q[at + 3] = bw
      twine(own, 0, q, at, sum, 0)
      own.set(sum)
    }
    undone(own, 0, sum)
    twine(sum, 0, rel, 0, q, this.#head * 4)
  }
}
