import { clamp, damp, mix, smooth } from '../../happenings/ease.ts'
import type { Spot3 } from '../../happenings/reach.ts'

export type Mood = 'wing' | 'dive' | 'rest' | 'flee' | 'page' | 'hunt'
export type Habit = 'read' | 'nap' | 'strut'

export interface Nest extends Spot3 {
  radius: number
  height: number
}

export interface Seat extends Spot3 {
  yaw: number
  raised: boolean
  taken: boolean
}

export interface Guest extends Spot3 {
  pace: number
}

const TAU = Math.PI * 2
const LEAD = 3.6
const GRIP = 2.3
const APART = 2.1
const SHY = 4.2
const SCARE = 7.5
const CALM = 1.3
const LEAP = 1.1
const PAGE = 2.5
const LIFT = 1.7
const CHASE = 13
const SNAP = 0.85
const SINK = 1.3
const REST = [8, 11] as const
const WING = [7, 15] as const
const HABITS: readonly Habit[] = ['read', 'strut', 'nap']
const wrap = (angle: number) => angle - TAU * Math.round(angle / TAU)
const long = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

export class Bird {
  readonly at: Spot3 = { x: 0, y: 0, z: 0 }
  readonly go: Spot3 = { x: 0, y: 0, z: 0 }
  readonly from: Spot3 = { x: 0, y: 0, z: 0 }
  readonly push: Spot3 = { x: 0, y: 0, z: 0 }
  readonly reach: number
  readonly sway: number
  readonly phase: number
  readonly pace: number
  mood: Mood = 'wing'
  habit: Habit = 'read'
  seat: Seat | null = null
  age = 0
  span = 0
  wait = 0
  yaw = 0
  climb = 0
  bank = 0
  beat = 0
  effort = 0.5
  snap = 9
  walk = 0

  constructor(random: () => number) {
    this.reach = 0.82 + random() * 0.24
    this.sway = 0.18 + random() * 0.16
    this.phase = random() * TAU
    this.pace = 4 + random() * 1.5
    this.beat = random() * TAU
  }

  turn(mood: Mood, span = 0) {
    this.mood = mood
    this.age = 0
    this.span = span
  }

  leave() {
    if (this.seat) this.seat.taken = false
    this.seat = null
  }
}

export class Moth {
  readonly at: Spot3 = { x: 0, y: 0, z: 0 }
  readonly dodge: Spot3 = { x: 0, y: 0, z: 0 }
  yaw = 0
}

export class Flock {
  readonly nest: Nest
  readonly birds: Bird[]
  readonly seats: Seat[] = []
  readonly moth = new Moth()
  readonly way: number
  glade: Seat | null = null
  within = false
  time = 0
  readonly #random: () => number
  readonly #aim: Spot3 = { x: 0, y: 0, z: 0 }

  constructor(nest: Nest, count: number, way: number, random: () => number = Math.random) {
    this.nest = nest
    this.way = way
    this.#random = random
    this.birds = Array.from({ length: count }, () => new Bird(random))
    this.birds.forEach((bird, i) => {
      const angle = (i / count) * TAU + random() * 0.4
      const far = nest.radius * bird.reach
      bird.at.x = nest.x + Math.sin(angle) * far
      bird.at.z = nest.z + Math.cos(angle) * far
      bird.at.y = this.#level(bird)
      bird.go.x = Math.cos(angle) * way * bird.pace
      bird.go.z = -Math.sin(angle) * way * bird.pace
      bird.yaw = angle + (way * Math.PI) / 2
      bird.turn('wing', WING[0] * 0.3 + random() * WING[1])
    })
  }

  #level({ sway, phase }: Bird) {
    return this.nest.y + this.nest.height * (0.5 + 0.5 * Math.sin(this.time * sway + phase))
  }

  settle(seat: Seat) {
    this.seats.push(seat)
    if (!this.glade || (this.glade.raised && !seat.raised)) this.glade = seat
  }

  near({ x, z }: Spot3) {
    return long(this.nest.x - x, 0, this.nest.z - z)
  }

  invite(seat: Seat) {
    if (seat.taken) return false
    let best: Bird | null = null
    let gap = Infinity
    for (const bird of this.birds) {
      if (bird.mood !== 'wing' && bird.mood !== 'rest') continue
      const away = long(bird.at.x - seat.x, 0, bird.at.z - seat.z)
      if (away < gap) [best, gap] = [bird, away]
    }
    if (!best) return false
    this.#dive(best, seat, 'read')
    return true
  }

  shoo(seat: Seat, from: Spot3) {
    for (const bird of this.birds) if (bird.seat === seat) this.#flee(bird, from, 1)
  }

  scare(from: Spot3, reach: number) {
    let count = 0
    for (const bird of this.birds) {
      if (bird.mood === 'flee' || long(bird.at.x - from.x, bird.at.y - from.y, bird.at.z - from.z) > reach) continue
      this.#flee(bird, from, 1)
      count++
    }
    return count
  }

  honk({ x, z }: Spot3, reach: number) {
    let count = 0
    for (const bird of this.birds) {
      const away = long(bird.at.x - x, 0, bird.at.z - z)
      if (away > reach) continue
      const { seat } = bird
      bird.from.y = seat ? seat.y + LIFT : bird.at.y
      bird.wait = away * 0.012
      bird.leave()
      bird.turn('page', PAGE + bird.wait)
      count++
    }
    return count
  }

  #flee(bird: Bird, { x, z }: Spot3, force: number) {
    const { at, go } = bird
    const [dx, dz] = [at.x - x, at.z - z]
    const far = long(dx, 0, dz) || 1
    const aside = (this.#random() - 0.5) * 3
    go.x = (dx / far) * 4.2 * force + (dz / far) * aside
    go.z = (dz / far) * 4.2 * force - (dx / far) * aside
    go.y = 3.4 + 3.6 * force + this.#random()
    bird.leave()
    bird.turn('flee', LEAP + this.#random() * 0.3)
  }

  #dive(bird: Bird, seat: Seat, habit: Habit) {
    const { at, go, from, push } = bird
    bird.leave()
    Object.assign(from, at)
    Object.assign(push, go)
    seat.taken = true
    bird.seat = seat
    bird.habit = habit
    bird.turn('dive', clamp(0.9 + long(seat.x - at.x, seat.y - at.y, seat.z - at.z) * 0.17, 1.3, 4))
  }

  #choose(bird: Bird) {
    const { nest, way } = this
    const { at } = bird
    if (bird === this.birds[0] && this.glade && this.#random() < 0.55) return bird.turn('hunt', CHASE)
    const angle = Math.atan2(at.x - nest.x, at.z - nest.z)
    let best: Seat | null = null
    let least = 0.7
    for (const seat of this.seats) {
      if (seat.taken) continue
      const gap = Math.abs(wrap(Math.atan2(seat.x - nest.x, seat.z - nest.z) - angle - way * 0.35))
      if (gap < least || this.within) [best, least] = [seat, gap]
    }
    if (best) this.#dive(bird, best, best.raised ? (this.#random() < 0.5 ? 'nap' : 'read') : HABITS[Math.floor(this.#random() * HABITS.length)])
    else bird.span += 0.4
  }

  #steer(bird: Bird, { x, y, z }: Spot3, pace: number, grip: number, dt: number, guest: Guest) {
    const { at, go } = bird
    let wx = x - at.x
    let wy = y - at.y
    let wz = z - at.z
    const far = long(wx, wy, wz) || 1
    wx *= pace / far
    wy *= pace / far
    wz *= pace / far
    for (const other of this.birds) {
      if (other === bird || other.mood === 'rest') continue
      const dx = at.x - other.at.x
      const dy = at.y - other.at.y
      const dz = at.z - other.at.z
      const gap = long(dx, dy, dz)
      if (gap > APART || gap < 1e-3) continue
      const k = ((APART - gap) / gap) * 3
      wx += dx * k
      wy += dy * k
      wz += dz * k
    }
    const dx = at.x - guest.x
    const dy = at.y - guest.y - 1.2
    const dz = at.z - guest.z
    const gap = long(dx, dy, dz)
    if (gap < SHY) {
      const k = ((SHY - gap) / (gap || 1)) * 2.4
      wx += dx * k
      wy += Math.max(0, dy) * k + 1
      wz += dz * k
    }
    const share = 1 - Math.exp(-grip * dt)
    go.x += (wx - go.x) * share
    go.y += (wy - go.y) * share
    go.z += (wz - go.z) * share
    this.#drift(bird, dt)
  }

  #drift(bird: Bird, dt: number) {
    const { at, go } = bird
    at.x += go.x * dt
    at.y += go.y * dt
    at.z += go.z * dt
    const { nest } = this
    if (this.near(at) < nest.radius * 1.5) at.y = Math.min(at.y, nest.y + nest.height + 0.5)
    this.#face(bird, dt)
  }

  #face(bird: Bird, dt: number) {
    const { go } = bird
    const flat = long(go.x, 0, go.z)
    if (flat > 0.3) {
      const turn = wrap(Math.atan2(go.x, go.z) - bird.yaw)
      const step = turn * (1 - Math.exp(-9 * dt))
      bird.yaw += step
      bird.bank = damp(bird.bank, clamp((step / Math.max(dt, 1e-3)) * 0.4, -0.85, 0.85), 5, dt)
    } else bird.bank = damp(bird.bank, 0, 5, dt)
    bird.climb = damp(bird.climb, clamp(Math.atan2(go.y, Math.max(flat, 2.4)), -0.9, 1.1), 7, dt)
    bird.effort = damp(bird.effort, clamp(0.34 + go.y * 0.2, 0.08, 1), 5, dt)
  }

  #wing(bird: Bird, dt: number, guest: Guest) {
    const { nest, way } = this
    const { at } = bird
    if (bird.age > bird.span) return this.#choose(bird)
    const reach = nest.radius * bird.reach
    const angle = Math.atan2(at.x - nest.x, at.z - nest.z) + (way * LEAD) / reach
    const aim = this.#aim
    aim.x = nest.x + Math.sin(angle) * reach
    aim.y = this.#level(bird)
    aim.z = nest.z + Math.cos(angle) * reach
    this.#steer(bird, aim, bird.pace, GRIP, dt, guest)
  }

  #glide(bird: Bird, dt: number) {
    const { at, go, from, push, span } = bird
    const seat = bird.seat!
    const k = clamp(bird.age / span)
    const a = k * k
    const b = a * k
    const h1 = (b - 2 * a + k) * span
    const h2 = 3 * a - 2 * b
    const d1 = 3 * a - 4 * k + 1
    const d2 = (6 * k - 6 * a) / span
    at.x = mix(from.x, seat.x, h2) + push.x * h1
    at.y = mix(from.y, seat.y, h2) + push.y * h1 - SINK * (b - a) * span
    at.z = mix(from.z, seat.z, h2) + push.z * h1
    go.x = (seat.x - from.x) * d2 + push.x * d1
    go.y = (seat.y - from.y) * d2 + push.y * d1 - SINK * (3 * a - 2 * k)
    go.z = (seat.z - from.z) * d2 + push.z * d1
    this.#face(bird, dt)
    bird.effort = Math.max(bird.effort, smooth((k - 0.7) / 0.2))
    if (k < 1) return
    bird.walk = 0
    bird.turn('rest', REST[0] + this.#random() * REST[1])
  }

  #sit(bird: Bird, dt: number) {
    const { at } = bird
    const seat = bird.seat!
    at.x = seat.x
    at.y = seat.y
    at.z = seat.z
    if (bird.habit !== 'strut') bird.yaw += wrap(seat.yaw - bird.yaw) * (1 - Math.exp(-5 * dt))
    else {
      if (bird.age % 3.4 < 1.9) bird.walk += dt
      const round = bird.walk * 0.7
      at.x += Math.sin(round) * 0.8
      at.z += (Math.cos(round) - 1) * 0.8
      bird.yaw += wrap(round + Math.PI / 2 - bird.yaw) * (1 - Math.exp(-6 * dt))
    }
    bird.climb = damp(bird.climb, 0, 8, dt)
    bird.bank = damp(bird.bank, 0, 8, dt)
    bird.effort = damp(bird.effort, 0, 8, dt)
    if (bird.age > bird.span) this.#flee(bird, this.nest, 0.35)
  }

  #hold(bird: Bird, dt: number, guest: Guest) {
    const { at, go, from } = bird
    const calm = Math.exp(-6 * dt)
    go.x *= calm
    go.z *= calm
    go.y = (from.y - at.y) * 5
    at.x += go.x * dt
    at.y += go.y * dt
    at.z += go.z * dt
    bird.yaw += wrap(Math.atan2(guest.x - at.x, guest.z - at.z) - bird.yaw) * (1 - Math.exp(-9 * dt))
    bird.effort = damp(bird.effort, 0.3, 5, dt)
    if (bird.age > bird.span) bird.turn('wing', WING[0] + this.#random() * WING[1])
  }

  #hunt(bird: Bird, dt: number, guest: Guest) {
    const { at: prey, dodge } = this.moth
    const { at } = bird
    this.#steer(bird, prey, 4.4, 3.4, dt, guest)
    const gap = long(prey.x - at.x, prey.y - at.y, prey.z - at.z)
    if (gap < SNAP && bird.snap > 1.2) {
      bird.snap = 0
      const angle = this.#random() * TAU
      dodge.x += Math.sin(angle) * 1.9
      dodge.z += Math.cos(angle) * 1.9
      dodge.y += 0.9
    }
    if (bird.age > bird.span) bird.turn('wing', WING[0] + this.#random() * WING[1])
  }

  #flutter(dt: number) {
    const { glade, moth, time } = this
    if (!glade) return
    const { at, dodge } = moth
    const x = at.x
    const z = at.z
    const calm = Math.exp(-0.9 * dt)
    dodge.x *= calm
    dodge.y *= calm
    dodge.z *= calm
    at.x = glade.x + Math.sin(time * 0.83) * 2.1 + Math.sin(time * 2.3) * 0.5 + dodge.x
    at.y = glade.y + 1.9 + Math.sin(time * 1.37) * 0.6 + Math.sin(time * 4.1) * 0.18 + dodge.y
    at.z = glade.z + Math.cos(time * 0.61) * 2.1 + Math.cos(time * 2.9) * 0.4 + dodge.z
    moth.yaw += wrap(Math.atan2(at.x - x, at.z - z) - moth.yaw) * (1 - Math.exp(-8 * dt))
  }

  step(dt: number, guest: Guest) {
    this.time += dt
    this.#flutter(dt)
    let startled = 0
    for (const bird of this.birds) {
      const { mood, at } = bird
      bird.age += dt
      bird.snap += dt
      bird.beat += dt * (6 + bird.effort * 9)
      if (mood !== 'flee' && mood !== 'page' && mood !== 'wing' && guest.pace > CALM && long(at.x - guest.x, at.y - guest.y, at.z - guest.z) < SCARE + guest.pace * 0.35) {
        this.#flee(bird, guest, 1)
        startled++
      }
      if (bird.mood === 'wing') this.#wing(bird, dt, guest)
      else if (bird.mood === 'dive') this.#glide(bird, dt)
      else if (bird.mood === 'rest') this.#sit(bird, dt)
      else if (bird.mood === 'page') this.#hold(bird, dt, guest)
      else if (bird.mood === 'hunt') this.#hunt(bird, dt, guest)
      else {
        const calm = Math.exp(-1.2 * dt)
        bird.go.x *= calm
        bird.go.y *= calm
        bird.go.z *= calm
        this.#drift(bird, dt)
        if (bird.age > bird.span) bird.turn('wing', WING[0] + this.#random() * WING[1])
      }
    }
    return startled
  }
}
