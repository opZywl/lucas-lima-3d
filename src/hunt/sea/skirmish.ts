import type { Watch } from '../crew/watch.ts'
import { clamp, ease, mix, type Random } from '../maths.ts'
import type { Flock, Fugitive } from '../pact.ts'
import type { Vessel } from './fleet.ts'
import type { View } from './raids.ts'

const FIRST = [8, 20] as const
const NEXT = [55, 95] as const
const AGAIN = 6
const CLOSE = 45
const FAR = 270
const AHEAD = 44
const DIVE = 5.5
const RUN = 250
const STEP = 9
const SPEED = 15
const HUNTING = 10.4
const GAP = 15
const LONGEST = 44
const LOW = 6.4

export interface Pair {
  readonly hound: Vessel
  readonly leader: Vessel
  readonly watch: Watch
}

export class Skirmish {
  now: Pair | null = null
  runner: Fugitive | null = null
  count = 0
  age = 0
  wait: number
  readonly #pairs: readonly Pair[]
  readonly #random: Random
  readonly #floor: (x: number, z: number) => number
  readonly #fix = { x: 0, z: 0, yaw: 0 }
  #cruise = 0
  #lost = false

  constructor(pairs: readonly Pair[], floor: (x: number, z: number) => number, random: Random) {
    this.#pairs = pairs
    this.#floor = floor
    this.#random = random
    this.wait = FIRST[0] + random() * (FIRST[1] - FIRST[0])
  }

  get on() {
    return this.now !== null
  }

  step(dt: number, flock: Flock | null, busy: boolean, view: View) {
    if (this.now) {
      this.#run(this.now, dt, busy, view)
      return
    }
    if (busy || !flock) return
    const pair = this.#pick(view)
    if (!pair) return
    this.wait -= dt
    if (this.wait > 0) return
    this.wait = AGAIN
    this.#open(pair, flock, view)
  }

  #pick({ x, z }: View) {
    let best: Pair | null = null
    let most = FAR
    for (const pair of this.#pairs) {
      const { ship } = pair.hound
      const head = pair.leader.ship
      if (ship.mode !== 'sail' || head.mode !== 'sail' || ship.lent || head.lent || ship.route !== head.route) continue
      const away = Math.hypot(head.x - x, head.z - z)
      if (away < CLOSE || away >= most) continue
      most = away
      best = pair
    }
    return best
  }

  #open(pair: Pair, flock: Flock, { x, z, fx, fz }: View) {
    const { ship } = pair.leader
    const fix = this.#fix
    const { route } = ship
    const start = ship.s + AHEAD + ship.speed * DIVE
    route.at(start, fix)
    const long = Math.hypot(fx, fz) || 1
    const from = { x: x - (fx / long) * 42, y: 0, z: z - (fz / long) * 42 }
    from.y = Math.max(27, this.#floor(from.x, from.z) + 24)
    const yaw = Math.atan2(-(fix.x - from.x), -(fix.z - from.z))
    const runner = flock.fugitive('brasa', from, yaw)
    if (!runner) return
    const way: [number, number, number][] = []
    for (let i = 0; i < 6; i++) {
      const t = i / 6
      way.push([mix(from.x, fix.x, t), mix(from.y, LOW, ease(t * 1.15)), mix(from.z, fix.z, t)])
    }
    const turn = this.#random() * 6
    for (let s = 0; s <= RUN; s += STEP) {
      route.at(start + s, fix)
      const wide = Math.sin(s * 0.075 + turn) * 3.4
      way.push([fix.x + Math.cos(fix.yaw) * wide, LOW + Math.sin(s * 0.055 + turn) * 2.1, fix.z - Math.sin(fix.yaw) * wide])
    }
    const [ex, , ez] = way[way.length - 1]
    const out = Math.hypot(ex, ez) || 1
    for (let i = 1; i <= 4; i++) way.push([ex - Math.sin(fix.yaw) * 14 * i + (ex / out) * i * i * 3, LOW + 8 * i + i * i * 1.6, ez - Math.cos(fix.yaw) * 14 * i + (ez / out) * i * i * 3])
    runner.lead(way, SPEED)
    this.runner = runner
    this.now = pair
    this.age = 0
    this.count++
    this.#lost = false
    this.#cruise = pair.hound.ship.cruise
  }

  #run(pair: Pair, dt: number, busy: boolean, { x, z }: View) {
    const { ship } = pair.hound
    const runner = this.runner!
    this.age += dt
    const away = Math.hypot(ship.x - x, ship.z - z)
    if (ship.mode !== 'sail' || ship.lent || runner.done || busy || this.age > LONGEST || away > FAR * 1.7 || runner.y > 24 && this.age > DIVE * 2.4) {
      this.#close(pair)
      return
    }
    const { route } = ship
    const near = Math.hypot(runner.x - ship.x, runner.z - ship.z)
    if (runner.y > 15 && near > 120) return
    if (!this.#lost) {
      this.#lost = true
      ship.leader = null
      ship.eager = true
      ship.cruise = HUNTING
      pair.watch.captain.force('shout', 3)
      pair.watch.grumble(1)
    }
    const gap = (((route.near(runner.x, runner.z) - ship.s) % route.length) + route.length) % route.length
    const lead = gap > route.length * 0.5 ? gap - route.length : gap
    runner.haste(clamp(1 + (GAP - lead) * 0.032, 0.5, 1.6))
  }

  #close(pair: Pair) {
    const { ship } = pair.hound
    const runner = this.runner
    if (runner && !runner.done) {
      runner.haste(1.7)
      runner.leave()
    }
    if (!ship.lent) {
      ship.leader = pair.leader.ship
      ship.eager = false
      if (ship.mode === 'sail') {
        ship.cruise = this.#cruise
        pair.watch.captain.force('fist', 4.5)
      }
    }
    this.now = null
    this.runner = null
    this.wait = NEXT[0] + this.#random() * (NEXT[1] - NEXT[0])
  }

  stop() {
    if (this.now) this.#close(this.now)
  }
}
