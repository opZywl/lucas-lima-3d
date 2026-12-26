import type { Ctx } from '../../core/context.ts'
import { TAU, clamp, damp, ease, seeded, wrapAngle } from '../math.ts'
import { Route } from '../sky/route.ts'
import type { Splash } from './splash.ts'
import type { Swimmer } from './swimmer.ts'

export type Level = (x: number, z: number) => number

const HALF = 1.3
const SPEED = 5.4
const FALL = 9.2
const ROOM = 12
const BERTH = 9
const AHEAD = [0.6, 1.4, 2.2, 3]

const Mode = { Swim: 0, Dive: 1, Rise: 2, Air: 3, Sink: 4 } as const

const SEATS = [
  { side: 0, back: 0, size: 1.6 },
  { side: 2.9, back: 2.6, size: 1.5 },
  { side: -2.7, back: 3.4, size: 1.55 },
  { side: 0.6, back: 7.2, size: 1.45 },
  { side: -5.1, back: 7.6, size: 1.5 },
  { side: 2.3, back: 8.1, size: 1.02 },
  { side: 5.6, back: 6.4, size: 1.5 },
  { side: -1.8, back: 11, size: 1.45 }
]

const ORDER = [0, 1, 2, 3, 5, 4, 6, 7]

const spot = [0, 0, 0]
const next = [0, 0, 0]

class Dolphin {
  readonly body: Swimmer
  readonly side: number
  readonly back: number
  readonly seed: number
  mode: number = Mode.Swim
  along = 0
  off = 0
  v = SPEED
  drift = 0
  y = -1.2
  vy = 0
  base = 0
  clock = 0
  wait = -1
  up = 6.6
  spin = 0
  cycle: number
  period: number
  grip = 1
  start = 0
  climb = 0
  pace = 0
  wet = 0
  nose = -1
  tail = -1
  blown = false
  berth = 0

  constructor(body: Swimmer, { side, back, size }: (typeof SEATS)[number], seed: number) {
    this.body = body
    this.side = side
    this.back = back
    this.seed = seed
    this.cycle = seed
    this.period = 4.6 + seed * 2.2
    body.size = size
  }
}

export class Pod {
  readonly dolphins: Dolphin[]
  readonly route: Route
  along: number
  #ctx: Ctx
  #splash: Splash
  #level: Level
  #random = seeded(911)
  #plan = 4
  #greeted = false
  #order: number[]

  constructor(ctx: Ctx, bodies: Swimmer[], path: number[][], splash: Splash, level: Level) {
    this.#ctx = ctx
    this.#splash = splash
    this.#level = level
    this.route = new Route(path.map(([x, z]) => [x, 0, z]), true)
    this.along = this.route.length * 0.12
    this.dolphins = bodies.map((body, i) => new Dolphin(body, SEATS[i % SEATS.length], (i * 0.618 + 0.13) % 1))
    this.#order = ORDER.filter((i) => i < bodies.length)
    for (const one of this.dolphins) {
      one.along = this.along - one.back
      one.off = one.side
    }
  }

  leap(which: number[], gap: number, up = 6.8, spin = 0) {
    which.forEach((i, k) => {
      const one = this.dolphins[i % this.dolphins.length]
      if (one.mode !== Mode.Swim || one.wait >= 0) return
      const small = one.body.size < 1.2
      one.wait = k * gap + this.#random() * gap * 0.25
      one.up = up * (small ? 0.8 : 0.94 + this.#random() * 0.14)
      one.spin = spin
    })
  }

  #conduct(dt: number) {
    const { car } = this.#ctx
    this.route.at(this.along, spot)
    const away = Math.hypot(car.position.x - spot[0], car.position.z - spot[2])
    this.#plan -= dt * (away < 130 ? 1.6 : 1)
    const all = this.dolphins.length
    if (away < 95 && !this.#greeted) {
      this.#greeted = true
      this.leap(this.#order, 0.3, 7.1)
      this.#plan = 6
      return
    }
    if (away > 190) this.#greeted = false
    if (this.#plan > 0) return
    const pick = this.#random()
    const lead = Math.floor(this.#random() * all)
    if (pick < 0.3) this.leap(this.#order, 0.26, 6.6)
    else if (pick < 0.58) this.leap([lead, lead + 1], 0.05, 7)
    else if (pick < 0.8) this.leap([lead, lead + 2, lead + 4], 0.42, 6.9)
    else this.leap([lead], 0, 8, this.#random() < 0.5 ? 1 : -1)
    this.#plan = 5.5 + this.#random() * 7
  }

  update(dt: number, time: number) {
    this.along += SPEED * dt
    this.#conduct(dt)
    for (const one of this.dolphins) this.#move(one, dt, time)
  }

  #move(one: Dolphin, dt: number, time: number) {
    const { body } = one
    const { size } = body
    const half = HALF * size
    const goal = this.along - one.back + Math.sin(time * 0.23 + one.seed * 9) * 1.5
    const aside = one.side + one.berth + Math.sin(time * 0.17 + one.seed * 23) * 0.9
    const wet = one.mode !== Mode.Air
    const hurry = one.mode === Mode.Dive || one.mode === Mode.Rise ? 2.5 : 0
    if (wet) one.v += (SPEED + hurry + clamp((goal - one.along) * 0.42, -2, 3.4) - one.v) * damp(1.7, dt)
    one.drift += ((aside - one.off) * 0.6 - one.drift * 1.5) * dt * (wet ? 1 : 0)
    one.along += one.v * dt
    one.off += one.drift * dt
    this.route.at(one.along, spot)
    this.route.at(one.along + 2, next)
    const tx = (next[0] - spot[0]) / 2
    const tz = (next[2] - spot[2]) / 2
    one.berth += (this.#berth(one, tx, tz) - one.berth) * damp(1.6, dt)
    const x = spot[0] - tz * one.off
    const z = spot[2] + tx * one.off
    const level = this.#level(x, z)
    if (wet) one.base += (level - one.base) * damp(9, dt)

    one.clock += dt
    if (one.mode === Mode.Swim) this.#swim(one, dt)
    else if (one.mode === Mode.Dive) {
      const t = one.clock / 0.78
      one.vy = one.climb * Math.sin(Math.PI * clamp(t, 0, 1))
      one.y += one.vy * dt
      if (t >= 1) {
        one.mode = Mode.Rise
        one.clock = 0
        one.climb = (one.up * one.up) / (2 * Math.max(0.8, -one.y))
        one.vy = 0.4
      }
    } else if (one.mode === Mode.Rise) {
      one.vy += one.climb * dt
      one.y += one.vy * dt
      if (one.y >= 0) {
        one.mode = Mode.Air
        one.clock = 0
        one.vy = one.up
      }
    } else if (one.mode === Mode.Air) {
      one.vy -= FALL * dt
      one.y += one.vy * dt
      if (one.vy < 0 && one.y < level - one.base) {
        one.mode = Mode.Sink
        one.clock = 0
        one.y += one.base - level
        one.base = level
        one.climb = (one.vy * one.vy) / (2 * (2.1 + one.seed * 0.8))
      }
    } else {
      one.vy += one.climb * dt * (one.vy < -1.2 ? 1 : 0.35)
      one.y += one.vy * dt
      if (one.vy > -0.25) {
        one.mode = Mode.Swim
        one.clock = 0
        one.grip = 0
        one.cycle = 0.5
      }
    }

    const aloft = one.mode === Mode.Air
    const yaw = Math.atan2(-(tx + (-tz * one.drift) / Math.max(3, one.v)), -(tz + (tx * one.drift) / Math.max(3, one.v)))
    const bend = wrapAngle(yaw - body.yaw)
    const turning = dt > 1e-4 ? clamp(bend / dt, -1.5, 1.5) : 0
    body.yaw = one.clock === 0 && time < 0.1 ? yaw : body.yaw + bend * damp(6, dt)
    const slope = Math.atan2(one.vy, one.v)
    const old = body.pitch
    body.pitch += (slope * (aloft ? 1.06 : 0.95) - body.pitch) * damp(aloft ? 16 : 11, dt)
    const rate = dt > 1e-4 ? (body.pitch - old) / dt : 0
    const hold = one.mode === Mode.Rise ? 0.35 : 1
    body.arch += (clamp((-rate / Math.max(4, one.v)) * size * 1.75 * hold, -0.24, 0.42) - body.arch) * damp(9, dt)
    body.curl += (clamp((turning / Math.max(4, one.v)) * size * 1.6, -0.3, 0.3) - body.curl) * damp(4, dt)
    const twirl = aloft ? ease(0.02, 0.92, (one.clock * FALL) / (2 * one.up)) * TAU * one.spin : 0
    body.roll = clamp(turning * 0.35, -0.5, 0.5) + Math.sin(time * 0.7 + one.seed * 20) * 0.08 + twirl

    const effort = one.mode === Mode.Rise ? 1 : one.mode === Mode.Dive ? 0.5 : aloft ? (one.clock < 0.25 ? 0.7 : 0.12) : one.mode === Mode.Sink ? 0.15 : 0.32
    one.pace += (effort - one.pace) * damp(aloft ? 7 : 5, dt)
    body.phase = (body.phase + dt * TAU * (0.55 + one.v * 0.12 + one.pace * 1.1) * (1.62 / Math.max(1, size)) ** 0.5) % (TAU * 50)
    body.beat = 0.035 + one.pace * 0.15
    const swing = Math.cos(body.phase - 2.4)
    body.fluke = swing * (0.12 + one.pace * 0.5) + (aloft ? 0.16 : 0)
    body.flick = swing * (0.08 + one.pace * 0.24)
    body.jaw += ((aloft ? 0.34 : 0) - body.jaw) * damp(aloft ? 6 : 3, dt)
    body.blink(dt)
    body.raise += ((aloft ? 0.22 : -0.06 + Math.sin(time * 1.1 + one.seed * 30) * 0.08) - body.raise) * damp(5, dt)
    body.sweep += ((aloft ? -0.08 : one.mode === Mode.Swim ? 0.12 : 0.42) - body.sweep) * damp(5, dt)
    body.lopRaise = -body.roll * (aloft ? 0 : 0.5)
    body.x = x
    body.y = one.base + one.y
    body.z = z

    this.#wash(one, level, half, tx, tz, dt)
  }

  #crowded(one: Dolphin) {
    const { position, velocity } = this.#ctx.car
    return AHEAD.some((t) => {
      this.route.at(one.along + one.v * t, next)
      return Math.hypot(next[0] - position.x - velocity.x * t, next[2] - position.z - velocity.z * t) < ROOM
    })
  }

  #berth(one: Dolphin, tx: number, tz: number) {
    const { position, velocity } = this.#ctx.car
    const dx = position.x + velocity.x * 0.8 - spot[0]
    const dz = position.z + velocity.z * 0.8 - spot[2]
    if (Math.abs(dx * tx + dz * tz) > ROOM * 1.6) return 0
    const path = dz * tx - dx * tz
    if (Math.abs(one.off - path) > BERTH) return one.berth
    return path + (one.off < path ? -BERTH : BERTH) - one.side
  }

  #swim(one: Dolphin, dt: number) {
    one.grip = Math.min(1, one.grip + dt * 0.55)
    one.cycle += dt / one.period
    if (one.cycle >= 1) {
      one.cycle -= 1
      one.period = 4.4 + this.#random() * 2.8
      one.blown = false
    }
    const share = one.cycle / 0.42
    const hump = share < 1 ? Math.sin(Math.PI * share) ** 2 : 0
    const goal = -1.25 + hump * (1.25 - 0.17 * one.body.size)
    const stiff = 4 + one.grip * 34
    one.vy += ((goal - one.y) * stiff - one.vy * 2 * Math.sqrt(stiff) * 0.92) * dt
    one.y += one.vy * dt
    if (one.wait >= 0) {
      one.wait -= dt
      if (one.wait < 0 && this.#crowded(one)) one.wait = 0.4
      else if (one.wait < 0 && one.y < -0.75) {
        one.mode = Mode.Dive
        one.clock = 0
        one.climb = (-(2.5 + one.seed * 0.5 + one.y) / 0.78) * (Math.PI / 2)
      } else if (one.wait < 0) one.wait = 0.05
    }
  }

  #wash(one: Dolphin, level: number, half: number, tx: number, tz: number, dt: number) {
    const splash = this.#splash
    const random = this.#random
    const { body } = one
    const rise = Math.sin(body.pitch)
    const flat = Math.cos(body.pitch)
    const depth = body.y - level
    const nose = depth + rise * half
    const tail = depth - rise * half
    const { size } = body
    const before = { nose: one.nose, tail: one.tail }
    one.nose = nose
    one.tail = tail
    if (!splash.near(body.x, body.z, 230)) return
    const put = (reach: number, power: number) => splash.burst(body.x + tx * reach * flat, level, body.z + tz * reach * flat, power, tx * one.v * 0.5, tz * one.v * 0.5)
    if (one.mode === Mode.Rise && before.nose < 0 && nose >= 0) put(half, 0.45 * size)
    if (one.mode === Mode.Air) {
      one.wet += dt
      if (Math.abs(depth) < Math.abs(rise) * half && one.wet > 0.07) {
        one.wet = 0
        const reach = -depth / (rise || 1)
        const px = body.x + tx * reach * flat
        const pz = body.z + tz * reach * flat
        splash.puff(px, level + 0.1, pz, tx * 2 + (random() - 0.5) * 2, Math.max(1.4, one.vy * 0.45), tz * 2 + (random() - 0.5) * 2, 0.34 * size, 0.55)
        splash.drop(px, level + 0.1, pz, tx * one.v * 0.6 + (random() - 0.5) * 2.4, Math.max(2, one.vy * 0.75) + random(), tz * one.v * 0.6 + (random() - 0.5) * 2.4, 0.1 + random() * 0.08, 1)
      } else if (one.wet > 0.09 && one.clock < 1.25) {
        one.wet = 0
        const reach = (0.2 - random() * 1.15) * half
        splash.drop(body.x + tx * reach * flat, body.y + rise * reach - 0.2 * size, body.z + tz * reach * flat, tx * one.v * 0.85 + (random() - 0.5), one.vy * 0.8, tz * one.v * 0.85 + (random() - 0.5), 0.08 + random() * 0.06, 0.85)
      }
      if (one.vy < 0 && before.nose >= 0 && nose < 0) put(half, 0.95 * size)
    }
    if (one.mode === Mode.Sink && before.tail >= 0 && tail < 0) put(-half * 0.6, 0.55 * size)
    if (one.mode === Mode.Swim && !one.blown && one.y > -0.52 && one.vy > 0) {
      one.blown = true
      const px = body.x + tx * half * 0.45
      const pz = body.z + tz * half * 0.45
      for (let i = 0; i < 3; i++) splash.puff(px, body.y + 0.4 * size, pz, tx * 2.4 + (random() - 0.5) * 0.7, 3.4 + random() * 1.4, tz * 2.4 + (random() - 0.5) * 0.7, 0.24 + random() * 0.14, 0.6 + random() * 0.2, i * 0.07)
      splash.ring(body.x, level, body.z, 0.5 * size, 1.5 * size, 1.5)
    }
  }
}
