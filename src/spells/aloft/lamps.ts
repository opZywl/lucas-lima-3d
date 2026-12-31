import { clamp, damp } from '../../happenings/ease.ts'
import type { Spot3 } from '../../happenings/reach.ts'
import type { Guest, Nest } from './flock.ts'

const GOLDEN = 2.39996
const HEAD = 4.8
const STIFF = 8.5
const CALM = 1.5
const ROOM = 5.6
const NOSE = 1.6
const AHEAD = 0.34
const DRAG = 0.7
const WAKE = 0.36
const LENS = 3.2
const DIM = 0.8
const BRIGHT = 1.9
const JUMP = 2.6
const TRIES = 14
const long = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

export type Floor = (x: number, y: number, z: number) => number
export type Free = (x: number, y: number, z: number, reach: number) => boolean

export class Lamp {
  readonly home: Spot3
  readonly at: Spot3
  readonly go: Spot3 = { x: 0, y: 0, z: 0 }
  readonly phase: number
  readonly sway: number
  readonly size: number
  readonly turn: number
  glow = DIM
  wait = 0
  age = 0

  constructor(n: number, home: Spot3, size: number) {
    this.home = home
    this.at = { ...home }
    this.phase = (n * 1.93) % (Math.PI * 2)
    this.sway = 0.42 + ((n * 0.37) % 1) * 0.3
    this.size = size * (0.84 + ((n * 0.71) % 1) * 0.36)
    this.turn = n * GOLDEN
  }
}

export class Lamps {
  readonly nest: Nest
  readonly count: number
  readonly all: Lamp[] = []
  time = 0
  #tried = 0
  readonly #apart: number
  readonly #size: number
  readonly #last: Spot3 = { x: 0, y: -900, z: 0 }

  constructor(nest: Nest, count: number) {
    this.nest = nest
    this.count = count
    this.#apart = Math.cbrt((Math.PI * nest.radius ** 2 * nest.height) / count) * 0.72
    this.#size = clamp(0.26 + this.#apart * 0.2, 0.5, 1.15)
  }

  get done() {
    return this.all.length >= this.count || this.#tried >= this.count * TRIES
  }

  near({ x, z }: Spot3) {
    return long(this.nest.x - x, 0, this.nest.z - z)
  }

  hang(tries: number, floor: Floor, free: Free) {
    const { nest, all } = this
    const top = nest.y + nest.height
    for (let i = 0; i < tries && !this.done; i++) {
      const n = this.#tried++
      const far = nest.radius * Math.sqrt((n * 0.618034) % 1)
      const x = nest.x + Math.sin(n * GOLDEN) * far
      const z = nest.z + Math.cos(n * GOLDEN) * far
      const low = Math.max(nest.y, floor(x, top, z) + HEAD)
      if (low > top) continue
      const y = low + (top - low) * ((n * 0.754878) % 1)
      const apart = this.#apart * (1 - (0.45 * n) / (this.count * TRIES))
      if (all.some(({ home }) => long(home.x - x, home.y - y, home.z - z) < apart) || !free(x, y, z, 0.7 + this.#size)) continue
      all.push(new Lamp(n, { x, y, z }, this.#size))
    }
  }

  blink({ x, z }: Spot3, reach: number) {
    for (const lamp of this.all) {
      const away = long(lamp.at.x - x, 0, lamp.at.z - z)
      if (away < reach) lamp.wait = 0.02 + away * 0.018
    }
  }

  jolt({ x, y, z }: Spot3, reach: number) {
    for (const lamp of this.all) this.#shove(lamp, x, y, z, reach, 9)
  }

  #shove({ at, go }: Lamp, x: number, y: number, z: number, reach: number, force: number) {
    const dx = at.x - x
    const dy = at.y - y
    const dz = at.z - z
    const gap = long(dx, dy, dz)
    if (gap >= reach) return 0
    const near = 1 - gap / reach
    const push = (force * near) / (gap || 1)
    go.x += dx * push
    go.y += Math.max(dy, 0) * push + force * near * 0.25
    go.z += dz * push
    return near
  }

  step(dt: number, guest: Guest, eye: Spot3) {
    this.time += dt
    const { time, all } = this
    const last = this.#last
    const fresh = dt > 0 && long(guest.x - last.x, guest.y - last.y, guest.z - last.z) < 6
    const vx = fresh ? (guest.x - last.x) / dt : 0
    const vz = fresh ? (guest.z - last.z) / dt : 0
    last.x = guest.x
    last.y = guest.y
    last.z = guest.z
    const calm = Math.exp(-CALM * dt)
    const pull = STIFF * dt
    for (const lamp of all) {
      const { home, at, go } = lamp
      const beat = time * lamp.sway + lamp.phase
      lamp.age += dt
      go.x = (go.x + (home.x + Math.sin(beat * 0.7) * 0.28 - at.x) * pull) * calm
      go.y = (go.y + (home.y + Math.sin(beat) * 0.55 - at.y) * pull) * calm
      go.z = (go.z + (home.z + Math.cos(beat * 0.6) * 0.28 - at.z) * pull) * calm
      const under = this.#shove(lamp, guest.x, guest.y + NOSE, guest.z, ROOM, 34 * dt)
      const next = this.#shove(lamp, guest.x + vx * AHEAD, guest.y + NOSE, guest.z + vz * AHEAD, ROOM, 26 * dt)
      this.#shove(lamp, eye.x, eye.y, eye.z, LENS, 40 * dt)
      if (under > WAKE) {
        go.x += vx * dt * DRAG
        go.z += vz * dt * DRAG
      }
      at.x += go.x * dt
      at.y += go.y * dt
      at.z += go.z * dt
      const goal = DIM + 0.1 * Math.sin(beat * 5.3) + (BRIGHT - DIM) * clamp(Math.max(under, next) * 2.2)
      lamp.glow = damp(lamp.glow, goal, goal > lamp.glow ? 9 : 1.4, dt)
      if (lamp.wait <= 0) continue
      lamp.wait -= dt
      if (lamp.wait > 0) continue
      go.y += JUMP
      lamp.glow = BRIGHT * 1.3
    }
  }
}
