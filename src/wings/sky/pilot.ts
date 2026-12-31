import { around } from '../closed.ts'
import { clamp, damp, wrapAngle } from '../math.ts'

export interface Manner {
  cruise: number
  slow: number
  fast: number
  turn: number
  climb: number
  bank: number
}

export const GENTLE: Manner = { cruise: 15.5, slow: 11, fast: 23, turn: 0.42, climb: 0.55, bank: 0.98 }

const ROOM = 12
const way = [0, 0, 0]

export class Pilot {
  readonly spot = new Float32Array(3)
  yaw = 0
  pitch = 0
  roll = 0
  speed: number
  turning = 0
  climbing = 0
  #manner: Manner

  constructor(manner: Manner) {
    this.#manner = manner
    this.speed = manner.cruise
  }

  place(x: number, y: number, z: number, yaw: number, pitch = 0) {
    this.spot[0] = x
    this.spot[1] = y
    this.spot[2] = z
    this.yaw = yaw
    this.pitch = pitch
    this.turning = this.climbing = this.roll = 0
  }

  steer(x: number, y: number, z: number, wanted: number, dt: number) {
    const { spot } = this
    const manner = this.#manner
    way[0] = x
    way[2] = z
    around(spot[0], spot[2], this.yaw, way, ROOM)
    const dx = way[0] - spot[0]
    const dy = y - spot[1]
    const dz = way[2] - spot[2]
    const flat = Math.hypot(dx, dz)
    const swing = wrapAngle(Math.atan2(-dx, -dz) - this.yaw)
    const slope = clamp(Math.atan2(dy, flat), -manner.climb, manner.climb)
    const turn = clamp(swing * 1.15, -manner.turn, manner.turn)
    this.turning += (turn - this.turning) * damp(1.7, dt)
    const lift = clamp((slope - this.pitch) * 1.2, -0.32, 0.32)
    this.climbing += (lift - this.climbing) * damp(1.9, dt)
    this.yaw = wrapAngle(this.yaw + this.turning * dt)
    this.pitch = clamp(this.pitch + this.climbing * dt, -manner.climb, manner.climb)
    const goal = clamp(wanted - Math.sin(this.pitch) * 9, manner.slow, manner.fast)
    this.speed += (goal - this.speed) * damp(0.55, dt)
    const bank = clamp(Math.atan((this.speed * this.turning) / 9.81) * 1.35, -manner.bank, manner.bank)
    this.roll += (bank - this.roll) * damp(1.5, dt)
    const level = Math.cos(this.pitch) * this.speed * dt
    spot[0] -= Math.sin(this.yaw) * level
    spot[1] += Math.sin(this.pitch) * this.speed * dt
    spot[2] -= Math.cos(this.yaw) * level
  }
}
