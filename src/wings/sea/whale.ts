import type { Ctx } from '../../core/context.ts'
import type { Quarry } from '../../hunt/pact.ts'
import { TAU, attitude, clamp, curve, damp, rotate, seeded } from '../math.ts'
import type { Level } from './pod.ts'
import type { Splash } from './splash.ts'
import type { Swimmer } from './swimmer.ts'

interface Act {
  span: number
  pace: number[]
  y: number[]
  pitch: number[]
  roll?: number[]
  arch: number[]
  beat: number[]
  fluke: number[]
  raise: number[]
  sweep: number[]
}

const LONG = 3.25
const HALF = 7
const SPOUT = [0, 0.72, -0.92]
const FLUKE = [0, 0.08, 2]
const SHY = 36
const CLOSE = 18
const UNDER = 7
const WARY = 22
const TIGHT = 12
const RING = 20
const ROOM = 24
const LEAP = 48
const LANDED = 4.2

const rad = Math.PI / 180
const angles = (keys: number[]) => keys.map((v, i) => (i % 2 ? v * rad : v))

const ACTS = {
  roam: {
    span: 12,
    pace: [0, 2.6, 12, 2.6],
    y: [0, -5.2, 6, -6.2, 12, -4.8],
    pitch: angles([0, -6, 6, 0, 12, 8]),
    arch: [0, 0, 12, 0],
    beat: [0, 0.34, 12, 0.34],
    fluke: [0, 0, 12, 0],
    raise: angles([0, -8, 12, -8]),
    sweep: angles([0, 10, 12, 10])
  },
  roll: {
    span: 8,
    pace: [0, 2.8, 3, 2.6, 8, 2.5],
    y: [0, -4.8, 1.5, -2.6, 2.6, -1.15, 3.6, -0.72, 4.8, -1.5, 6.4, -3.7, 8, -4.8],
    pitch: angles([0, 9, 1.6, 12, 2.8, 5, 4, -5, 5.4, -10, 7, -3, 8, 8]),
    arch: [0, 0, 1.6, -0.012, 2.8, 0.02, 4.1, 0.05, 5.6, 0.044, 7, 0.01, 8, 0],
    beat: [0, 0.34, 1.8, 0.2, 3.4, 0.05, 5, 0.12, 8, 0.32],
    fluke: [0, 0, 3.6, 0.1, 5.2, -0.16, 8, 0],
    raise: angles([0, -8, 3, -16, 6, -4, 8, -8]),
    sweep: angles([0, 10, 3, 18, 8, 10])
  },
  dive: {
    span: 11,
    pace: [0, 2.8, 3, 2.5, 5, 1.5, 7, 0.9, 11, 1.2],
    y: [0, -4.8, 1.5, -2.5, 2.7, -0.95, 3.8, -0.8, 5, -2, 6.2, -4.2, 7.6, -7.4, 9, -10.8, 11, -13],
    pitch: angles([0, 9, 1.6, 12, 2.8, 2, 4, -20, 5.2, -46, 6.4, -66, 7.6, -74, 11, -66]),
    arch: [0, 0, 1.6, -0.012, 2.8, 0.03, 4, 0.085, 5.3, 0.082, 6.5, 0.028, 8, 0, 11, 0],
    beat: [0, 0.34, 1.8, 0.18, 3.2, 0, 7, 0, 9, 0.2, 11, 0.4],
    fluke: angles([0, 0, 3.6, -8, 5, -30, 6, 12, 7.2, 34, 8.4, 6, 11, 0]),
    raise: angles([0, -8, 3, -20, 6, -30, 11, -8]),
    sweep: angles([0, 10, 3, 26, 6, 36, 11, 10])
  },
  breach: {
    span: 9.6,
    pace: [0, 2, 1.2, 3.4, 3.4, 3.2, 4.4, 1.2, 9.6, 1.6],
    y: [0, -14, 0.6, -8.6, 1.1, -4.1, 1.6, -0.5, 2.1, 2, 2.6, 3.35, 3, 3.5, 3.4, 2.75, 3.8, 1.2, 4.15, -0.55, 4.6, -1.9, 5.2, -2.1, 6.2, -1.9, 7.6, -4, 9.6, -7],
    pitch: angles([0, 74, 1.1, 71, 1.7, 66, 2.3, 55, 2.8, 41, 3.3, 24, 3.7, 11, 4.1, 2, 4.6, -4, 5.6, 0, 7, -12, 9.6, -6]),
    roll: angles([0, 0, 1, 6, 1.7, 34, 2.3, 74, 2.9, 116, 3.5, 146, 4.1, 160, 5, 158, 6.2, 110, 7.6, 24, 9.6, 0]),
    arch: [0, 0, 1.2, -0.012, 2, -0.04, 2.7, -0.056, 3.4, -0.03, 4, 0.012, 5, 0, 9.6, 0],
    beat: [0, 0.7, 1, 0.6, 1.7, 0.1, 5, 0, 7, 0.1, 9.6, 0.3],
    fluke: angles([0, 0, 1, 12, 1.8, -14, 2.8, 8, 3.8, -6, 5, 0]),
    raise: angles([0, -46, 1.2, -42, 1.75, 2, 2.3, 30, 2.9, 36, 3.5, 22, 4.1, 34, 5, 12, 6.4, -10, 9.6, -8]),
    sweep: angles([0, 62, 1.3, 58, 1.9, 14, 2.6, -8, 3.4, 4, 4.1, 16, 9.6, 10])
  }
} satisfies Record<string, Act>

type ActName = keyof typeof ACTS

const PROGRAM: ActName[] = ['roam', 'roll', 'roll', 'roll', 'dive', 'roam', 'roam']

const spin = new Float32Array(4)
const spot = new Float32Array(3)

export class Whale {
  readonly body: Swimmer
  act: ActName = 'roam'
  clock = 0
  ships: readonly Quarry[] = []
  #ctx: Ctx
  #splash: Splash
  #level: Level
  #home: number[]
  #turn = 0.4
  #way = 1
  #step = 0
  #wait = 60
  #base = 0
  #pace = 2.6
  #random = seeded(5077)
  #met = false
  #drip = 0
  #marks = 0
  #deep = 0

  constructor(ctx: Ctx, body: Swimmer, home: number[], splash: Splash, level: Level) {
    this.#ctx = ctx
    this.body = body
    this.#home = home
    this.#splash = splash
    this.#level = level
    body.size = LONG
    this.#place()
  }

  play(act: ActName) {
    this.act = act
    this.clock = 0
    this.#marks = 0
    if (act !== 'breach') return
    const { body } = this
    const [x, z] = this.#home
    const { camera, car } = this.#ctx
    this.#way = this.#random() < 0.5 ? 1 : -1
    const toward = Math.atan2(camera.position.x - x, camera.position.z - z)
    body.x = x + (this.#random() - 0.5) * 24 - this.#way * Math.cos(toward) * 10
    body.z = z - 8 + this.#random() * 10 + this.#way * Math.sin(toward) * 10
    body.yaw = toward - (Math.PI / 2) * this.#way + 0.3 * this.#way
    const dx = body.x - car.position.x
    const dz = body.z - car.position.z
    const gap = Math.hypot(dx, dz)
    if (gap >= LEAP) return
    const [ux, uz] = gap > 1 ? [dx / gap, dz / gap] : [-Math.sin(toward), -Math.cos(toward)]
    body.x = car.position.x + ux * LEAP
    body.z = car.position.z + uz * LEAP
  }

  #place() {
    const [x, z, radius] = this.#home
    this.body.x = x + Math.cos(this.#turn) * radius
    this.body.z = z + Math.sin(this.#turn) * radius * 0.6
    this.body.yaw = Math.PI - this.#turn
  }

  #crowd(x: number, z: number, ahead = 0) {
    let least = 1e9
    for (const ship of this.ships) {
      if (ship.y < -4) continue
      const s = Math.sin(ship.yaw)
      const c = Math.cos(ship.yaw)
      const dx = x - ship.x - ship.vx * ahead
      const dz = z - ship.z - ship.vz * ahead
      const along = clamp(-dx * s - dz * c, -ship.radius, ship.radius)
      least = Math.min(least, Math.hypot(dx + s * along, dz + c * along))
    }
    return least
  }

  #clear(x: number, z: number, room: number) {
    return this.#crowd(x, z) > room && this.#crowd(x, z, 2.5) > room && this.#crowd(x, z, 5) > room
  }

  #choose() {
    const { car } = this.#ctx
    const [x, z] = this.#home
    const open = this.#clear(x, z, RING)
    const watched = open && Math.hypot(car.position.x - x, car.position.z - z) < 300
    if (watched && !this.#met) {
      this.#met = true
      this.#wait = 95 + this.#random() * 45
      this.#step = 0
      return this.play('breach')
    }
    if (open && this.#wait < 0 && (this.act === 'roam' || this.act === 'dive')) {
      this.#wait = 95 + this.#random() * 45
      this.#step = 0
      return this.play('breach')
    }
    if (!this.#clear(this.body.x, this.body.z, ROOM)) return this.play('roam')
    this.play(PROGRAM[this.#step])
    this.#step = (this.#step + 1) % PROGRAM.length
  }

  update(dt: number) {
    const { body } = this
    const act: Act = ACTS[this.act]
    this.#wait -= dt
    this.clock += dt
    const t = this.clock
    if (t >= act.span) return this.#choose()
    const pace = curve(act.pace, t)
    this.#pace += (pace - this.#pace) * damp(2, dt)
    if (this.act !== 'breach') {
      const [x, z, radius] = this.#home
      const dx = body.x - x
      const dz = (body.z - z) / 0.6
      const around = Math.atan2(dz, dx)
      const off = (Math.hypot(dx, dz) - radius) / radius
      const want = Math.PI - around - clamp(off, -1, 1) * 0.9
      const bend = want - body.yaw - TAU * Math.round((want - body.yaw) / TAU)
      const turning = clamp(bend * 0.5, -0.16, 0.16)
      body.yaw += turning * dt
      body.curl += (turning * 0.3 - body.curl) * damp(1, dt)
    } else body.curl += (0 - body.curl) * damp(1, dt)
    body.x -= Math.sin(body.yaw) * this.#pace * dt
    body.z -= Math.cos(body.yaw) * this.#pace * dt
    const level = this.#level(body.x, body.z)
    this.#base += (level - this.#base) * damp(this.act === 'breach' ? 0.5 : 1.2, dt)
    const { position } = this.#ctx.car
    const leaping = this.act === 'breach' && t < LANDED
    const pressed = Math.max((SHY - Math.hypot(position.x - body.x, position.z - body.z)) / (SHY - CLOSE), (WARY - this.#crowd(body.x, body.z)) / (WARY - TIGHT))
    const shy = leaping ? 0 : clamp(pressed, 0, 1)
    this.#deep += (shy * UNDER - this.#deep) * damp(leaping ? 3 : 1.4, dt)
    body.y = this.#base + curve(act.y, t) - this.#deep
    body.pitch = curve(act.pitch, t)
    body.roll = act.roll ? curve(act.roll, t) * this.#way : 0
    body.arch = curve(act.arch, t)
    body.beat = curve(act.beat, t) * 0.42
    body.phase = (body.phase + dt * (1.5 + body.beat * 5.2)) % (TAU * 50)
    body.fluke = curve(act.fluke, t) + Math.cos(body.phase - 1.8) * body.beat * 1.2
    body.flick = Math.cos(body.phase - 2.2) * body.beat * 0.6
    body.raise = curve(act.raise, t) + Math.sin(t * 0.7) * 0.05
    body.sweep = curve(act.sweep, t)
    const joy = this.act === 'breach' ? Math.sin(clamp((t - 1.5) / 2.4, 0, 1) * Math.PI) : 0
    body.flex = 0.05 - joy * 0.3
    body.jaw = joy * 0.42
    body.blink(dt)
    if (this.#deep < 1.6 && this.#splash.near(body.x, body.z, 420)) this.#wash(level, t, dt)
  }

  #cue(bit: number, when: number, t: number) {
    if (t < when || this.#marks & (1 << bit)) return false
    this.#marks |= 1 << bit
    return true
  }

  #where(local: number[]) {
    const { body } = this
    attitude(body.yaw, body.pitch, body.roll, spin)
    rotate(spin, 0, local[0] * LONG, local[1] * LONG, local[2] * LONG, spot, 0)
    spot[0] += body.x
    spot[1] += body.y
    spot[2] += body.z
    return spot
  }

  #wash(level: number, t: number, dt: number) {
    const splash = this.#splash
    const { share } = splash
    const random = this.#random
    const { body } = this
    const fx = -Math.sin(body.yaw)
    const fz = -Math.cos(body.yaw)
    const flat = Math.cos(body.pitch)
    const rise = Math.sin(body.pitch)
    this.#drip += dt
    if (this.act === 'roll' || this.act === 'dive') {
      if (this.#cue(0, 2.2, t)) this.#spout(level, fx, fz)
      if (t > 1.8 && t < 6.2 && this.#drip > 0.4) {
        this.#drip = 0
        const reach = (random() * 1.1 - 0.4) * HALF
        const side = random() < 0.5 ? 1 : -1
        const px = body.x + fx * reach - fz * side * 2.6
        const pz = body.z + fz * reach + fx * side * 2.6
        splash.ring(px, level, pz, 1.2, 3 + random(), 1.8)
        splash.puff(px, level + 0.1, pz, fx * 1.5, 1.6 + random(), fz * 1.5, 0.7 + random() * 0.4, 0.9)
      }
    }
    if (this.act === 'dive' && t > 4.7 && t < 7.7) {
      const [px, py, pz] = this.#where(FLUKE)
      if (this.#drip > 0.05 && py > level) {
        this.#drip = 0
        const wide = (random() - 0.5) * 6
        splash.drop(px - fz * wide, py - 0.2 - random() * 0.5, pz + fx * wide, (random() - 0.5) * 0.7, -0.4 - random(), (random() - 0.5) * 0.7, 0.14 + random() * 0.12, 1)
      }
      if (this.#cue(1, 7.35, t)) splash.burst(px, level, pz, 3.2)
    }
    if (this.act !== 'breach') return
    const cross = clamp((level - body.y) / (rise || 0.01), -HALF, HALF)
    const px = body.x + fx * cross * flat
    const pz = body.z + fz * cross * flat
    if (this.#cue(0, 1.02, t)) splash.burst(px, level, pz, 4.4, fx * 2, fz * 2)
    if (t > 1.05 && t < 3.6 && this.#drip > 0.07) {
      this.#drip = 0
      const turn = random() * TAU
      splash.puff(px + Math.cos(turn) * 2.6, level + 0.2, pz + Math.sin(turn) * 2.6, Math.cos(turn) * 2 + fx, 3.2 + random() * 2.4, Math.sin(turn) * 2 + fz, 0.9 + random() * 0.8, 0.9)
      const many = Math.ceil(2 * share)
      for (let i = 0; i < many; i++) {
        const reach = cross + random() * (HALF - cross) * 0.95
        const side = (random() - 0.5) * 4
        const py = body.y + rise * reach - 1.6
        if (py > level) splash.drop(body.x + fx * reach * flat - fz * side, py, body.z + fz * reach * flat + fx * side, fx * 2.2 - fz * side * 0.5, 1 - random() * 1.6, fz * 2.2 + fx * side * 0.5, 0.16 + random() * 0.16, 1.4)
      }
    }
    if (this.#cue(1, 3.94, t)) this.#crash(level, fx, fz)
    if (this.#cue(2, 4.55, t)) splash.burst(body.x + fx * 1.5, level, body.z + fz * 1.5, 4, 0, 0)
  }

  #spout(level: number, fx: number, fz: number) {
    const splash = this.#splash
    const random = this.#random
    const [px, high, pz] = this.#where(SPOUT)
    const py = Math.max(level + 0.3, high)
    const many = Math.round(22 * splash.share)
    for (let i = 0; i < many; i++) {
      const k = i / many
      const turn = random() * TAU
      const out = 0.3 + (1 - k) * 1.5
      splash.puff(px, py, pz, fx * 1.6 + Math.cos(turn) * out, 13 - k * 7 + random() * 1.6, fz * 1.6 + Math.sin(turn) * out, 0.75 + (1 - k) * 0.75 + random() * 0.3, 1.3 + random() * 0.4, k * 1.1)
    }
    for (let i = 0; i < 12 * splash.share; i++) {
      const turn = random() * TAU
      splash.drop(px, py, pz, fx * 1.6 + Math.cos(turn) * 2.4, 8 + random() * 4, fz * 1.6 + Math.sin(turn) * 2.4, 0.16 + random() * 0.1, 1.8, random() * 0.35)
    }
  }

  #crash(level: number, fx: number, fz: number) {
    const splash = this.#splash
    const random = this.#random
    const { body } = this
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1
      const reach = ((i >> 1) - 1.5) * 3.4
      const out = 2.9 - Math.abs((i >> 1) - 1.5) * 0.6
      splash.crown(body.x + fx * reach - fz * side * out, level, body.z + fz * reach + fx * side * out, 1.5 + random() * 0.8, 2 + random() * 1.6, 1 + random() * 0.4, random() * 0.2)
    }
    const drops = Math.round(40 * splash.share)
    for (let i = 0; i < drops; i++) {
      const side = i % 2 ? 1 : -1
      const reach = (random() * 1.7 - 0.7) * 6.4
      const out = 2.4 + random() * 6.6
      splash.drop(body.x + fx * reach - fz * side * 2, level + 0.1, body.z + fz * reach + fx * side * 2, -fz * side * out, 6 + random() ** 1.4 * 9, fx * side * out, 0.18 + random() ** 2 * 0.3, 2, random() * 0.2)
    }
    const puffs = Math.round(26 * splash.share)
    for (let i = 0; i < puffs; i++) {
      const side = i % 2 ? 1 : -1
      const reach = (random() * 1.7 - 0.7) * 6.4
      const out = 1.6 + random() * 5
      splash.puff(body.x + fx * reach - fz * side * 2, level + 0.3, body.z + fz * reach + fx * side * 2, -fz * side * out, 4.5 + random() * 9, fx * side * out, 1.3 + random() * 1.5, 1.2 + random() * 0.7, random() * 0.22)
    }
    for (let i = 0; i < 4; i++) splash.ring(body.x, level, body.z, 2.5 + i, 6 + i * 1.5, 1.8 + i * 0.4, i * 0.18)
  }
}
