import { around, closed, fence, veer } from '../closed.ts'
import { TAU, clamp, damp, wrapAngle } from '../math.ts'
import type { Field } from './field.ts'

export interface Agility {
  span: number
  belly: number
  cruise: number
  slow: number
  fast: number
  turn: number
  climb: number
  bank: number
  push: number
}

export interface Rover {
  x: number
  y: number
  z: number
  r: number
}

const GRAVITY = 9.81
const AHEAD = 9
const STEP = 0.26
const LEANS = [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, 1.9, -1.9]
const LIFTS = [0, 0.3, 0.65, -0.3]
const SOFT = 1.7
const THINK = 0.14

const goal = [0, 0, 0]

export class Flyer {
  readonly spot = new Float32Array(3)
  readonly velocity = new Float32Array(3)
  readonly agility: Agility
  yaw = 0
  pitch = 0
  roll = 0
  speed: number
  turning = 0
  climbing = 0
  pressed = 0
  trusted = false
  blocked = false
  haste = 1
  rovers: readonly Rover[] = []
  #field: Field
  #drift = 0
  #joined = false
  #wait = 0
  #leanYaw = 0
  #leanPitch = 0
  #figure: 'loop' | 'roll' | null = null
  #left = 0
  #way = 1
  #turned = 0
  #ax = 0
  #ay = 0
  #az = 0

  constructor(field: Field, agility: Agility, late = 0) {
    this.#field = field
    this.agility = agility
    this.speed = agility.cruise
    this.#wait = late
  }

  get busy() {
    return this.#figure !== null
  }

  place(x: number, y: number, z: number, yaw: number, pitch = 0) {
    this.spot[0] = x
    this.spot[1] = y
    this.spot[2] = z
    this.yaw = yaw
    this.pitch = pitch
    this.roll = this.turning = this.climbing = this.pressed = 0
    this.#leanYaw = this.#leanPitch = 0
    this.#figure = null
    this.#joined = false
    this.#drift = 0
    this.#ax = this.#ay = this.#az = 0
    this.#aim(0)
  }

  #aim(dt: number) {
    const { velocity } = this
    const flat = Math.cos(this.pitch) * this.speed
    const keep = this.#drift * Math.exp(-4.5 * dt)
    this.#drift = Math.max(0, this.#drift - dt * 0.9)
    velocity[0] = velocity[0] * keep - Math.sin(this.yaw) * flat * (1 - keep)
    velocity[1] = velocity[1] * keep + Math.sin(this.pitch) * this.speed * (1 - keep)
    velocity[2] = velocity[2] * keep - Math.cos(this.yaw) * flat * (1 - keep)
  }

  #go(dt: number) {
    const { spot, velocity } = this
    for (let i = 0; i < 3; i++) spot[i] += velocity[i] * dt
    fence(spot, velocity, dt)
  }

  #bumped(x: number, y: number, z: number, t: number, wide: number) {
    const { span, belly } = this.agility
    if (closed(x, z) || this.#field.hits(x, y, z, span * wide, belly * wide)) return true
    for (const rover of this.rovers) {
      const reach = rover.r + span * wide
      const dx = x - rover.x
      const dy = y - rover.y
      const dz = z - rover.z
      if (dx * dx + dy * dy + dz * dz < reach * reach * (t < 1.4 ? 1 : 0.6)) return true
    }
    return false
  }

  #cost(yaw: number, pitch: number, wide: number) {
    const { spot, speed, agility } = this
    let x = spot[0]
    let y = spot[1]
    let z = spot[2]
    let a = this.yaw
    let b = this.pitch
    let turning = this.turning
    for (let i = 1; i <= AHEAD; i++) {
      const want = clamp(wrapAngle(yaw - a) * 2.2, -agility.turn, agility.turn)
      turning += (want - turning) * 0.62
      a += turning * STEP
      b += clamp(pitch - b, -0.34, 0.34) * 0.8
      const flat = Math.cos(b) * speed * STEP
      x -= Math.sin(a) * flat
      y += Math.sin(b) * speed * STEP
      z -= Math.cos(a) * flat
      if (this.#bumped(x, y, z, i * STEP, wide)) return 1 - (i - 1) / AHEAD
    }
    return 0
  }

  #plan(yaw: number, pitch: number) {
    const { climb } = this.agility
    this.blocked = false
    if (this.#cost(yaw, pitch, SOFT) === 0) {
      this.#leanYaw = this.#leanPitch = 0
      return
    }
    let least = Infinity
    let bestYaw = 0
    let bestPitch = 0
    for (const lift of LIFTS) {
      for (const lean of LEANS) {
        const own = clamp(pitch + lift, -climb, climb)
        const hard = this.#cost(yaw + lean, own, 1)
        const soft = hard > 0 ? 1 : this.#cost(yaw + lean, own, SOFT)
        const cost = hard * 9 + soft * 1.6 + Math.abs(lean) * 0.5 + Math.abs(lift) * 0.55 + Math.abs(wrapAngle(yaw + lean - this.yaw)) * 0.12 + Math.abs(lean - this.#leanYaw) * 0.12
        if (cost < least) {
          least = cost
          bestYaw = lean
          bestPitch = own - pitch
          this.blocked = hard > 0
        }
      }
    }
    this.#leanYaw = bestYaw
    this.#leanPitch = bestPitch
  }

  steer(x: number, y: number, z: number, wanted: number, dt: number) {
    if (this.#figure) return this.#perform(dt)
    if (this.#joined) this.release()
    const { spot, agility } = this
    goal[0] = x
    goal[2] = z
    around(spot[0], spot[2], this.yaw, goal, agility.span)
    const dx = goal[0] - spot[0]
    const dy = y - spot[1]
    const dz = goal[2] - spot[2]
    const flat = Math.hypot(dx, dz)
    const yaw = veer(spot[0], spot[2], this.yaw, Math.atan2(-dx, -dz), this.speed / agility.turn)
    const pitch = clamp(Math.atan2(dy, flat), -agility.climb, agility.climb)
    this.#wait -= dt
    if (this.trusted) this.#leanYaw = this.#leanPitch = 0
    else if (this.#wait < 0) {
      this.#wait = THINK
      this.#plan(yaw, pitch)
    }
    const swing = wrapAngle(yaw + this.#leanYaw - this.yaw)
    const turn = clamp(swing * 2.4, -agility.turn, agility.turn)
    this.turning += (turn - this.turning) * damp(4.4, dt)
    const slope = clamp(pitch + this.#leanPitch, -agility.climb, agility.climb)
    const lift = clamp((slope - this.pitch) * 2.4, -1.3, 1.3)
    this.climbing += (lift - this.climbing) * damp(4.6, dt)
    this.yaw = wrapAngle(this.yaw + this.turning * dt)
    this.pitch = clamp(this.pitch + this.climbing * dt, -agility.climb, agility.climb)
    const fit = clamp(wanted - Math.sin(this.pitch) * 8 - Math.abs(this.turning) * 1.2 - (this.blocked ? 5 : 0), agility.slow, agility.fast * this.haste)
    const change = clamp((fit - this.speed) * 1.5, -agility.push * 1.2, agility.push)
    this.pressed = change
    this.speed += change * dt
    const bank = clamp(Math.atan((this.speed * this.turning) / GRAVITY) * 1.12, -agility.bank, agility.bank)
    this.roll += (bank - this.roll) * damp(5, dt)
    this.#aim(dt)
    this.#go(dt)
  }

  clearing(reach: number, up: number) {
    const { spot } = this
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    for (let d = 0; d <= reach; d += 5) for (let h = -2; h <= up; h += 5) if (this.#bumped(spot[0] - s * d, spot[1] + h, spot[2] - c * d, 0, 1.15)) return false
    return true
  }

  perform(figure: 'loop' | 'roll', way = 1) {
    if (this.#figure) return
    this.#figure = figure
    this.#way = way
    this.#turned = 0
    this.#left = figure === 'roll' ? this.roll : this.pitch
  }

  #perform(dt: number) {
    const { spot } = this
    if (this.#figure === 'loop') {
      const rate = (this.speed / 8.5) * (0.84 + 0.36 * Math.sin(Math.min(this.#turned, TAU) / 2))
      this.#turned += rate * dt
      this.pitch += rate * dt
      this.climbing = rate
      this.turning *= Math.exp(-4 * dt)
      this.roll *= Math.exp(-5 * dt)
      this.speed += (15 - Math.sin(this.pitch) * 5 - this.speed) * damp(1.6, dt)
      if (this.#turned >= TAU - this.#left) {
        this.pitch = wrapAngle(this.pitch)
        this.climbing = rate * 0.4
        this.#figure = null
      }
    } else {
      const k = clamp(this.#turned / TAU, 0, 1)
      const rate = 3 + 6.4 * Math.sin(Math.PI * k)
      this.#turned += rate * dt
      this.roll += rate * this.#way * dt
      this.turning *= Math.exp(-3 * dt)
      this.climbing = (Math.cos(k * TAU) * 0.35 - this.pitch) * 1.2
      this.pitch += this.climbing * dt
      if (this.#turned >= TAU) {
        this.roll = wrapAngle(this.roll)
        this.#figure = null
      }
    }
    this.#aim(dt)
    this.#go(dt)
  }

  join(x: number, y: number, z: number, vx: number, vy: number, vz: number, face: number, dt: number, keen = 1) {
    this.#figure = null
    this.#joined = true
    const { spot, velocity, agility } = this
    let ax = (x - spot[0]) * 3.4 * keen + (vx - velocity[0]) * 3.2
    let ay = (y - spot[1]) * 3.4 * keen + (vy - velocity[1]) * 3.2
    let az = (z - spot[2]) * 3.4 * keen + (vz - velocity[2]) * 3.2
    const size = Math.hypot(ax, ay, az)
    const most = agility.push * 2.4
    if (size > most) {
      ax *= most / size
      ay *= most / size
      az *= most / size
    }
    velocity[0] += ax * dt
    velocity[1] += ay * dt
    velocity[2] += az * dt
    const rush = Math.hypot(velocity[0], velocity[1], velocity[2])
    const limit = agility.fast * 1.35 * this.haste
    if (rush > limit) for (let i = 0; i < 3; i++) velocity[i] *= limit / rush
    this.#go(dt)
    const flat = Math.hypot(velocity[0], velocity[2])
    const own = flat > 0.5 ? Math.atan2(-velocity[0], -velocity[2]) : this.yaw
    const free = clamp((flat - 2) / 6, 0, 1)
    const wish = this.yaw + wrapAngle(own - this.yaw) * free + wrapAngle(face - this.yaw) * (1 - free)
    const turn = clamp(wrapAngle(wish - this.yaw) * 5, -agility.turn * 1.6, agility.turn * 1.6)
    this.turning += (turn - this.turning) * damp(6, dt)
    this.yaw = wrapAngle(this.yaw + this.turning * dt)
    const slope = clamp(Math.atan2(velocity[1], Math.max(flat, 4)) * 0.85 + (1 - free) * 0.5, -agility.climb, agility.climb)
    this.climbing += (clamp((slope - this.pitch) * 4, -2, 2) - this.climbing) * damp(8, dt)
    this.pitch = wrapAngle(this.pitch + this.climbing * dt)
    const side = ax * Math.cos(this.yaw) - az * Math.sin(this.yaw)
    const bank = clamp(-Math.atan(side / GRAVITY) * 0.8, -agility.bank, agility.bank) * (0.35 + 0.65 * free)
    this.roll += wrapAngle(bank - this.roll) * damp(4.5, dt)
    this.speed = rush
    this.pressed = ax * -Math.sin(this.yaw) + az * -Math.cos(this.yaw)
  }

  swoop(x: number, y: number, z: number, vx: number, vy: number, vz: number, left: number, dt: number, most = 46) {
    this.#figure = null
    this.#joined = true
    const { spot, velocity, agility } = this
    const t = Math.max(left, 0.32)
    let ax = (6 * (x - spot[0])) / (t * t) - (4 * velocity[0] + 2 * vx) / t
    let ay = (6 * (y - spot[1])) / (t * t) - (4 * velocity[1] + 2 * vy) / t
    let az = (6 * (z - spot[2])) / (t * t) - (4 * velocity[2] + 2 * vz) / t
    const size = Math.hypot(ax, ay, az)
    if (size > most) {
      ax *= most / size
      ay *= most / size
      az *= most / size
    }
    const soft = damp(9, dt)
    this.#ax += (ax - this.#ax) * soft
    this.#ay += (ay - this.#ay) * soft
    this.#az += (az - this.#az) * soft
    velocity[0] += this.#ax * dt
    velocity[1] += this.#ay * dt
    velocity[2] += this.#az * dt
    this.#go(dt)
    this.#face(dt, this.#ax, this.#az, agility.turn * 2.6, 2.4)
  }

  #face(dt: number, ax: number, az: number, turn: number, tip: number) {
    const { velocity, agility } = this
    const flat = Math.hypot(velocity[0], velocity[2])
    const wish = flat > 1.5 ? Math.atan2(-velocity[0], -velocity[2]) : this.yaw
    const swing = clamp(wrapAngle(wish - this.yaw) * 6, -turn, turn)
    this.turning += (swing - this.turning) * damp(9, dt)
    this.yaw = wrapAngle(this.yaw + this.turning * dt)
    const slope = Math.atan2(velocity[1], Math.max(flat, 3))
    this.climbing += (clamp((slope - this.pitch) * 7, -tip, tip) - this.climbing) * damp(10, dt)
    this.pitch = wrapAngle(this.pitch + this.climbing * dt)
    const side = ax * Math.cos(this.yaw) - az * Math.sin(this.yaw)
    const bank = clamp(-Math.atan(side / GRAVITY), -agility.bank * 1.15, agility.bank * 1.15)
    this.roll += wrapAngle(bank - this.roll) * damp(5, dt)
    this.speed = Math.hypot(velocity[0], velocity[1], velocity[2])
    this.pressed = ax * -Math.sin(this.yaw) + az * -Math.cos(this.yaw)
  }

  release() {
    this.#ax = this.#ay = this.#az = 0
    this.speed = Math.max(this.agility.slow, Math.hypot(this.velocity[0], this.velocity[1], this.velocity[2]))
    this.#drift = 1
    this.#joined = false
    this.#leanYaw = this.#leanPitch = 0
    this.#wait = 0
  }
}
