import type { Watch } from '../crew/watch.ts'
import { clamp, mix } from '../maths.ts'
import type { Flock, Fugitive } from '../pact.ts'
import type { Vessel } from './fleet.ts'
import { Route } from './route.ts'
import type { Ship } from './ship.ts'

const UPSTREAM = 300
const OFFING = 430
const NEAREST = 270
const REST = 380
const AHEAD = 34
const UNSEEN = 300
const QUIT = 100
const TIME = 108
const PLACES = [{ back: 22, side: 6 }, { back: 36, side: -6 }, { back: 56, side: 0 }] as const

const SHIFTS = [0, 34, 68, -34, 102] as const
const BERTH = 20
const NARROW = { x: -556, z: 145, reach: 112, keep: 0.3 }

export type PursuitState = 'idle' | 'run' | 'over'

export interface PursuitEyes {
  sees(x: number, z: number, reach: number): boolean
  away(x: number, z: number): number
  meets(x: number, z: number, reach: number, later: number): boolean
}

interface Hound {
  readonly vessel: Vessel
  readonly watch: Watch
  readonly back: number
  readonly side: number
  out: boolean
}

export class Pursuit {
  readonly path: Route
  readonly hounds: Hound[]
  state: PursuitState = 'idle'
  runner: Fugitive | null = null
  escaped = false
  age = 0
  readonly head = { x: 0, y: 0, z: 0 }
  readonly spot = { x: 0, y: 0, z: 0 }
  readonly #eyes: PursuitEyes
  readonly #fix = { x: 0, z: 0, yaw: 0 }
  #pace = 9.5
  #along = 0
  #leave = 0

  constructor(points: readonly (readonly number[])[], crews: readonly { vessel: Vessel; watch: Watch }[], eyes: PursuitEyes) {
    this.path = new Route(points as [number, number][], false)
    this.#eyes = eyes
    this.hounds = crews.map(({ vessel, watch }, i) => ({ vessel, watch, back: PLACES[i].back, side: PLACES[i].side, out: false }))
  }

  get out() {
    let count = 0
    for (const { out } of this.hounds) if (out) count++
    return count
  }

  get free() {
    return this.state === 'idle' && this.hounds.every(({ vessel: { ship } }) => !ship.lent && ship.mode !== 'wreck' && (ship.mode === 'away' || this.#hidden(ship.x, ship.z)))
  }

  #hidden(x: number, z: number) {
    return this.#eyes.away(x, z) > UNSEEN || !this.#eyes.sees(x, z, 14)
  }

  nearest({ x, z }: { readonly x: number; readonly z: number }) {
    const near = this.path.near(x, z)
    const fix = this.path.at(near, this.#fix)
    this.spot.x = fix.x
    this.spot.z = fix.z
    return near
  }

  room({ half, beam }: Ship, x: number, z: number, yaw: number, later: number) {
    if (this.state === 'idle') return Infinity
    let least = Infinity
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    for (const { vessel: { ship } } of this.hounds) {
      if (!ship.lent && ship.mode !== 'wreck') continue
      const still = ship.mode === 'wreck'
      const at = still ? ship : this.path.at(ship.s + ship.speed * later, this.#fix)
      const off = still ? 0 : ship.side
      const dx = at.x + Math.cos(at.yaw) * off - x
      const dz = at.z - Math.sin(at.yaw) * off - z
      const sway = Math.abs(Math.sin(at.yaw - yaw))
      const run = Math.abs(Math.cos(at.yaw - yaw))
      const across = Math.abs(dx * c - dz * s) - beam - ship.beam * run - ship.half * sway
      const along = Math.abs(dx * s + dz * c) - half - ship.half * run - ship.beam * sway
      least = Math.min(least, across > 0 && along > 0 ? Math.hypot(across, along) : Math.max(across, along))
    }
    return least
  }

  open(flock: Flock | null, x: number, z: number) {
    if (!flock || !this.free) return false
    const { path } = this
    const fix = this.#fix
    const near = this.nearest({ x, z })
    if (Math.hypot(this.spot.x - x, this.spot.z - z) > NEAREST || near > path.length - REST) return false
    path.at(Math.max(70, near - UPSTREAM), fix)
    const start = this.#quiet(Math.max(70, near - (this.#eyes.sees(fix.x, fix.z, 30) ? OFFING : UPSTREAM)))
    const way: [number, number, number][] = []
    for (let s = start + AHEAD; s < path.length; s += 11) {
      path.at(s, fix)
      way.push([fix.x, 7.5 + Math.sin(s * 0.045) * 2.4, fix.z])
    }
    const end = way[way.length - 1]
    way.push([end[0] - 9, 17, end[2] - 12], [end[0] - 22, 26, end[2] - 26])
    const [fx, fy, fz] = way[0]
    const yaw = Math.atan2(-(way[1][0] - fx), -(way[1][2] - fz))
    const runner = flock.fugitive('brasa', { x: fx, y: fy, z: fz }, yaw)
    if (!runner) return false
    this.#pace = this.#paceOf(start)
    runner.lead(way, this.#pace)
    this.runner = runner
    this.escaped = false
    this.age = 0
    this.#along = start + AHEAD
    this.#leave = 0
    for (const hound of this.hounds) {
      const { ship } = hound.vessel
      hound.out = false
      hound.watch.back()
      hound.watch.mercy = true
      ship.lend(path, start + AHEAD - hound.back, hound.side, this.#pace, ship.kind === 'patrol' ? 1 : 0)
    }
    this.state = 'run'
    this.#aim()
    return true
  }

  #paceOf(start: number) {
    return clamp((this.path.length - start) / TIME, 7.6, 9.6)
  }

  #quiet(from: number) {
    const { path } = this
    const fix = this.#fix
    let best = from
    let least = Infinity
    for (const shift of SHIFTS) {
      const start = Math.max(66, from + shift)
      const pace = this.#paceOf(start)
      let meetings = 0
      for (let s = start; s < path.length; s += pace * 2) {
        path.at(s, fix)
        if (this.#eyes.meets(fix.x, fix.z, BERTH, (s - start) / pace)) meetings++
      }
      if (meetings >= least) continue
      least = meetings
      best = start
      if (!meetings) break
    }
    return best
  }

  step(dt: number) {
    if (this.state === 'idle') return
    this.age += dt
    if (this.state === 'run') this.#run()
    else this.#home(dt)
  }

  #run() {
    const { runner, path } = this
    if (!runner) return
    if (!runner.done) this.#along = Math.max(this.#along, path.near(runner.x, runner.z))
    let least = Infinity
    const tight = 1 - 0.4 * clamp(this.age / 95)
    for (const hound of this.hounds) {
      const { ship } = hound.vessel
      if (hound.out) continue
      const gap = this.#along - ship.s
      if (ship.mode !== 'sail' || !ship.lent || gap > QUIT) {
        hound.out = true
        if (ship.mode === 'sail') {
          ship.cruise = 2.4
          hound.watch.captain.force('fist', 5)
        }
        continue
      }
      ship.cruise = this.#pace * clamp(1 + (gap - hound.back * tight) * 0.022, 0.55, 1.55)
      ship.side = hound.side * mix(NARROW.keep, 1, clamp((Math.hypot(ship.x - NARROW.x, ship.z - NARROW.z) - NARROW.reach + 24) / 24))
      least = Math.min(least, gap)
    }
    runner.haste(least === Infinity ? 1.5 : clamp(1 + (24 * tight - least) * 0.03, 0.72, 1.7))
    this.#aim()
    if (least === Infinity) this.finish()
    else if (runner.done || this.#along > path.length - 12) {
      this.escaped = true
      this.finish()
    }
  }

  #aim() {
    const { head } = this
    let far = -1
    for (const { vessel, out } of this.hounds) {
      const { ship } = vessel
      if (out || ship.s < far) continue
      far = ship.s
      head.x = ship.x
      head.y = 4
      head.z = ship.z
    }
    if (far < 0) Object.assign(head, this.spot)
  }

  finish() {
    if (this.state !== 'run') return
    this.state = 'over'
    this.#leave = 0
    const { runner } = this
    if (runner && !runner.done) {
      runner.haste(1.8)
      runner.leave()
    }
    this.runner = null
    for (const { vessel, watch, out } of this.hounds) {
      watch.mercy = false
      if (out || vessel.ship.mode !== 'sail') continue
      vessel.ship.cruise = 3
      watch.captain.force('panic', 4)
    }
  }

  #home(dt: number) {
    this.#leave += dt
    let left = 0
    for (const { vessel } of this.hounds) {
      const { ship } = vessel
      if (!ship.lent || ship.mode !== 'sail') continue
      if (this.#leave > 5 && this.#hidden(ship.x, ship.z)) ship.vanish(6)
      else left++
    }
    if (!left && this.#leave > 5) this.state = 'idle'
  }
}
