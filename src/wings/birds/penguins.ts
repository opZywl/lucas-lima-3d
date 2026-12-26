import type { BiomeData } from '../../biomes/data.ts'
import type { Ctx } from '../../core/context.ts'
import type { Frame } from '../../types.ts'
import { Extra, type Pose } from '../draw/extra.ts'
import { Lids } from '../draw/lids.ts'
import type { Stage } from '../draw/stage.ts'
import { twist } from '../draw/turn.ts'
import { TAU, clamp, damp, ease, lerp, seeded, wrapAngle } from '../math.ts'
import { Route } from '../sky/route.ts'
import type { BirdBones } from './bird.ts'
import { around, obstacles, type Disc, type Rink } from './rink.ts'

const FAR = 210
const PACE = 1.15
const GAP = 1.35
const STAND = 0.235
const BELLY = 0.185
const GLIDE = 2.3
const BODY = 0.18
const SIDES = [1, -1]

const spot = [0, 0, 0]
const next = [0, 0, 0]

const Mode = { March: 0, Glide: 1, Flee: 2, Rise: 3, Home: 4 } as const

class Penguin {
  readonly extra: Extra
  readonly bones: BirdBones
  readonly size: number
  readonly seed: number
  mode: number = Mode.March
  x = 0
  z = 0
  yaw = 0
  prone = 0
  vx = 0
  vz = 0
  spin = 0
  clock = 0
  stride = 0
  step = 0
  flap = 0
  look = 0
  hop = 0
  lean = 0
  readonly lids: Lids
  pace = 0

  constructor(bones: BirdBones, index: number, seed: number) {
    this.bones = bones
    this.seed = seed
    this.size = index === 0 ? 2.25 : index % 3 === 2 ? 1.55 : 1.9 + seed * 0.15
    this.extra = new Extra('penguin', index, index % 3 === 0 || index % 4 === 1)
    this.stride = seed * TAU
    this.lids = new Lids(seeded(index * 71 + 5))
  }

  pose: Pose = (puppet) => {
    const { bones: b, prone, step, flap } = this
    const swing = Math.sin(this.stride)
    const up = 1 - prone
    for (const side of SIDES) {
      const right = side > 0
      const arm = right ? b.armR : b.armL
      twist(puppet, arm, 0, -side * prone * 0.5, 0)
      twist(puppet, arm, 0, 0, side * (up * (0.22 + 0.16 * step * swing * side + flap * (0.9 + 0.5 * Math.sin(this.clock * 26))) + prone * 0.35))
      twist(puppet, right ? b.legR : b.legL, up * step * (0.15 + 0.55 * Math.max(0, swing * side)) + prone * -1.35, side * prone * 0.3, 0)
      puppet.size[right ? b.foldR : b.foldL] = 0.02
    }
    twist(puppet, b.neck, prone * 0.6, this.look * 0.5, -this.lean * 0.6)
    twist(puppet, b.head, prone * 0.75 + up * step * 0.05 * Math.cos(this.stride * 2), this.look * 0.5, -this.lean * 0.4)
    if (flap > 0.05) twist(puppet, b.jaw, -0.4 * flap, 0, 0)
  }
}

export class Penguins {
  readonly crew: Penguin[]
  #ctx: Ctx
  #rink: Rink
  #path: Route
  #discs: Disc[] = []
  #random = seeded(414)
  #along = 0
  #slide = 9
  #show = false

  constructor(ctx: Ctx, bones: BirdBones, count: number, rink: Rink) {
    this.#ctx = ctx
    this.#rink = rink
    this.#path = new Route(around(rink, []), true)
    this.crew = Array.from({ length: count }, (_, i) => new Penguin(bones, i, (i * 0.618 + 0.21) % 1))
    this.#line()
  }

  settle(data: BiomeData) {
    this.#discs = obstacles(this.#rink, data)
    this.#path = new Route(around(this.#rink, this.#discs), true)
    this.#line()
  }

  #line() {
    this.crew.forEach((one, i) => {
      const [x, z, yaw] = this.#seat(i)
      one.x = x
      one.z = z
      one.yaw = yaw
    })
  }

  #seat(index: number): [number, number, number] {
    const along = this.#along - index * GAP
    this.#path.at(along, spot)
    this.#path.at(along + 0.5, next)
    return [spot[0], spot[2], Math.atan2(spot[0] - next[0], spot[2] - next[2])]
  }

  update({ dt, time }: Frame) {
    const { camera, car } = this.#ctx
    const { at, half } = this.#rink
    this.#show = Math.hypot(camera.position.x - at[0], camera.position.z - at[2]) < FAR
    if (!this.#show || dt <= 0) return
    const { x: cx, y: cy, z: cz } = car.position
    const pace = Math.abs(car.speed)
    this.#slide -= dt
    const gliding = this.#slide < 0
    if (this.#slide < -(GLIDE + 1.4)) this.#slide = 11 + this.#random() * 10
    this.#along += PACE * dt * (gliding ? 2.1 : 1)
    this.crew.forEach((one, i) => {
      one.clock += dt
      const dx = one.x - cx
      const dz = one.z - cz
      const away = Math.hypot(dx, dz)
      if (one.mode !== Mode.Flee && Math.abs(cy - at[1]) < 3 && (away < 3.6 || (pace > 2 && away < 5 + pace * 0.42))) {
        const force = 6 + Math.min(10, pace * 0.5)
        const turn = Math.atan2(dx, dz) + (this.#random() - 0.5) * 0.9
        one.mode = Mode.Flee
        one.clock = 0
        one.vx = Math.sin(turn) * force
        one.vz = Math.cos(turn) * force
        one.spin = (this.#random() - 0.5) * 9
        one.flap = 1
      }
      const [sx, sz, syaw] = this.#seat(i)
      let prone = 0
      if (one.mode === Mode.Flee) this.#flee(one, dt, at, half)
      else if (one.mode === Mode.Rise) {
        if (one.clock > 0.9) one.mode = Mode.Home
      } else {
        const gx = sx - one.x
        const gz = sz - one.z
        const gap = Math.hypot(gx, gz)
        const late = -this.#slide - i * 0.16
        prone = one.mode === Mode.March && late > 0 && late < GLIDE ? 1 : 0
        const want = gap > 0.12 ? Math.atan2(-gx, -gz) : syaw
        const speed = Math.min(gap * 2.4, prone ? 5 : one.mode === Mode.Home ? 2.6 : 1.9)
        one.pace += (speed - one.pace) * damp(8, dt)
        if (gap > 0.02) {
          one.x += (gx / gap) * Math.min(gap, one.pace * dt)
          one.z += (gz / gap) * Math.min(gap, one.pace * dt)
        }
        one.yaw = wrapAngle(one.yaw + clamp(wrapAngle(want - one.yaw), -4.5 * dt, 4.5 * dt))
        if (one.mode === Mode.Home && gap < 0.5) one.mode = Mode.March
        one.step += (clamp(one.pace * 0.75, 0, 1) - one.step) * damp(8, dt)
        one.stride = (one.stride + dt * (4 + one.pace * 5.2)) % TAU
      }
      if (one.mode === Mode.Flee || one.mode === Mode.Rise) {
        one.step += (0 - one.step) * damp(8, dt)
        prone = one.mode === Mode.Flee ? 1 : 0
      }
      one.prone += (prone - one.prone) * damp(prone ? 13 : 6, dt)
      one.flap += ((one.mode === Mode.Rise ? 0.8 : one.mode === Mode.Flee ? 0.4 : 0) - one.flap) * damp(4, dt)
      const watch = away < 24 ? clamp(wrapAngle(Math.atan2(dx, dz) - one.yaw), -1.2, 1.2) : Math.sin(time * 0.5 + one.seed * 30) * 0.4
      one.look += (watch * (1 - one.prone) - one.look) * damp(4, dt)
      one.lean = Math.sin(one.stride) * 0.19 * one.step * (1 - one.prone)
      one.hop = Math.abs(Math.sin(one.stride)) * 0.02 * one.step
      one.extra.shut = one.lids.tick(dt)
    })
  }

  #flee(one: Penguin, dt: number, at: number[], half: number[]) {
    const drag = Math.max(0, 1 - dt * 0.75)
    one.vx *= drag
    one.vz *= drag
    one.x += one.vx * dt
    one.z += one.vz * dt
    const ex = (one.x - at[0]) / half[0]
    const ez = (one.z - at[2]) / half[1]
    const wide = Math.hypot(ex, ez)
    if (wide > 1) {
      one.x = at[0] + (ex / wide) * half[0]
      one.z = at[2] + (ez / wide) * half[1]
      this.#bounce(one, -ex / half[0], -ez / half[1])
    }
    for (const { x, z, r } of this.#discs) {
      const dx = one.x - x
      const dz = one.z - z
      const gap = Math.hypot(dx, dz) || 1e-3
      const room = r + BODY * one.size
      if (gap >= room) continue
      one.x = x + (dx / gap) * room
      one.z = z + (dz / gap) * room
      this.#bounce(one, dx, dz)
    }
    one.spin *= Math.max(0, 1 - dt * 0.7)
    one.yaw = wrapAngle(one.yaw + one.spin * dt)
    if (Math.hypot(one.vx, one.vz) < 0.7) {
      one.mode = Mode.Rise
      one.clock = 0
    }
  }

  #bounce(one: Penguin, nx: number, nz: number) {
    const size = Math.hypot(nx, nz) || 1
    const into = (one.vx * nx + one.vz * nz) / size
    if (into >= 0) return
    one.vx -= (nx / size) * into * 1.8
    one.vz -= (nz / size) * into * 1.8
    one.spin = -one.spin * 1.2
  }

  show(stage: Stage) {
    if (!this.#show) return
    const { at } = this.#rink
    for (const one of this.crew) {
      const { size, prone, extra } = one
      const lying = ease(0, 1, prone)
      const hop = Math.sin(Math.min(1, prone * (1 - prone) * 4) * Math.PI * 0.5) * 0.12
      stage.draw(extra, one.x, at[1] + (lerp(STAND, BELLY, lying) + hop + one.hop) * size, one.z, size, one.yaw, -1.5 * lying, one.lean, one.pose)
    }
  }
}
