import type { Ctx } from '../../core/context.ts'
import { TAU, clamp, damp, ease, lerp, seeded, wrapAngle } from '../math.ts'
import type { Level } from './pod.ts'
import type { Splash } from './splash.ts'
import type { Swimmer } from './swimmer.ts'

const STROKE = 2.1
const SHY = 11

class Turtle {
  readonly body: Swimmer
  readonly seed: number
  live = false
  wet = false
  x = 0
  z = 0
  reach = 2.5
  clock = 0
  rest = 0
  strokes = 3
  heading = 0
  bias = 0
  breath = 0
  lift = 0
  pace = 0
  y = -1

  constructor(body: Swimmer, seed: number) {
    this.body = body
    this.seed = seed
    this.breath = seed * 9
    body.size = 1.25 + seed * 0.4
  }
}

export class Turtles {
  readonly herd: Turtle[]
  #ctx: Ctx
  #splash: Splash
  #level: Level
  #random = seeded(303)

  constructor(ctx: Ctx, bodies: Swimmer[], splash: Splash, level: Level) {
    this.#ctx = ctx
    this.#splash = splash
    this.#level = level
    this.herd = bodies.map((body, i) => new Turtle(body, (i * 0.618 + 0.29) % 1))
  }

  sand(x: number, z: number, yaw: number, reach: number) {
    const one = this.#take(x, z, reach)
    if (!one) return
    one.body.x = x
    one.body.z = z
    one.body.yaw = one.heading = yaw
    one.rest = 1 + one.seed * 5
  }

  sea(x: number, z: number, reach: number) {
    const one = this.#take(x, z, reach)
    if (!one) return
    one.wet = true
    one.body.x = x + reach
    one.body.z = z
    one.body.yaw = Math.PI
    one.breath = 6 + one.seed * 12
  }

  #take(x: number, z: number, reach: number) {
    if (this.herd.some((one) => one.live && Math.hypot(one.x - x, one.z - z) < 0.5)) return
    const one = this.herd.find((other) => !other.live)
    if (!one) return
    one.live = true
    one.x = x
    one.z = z
    one.reach = reach
    return one
  }

  update(dt: number, time: number) {
    const { position } = this.#ctx.camera
    for (const one of this.herd) {
      if (!one.live) continue
      const away = Math.hypot(position.x - one.body.x, position.z - one.body.z)
      if (away > 150) continue
      one.body.blink(dt)
      if (one.wet) this.#swim(one, dt, time)
      else this.#crawl(one, dt, time)
    }
  }

  #crawl(one: Turtle, dt: number, time: number) {
    const { body } = one
    const { car, ground } = this.#ctx
    const dx = car.position.x - body.x
    const dz = car.position.z - body.z
    const near = Math.hypot(dx, dz) < SHY
    let push = 0
    let reach = 0
    let press = 0
    one.clock += dt
    if (one.rest > 0) {
      one.rest -= near ? 0 : dt
      if (one.rest <= 0) {
        one.clock = 0
        one.strokes = 3 + Math.floor(this.#random() * 5)
        const back = Math.hypot(one.x - body.x, one.z - body.z) > one.reach * 0.6
        const goal = back ? Math.atan2(body.x - one.x, body.z - one.z) : body.yaw + (this.#random() - 0.5) * 1.5
        one.bias = clamp(wrapAngle(goal - body.yaw) / one.strokes, -0.42, 0.42)
      }
    } else {
      const p = one.clock / STROKE
      reach = p < 0.34 ? ease(0, 0.34, p) : 1 - ease(0.36, 0.74, p)
      press = ease(0.3, 0.4, p) * (1 - ease(0.66, 0.84, p))
      push = p > 0.36 && p < 0.74 ? Math.sin(((p - 0.36) / 0.38) * Math.PI) : 0
      if (p >= 1) {
        one.clock = 0
        one.strokes--
        if (one.strokes <= 0 || near) one.rest = 3.5 + this.#random() * 7
      }
    }
    const travel = push * 0.62 * body.size * dt
    body.x -= Math.sin(body.yaw) * travel
    body.z -= Math.cos(body.yaw) * travel
    body.yaw += push * one.bias * dt * 1.6
    const c = Math.cos(body.yaw)
    const s = Math.sin(body.yaw)
    const h = ground.height(body.x, body.z)
    const span = 0.45
    const tilt = (ground.height(body.x - s * span, body.z - c * span) - ground.height(body.x + s * span, body.z + c * span)) / (2 * span)
    const lean = (ground.height(body.x + c * span, body.z - s * span) - ground.height(body.x - c * span, body.z + s * span)) / (2 * span)
    const quick = damp(9, dt)
    one.lift += (press - one.lift) * damp(press > one.lift ? 11 : 6, dt)
    body.y = h + (0.098 + one.lift * 0.09) * body.size
    body.pitch += (Math.atan(tilt) + one.lift * 0.1 - body.pitch) * quick
    body.roll += (Math.atan(lean) + Math.sin(one.clock * 3) * 0.02 * one.lift - body.roll) * quick
    const resting = one.rest > 0
    body.sweep += ((resting ? 0.35 : lerp(0.62, -0.52, reach)) - body.sweep) * quick
    body.raise += ((resting ? -0.1 : reach * 0.2 * (1 - press) - press * 0.36 - 0.04) - body.raise) * quick
    body.flex = press * 0.16 - 0.05
    body.twist = -0.25 * reach
    body.kick += ((resting ? 0 : Math.sin((one.clock / STROKE) * TAU) * 0.35) - body.kick) * quick
    const watch = near ? clamp(wrapAngle(Math.atan2(-dx, -dz) - body.yaw), -0.7, 0.7) : Math.sin(time * 0.33 + one.seed * 40) * 0.5
    const calm = damp(2.2, dt)
    body.turn += ((resting ? watch : one.bias * 0.6) - body.turn) * calm
    body.nod += ((resting ? 0.3 + Math.sin(time * 0.5 + one.seed * 30) * 0.13 : 0.06 + one.lift * 0.2) - body.nod) * calm
  }

  #swim(one: Turtle, dt: number, time: number) {
    const { body } = one
    const { ground } = this.#ctx
    one.breath -= dt
    const up = one.breath < 0
    if (one.breath < -4.4) one.breath = 13 + this.#random() * 12
    const rate = up ? 1.5 : 2.1
    one.clock = (one.clock + dt * rate) % (TAU * 60)
    const down = Math.sin(one.clock)
    const drive = Math.max(0, Math.cos(one.clock))
    one.pace += (0.55 + drive * 1.3 - one.pace) * damp(1.6, dt)
    const dx = body.x - one.x
    const dz = body.z - one.z
    const off = (Math.hypot(dx, dz) - one.reach) / one.reach
    const want = Math.PI - Math.atan2(dz, dx) - clamp(off, -1, 1) * 1.1 + Math.sin(time * 0.21 + one.seed * 19) * 0.35
    const bend = clamp(wrapAngle(want - body.yaw) * 0.8, -0.5, 0.5)
    body.yaw += bend * dt
    body.x -= Math.sin(body.yaw) * one.pace * dt
    body.z -= Math.cos(body.yaw) * one.pace * dt
    const level = this.#level(body.x, body.z)
    const floor = ground.height(body.x, body.z) + 0.4
    const goal = Math.min(level - 0.02, Math.max(floor, level + (up ? -0.08 : -0.85 - one.seed * 0.5)))
    const old = one.y
    one.y += (goal - one.y) * damp(1.1, dt)
    body.y = one.y + Math.sin(one.clock - 0.9) * 0.035
    body.pitch += (Math.atan2(one.y - old, Math.max(1e-3, one.pace * dt)) * 0.9 - down * 0.05 - body.pitch) * damp(4, dt)
    body.roll += (bend * 0.55 - body.roll) * damp(2, dt)
    body.raise = 0.12 + down * -0.62
    body.flex = Math.cos(one.clock) * 0.34
    body.twist = Math.cos(one.clock) * -0.5
    body.sweep = 0.12 + Math.sin(one.clock - 0.6) * 0.22
    body.kick = Math.sin(one.clock * 0.5) * 0.18
    body.rear = clamp(bend, -0.4, 0.4)
    body.nod += ((up && one.breath < -1.2 ? 0.5 : -body.pitch * 0.5) - body.nod) * damp(3, dt)
    body.turn += (clamp(bend, -0.4, 0.4) - body.turn) * damp(2, dt)
    if (up && one.y > level - 0.22 && one.lift === 0 && this.#splash.near(body.x, body.z, 70)) {
      one.lift = 1
      const px = body.x - Math.sin(body.yaw) * 0.7
      const pz = body.z - Math.cos(body.yaw) * 0.7
      for (let i = 0; i < 2; i++) this.#splash.puff(px, level + 0.1, pz, 0, 1.4, 0, 0.2, 0.6, i * 0.12)
      this.#splash.ring(body.x, level, body.z, 0.5, 1.6, 1.7)
    }
    if (!up) one.lift = 0
  }
}
