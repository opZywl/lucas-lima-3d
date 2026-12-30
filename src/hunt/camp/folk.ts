import type { Act } from '../crew/acts.ts'
import type { Crew, Hand, Role } from '../crew/hand.ts'
import { TAU, clamp, facing, mix, settle, wrap, type Mover, type Random } from '../maths.ts'
import type { Captive, Flock } from '../pact.ts'
import type { Fx } from '../show/fx.ts'

export type Mode = 'work' | 'chase' | 'flee' | 'hop' | 'down' | 'up' | 'truce' | 'stand'

const WALK = 4.4
const RUN = 6.2
const SCARE = 9
const HOP = 3.1
const DOWN = 1.25
const UP = 0.8
const PULL = 13
const RING = 7.6
const HIDE = 5
const CUB = 1.15
const PEEK = 4.7
const ELBOW = 1.15

export interface Circle {
  readonly x: number
  readonly z: number
  readonly r: number
}

export interface Folk {
  readonly hand: Hand
  readonly home: { x: number; z: number; yaw: number }
  readonly first: Mode
  act: Act
  gait: Act
  quick: number
  stop: number
  eye: { readonly x: number; readonly y: number; readonly z: number } | null
  mode: Mode
  clock: number
  stumble: number
  vx: number
  vy: number
  vz: number
}

export interface Yard {
  readonly x: number
  readonly z: number
  readonly radius: number
  readonly posts: Circle[]
  ground(x: number, z: number): number
}

export class Crowdlet {
  readonly folk: Folk[] = []
  readonly catchers: Folk[] = []
  cub: Captive | null = null
  hiding = 0
  saved = 0
  truce = false
  readonly spot = { x: 0, y: 0, z: 0 }
  readonly #crew: Crew
  readonly #fx: Fx
  readonly #random: Random
  readonly #yard: Yard
  readonly #freed: (x: number, y: number, z: number) => void
  #flock: Flock | null = null
  #turn = 0
  #seed = 501
  #yaw = 0
  #wait = 0

  constructor(crew: Crew, fx: Fx, random: Random, yard: Yard, freed: (x: number, y: number, z: number) => void) {
    this.#crew = crew
    this.#fx = fx
    this.#random = random
    this.#yard = yard
    this.#freed = freed
  }

  add(role: Role, x: number, z: number, yaw: number, mode: Mode, gear?: readonly string[]) {
    const hand = this.#crew.hire(role, null, gear)
    const one: Folk = { hand, home: { x, z, yaw }, first: mode, act: role === 'cook' ? 'stir' : 'idle', gait: 'run', quick: WALK, stop: 0.5, eye: null, mode, clock: 0, stumble: 4 + this.#random() * 6, vx: 0, vy: 0, vz: 0 }
    hand.x = x
    hand.z = z
    hand.y = this.#yard.ground(x, z)
    hand.yaw = yaw
    this.folk.push(one)
    if (mode === 'chase') this.catchers.push(one)
    return one
  }

  meet(flock: Flock) {
    this.#flock = flock
  }

  reset() {
    this.truce = false
    for (const one of this.folk) {
      const { hand, home } = one
      hand.x = home.x
      hand.z = home.z
      hand.y = this.#yard.ground(home.x, home.z)
      hand.yaw = home.yaw
      hand.stay = 'land'
      hand.locked = null
      one.mode = one.first
      one.clock = 0
    }
    this.cub?.dispose()
    this.cub = null
    this.hiding = 0
    this.#wait = 0
  }

  sleep() {
    this.cub?.dispose()
    this.cub = null
    this.#wait = 0
  }

  #go(one: Folk, mode: Mode) {
    one.mode = mode
    one.clock = 0
  }

  hop(one: Folk, vx: number, vy: number, vz: number) {
    this.#go(one, 'hop')
    one.vx = vx
    one.vy = vy
    one.vz = vz
    one.hand.locked = null
    one.hand.play('jump')
    this.#fx.sound('leap', one.hand.x, one.hand.y, one.hand.z, 0.5, 1.2 + this.#random() * 0.5, 16)
  }

  fall(one: Folk) {
    if (one.mode === 'hop' || one.mode === 'down') return
    const { hand } = one
    this.#go(one, 'down')
    hand.locked = null
    hand.play('trip')
    this.#fx.sound('snow', hand.x, hand.y, hand.z, 0.6, 1.2, 12)
    this.#fx.grumble(hand.x, hand.y + 1, hand.z, 0.7)
  }

  raise(one: Folk) {
    if (one.mode === 'hop' || one.mode === 'down') return
    this.#go(one, 'up')
    one.hand.play('rise')
  }

  step(dt: number, time: number, car: Mover & { readonly speed: number }) {
    this.#lead(dt, time, car)
    for (const one of this.folk) this.#move(one, dt, time, car)
  }

  #lead(dt: number, time: number, car: Mover & { readonly speed: number }) {
    const { spot } = this
    const yard = this.#yard
    this.#wait -= dt
    if (!this.cub) {
      if (this.truce || this.#wait > 0 || !this.#flock) return
      this.cub = this.#flock.captive('cub', this.#seed++)
      this.#wait = 6
      if (!this.cub) return
      this.#turn = this.#random() * TAU
      spot.x = yard.x + Math.cos(this.#turn) * RING
      spot.z = yard.z + Math.sin(this.#turn) * RING
      this.hiding = 0
    }
    const inside = Math.hypot(car.x - yard.x, car.z - yard.z) < yard.radius + 2
    let gx: number
    let gz: number
    let quick = 5.6
    if (inside && car.speed < 7) {
      let mx = 0
      let mz = 0
      for (const { hand } of this.catchers) {
        mx += hand.x / this.catchers.length
        mz += hand.z / this.catchers.length
      }
      const dx = car.x - mx
      const dz = car.z - mz
      const away = Math.hypot(dx, dz) || 1
      gx = car.x + (dx / away) * 2.9
      gz = car.z + (dz / away) * 2.9
      quick = 8.5
      if (Math.hypot(gx - spot.x, gz - spot.z) < 1.4) this.hiding += dt
    } else {
      this.hiding = Math.max(0, this.hiding - dt)
      this.#turn += (5.6 / RING) * dt
      gx = yard.x + Math.cos(this.#turn) * (RING + Math.sin(time * 0.9) * 1.1)
      gz = yard.z + Math.sin(this.#turn) * (RING + Math.sin(time * 0.9) * 1.1)
    }
    const dx = gx - spot.x
    const dz = gz - spot.z
    const away = Math.hypot(dx, dz)
    const run = Math.min(quick, away * 4)
    if (away > 0.05) {
      spot.x += (dx / away) * run * dt
      spot.z += (dz / away) * run * dt
    }
    this.#clear(spot, 0.9)
    const still = this.hiding > 0.1
    const wish = still && this.catchers.length ? facing(this.catchers[0].hand.x - spot.x, this.catchers[0].hand.z - spot.z) : facing(dx, dz)
    this.#yaw = wrap(this.#yaw + wrap(wish - this.#yaw) * settle(9, dt))
    const bounce = Math.abs(Math.sin(time * 10.5)) * 0.42 * clamp(run / 4)
    spot.y = yard.ground(spot.x, spot.z) + bounce
    this.cub.mood(still ? 0.55 : 0.9, still ? 0 : 0.25)
    this.cub.place(spot.x, spot.y, spot.z, this.#yaw, CUB)
    if (this.#random() < dt * 5 && !still) this.#fx.puff('steam', spot.x, spot.y - bounce + 0.15, spot.z, 0.4, 0.5, 0, 0.7, 0)
    if (this.hiding > HIDE) this.free()
  }

  free() {
    if (!this.cub) return
    const { spot } = this
    this.cub.release((this.#random() - 0.5) * 3, 8, (this.#random() - 0.5) * 3)
    this.cub = null
    this.hiding = 0
    this.saved++
    this.#wait = 75
    this.#fx.pop(spot.x, spot.y + 1, spot.z, 1.8)
    this.#fx.stars(spot.x, spot.y + 1.4, spot.z, 8, 5)
    this.#freed(spot.x, spot.y, spot.z)
    for (const one of this.catchers) one.hand.force('fist', 2.5)
  }

  #clear(at: { x: number; z: number }, own: number) {
    for (const post of this.#yard.posts) {
      const dx = at.x - post.x
      const dz = at.z - post.z
      const away = Math.hypot(dx, dz) || 1
      const room = post.r + own
      if (away >= room) continue
      at.x = post.x + (dx / away) * room
      at.z = post.z + (dz / away) * room
    }
  }

  #apart(one: Folk) {
    const { hand } = one
    for (const { hand: other, mode } of this.folk) {
      if (other === hand || mode === 'hop') continue
      const dx = hand.x - other.x
      const dz = hand.z - other.z
      const away = Math.hypot(dx, dz)
      if (away >= ELBOW) continue
      const push = (ELBOW - away) * 0.5
      hand.x += (away > 0.01 ? dx / away : Math.cos(hand.phase)) * push
      hand.z += (away > 0.01 ? dz / away : Math.sin(hand.phase)) * push
    }
  }

  #move(one: Folk, dt: number, time: number, car: Mover & { readonly speed: number }) {
    const { hand } = one
    const yard = this.#yard
    one.clock += dt
    if (one.mode === 'hop') {
      one.vy -= PULL * dt
      hand.x += one.vx * dt
      hand.y += one.vy * dt
      hand.z += one.vz * dt
      hand.yaw = wrap(hand.yaw + wrap(facing(one.vx, one.vz) - hand.yaw) * settle(8, dt))
      const floor = yard.ground(hand.x, hand.z)
      if (hand.y > floor || one.vy > 0) return
      hand.y = floor
      this.#go(one, 'down')
      hand.play('trip')
      for (let i = 0; i < 4; i++) this.#fx.puff('steam', hand.x + Math.cos(i * 1.6) * 0.5, floor + 0.2, hand.z + Math.sin(i * 1.6) * 0.5, 0.5, 0.6, Math.cos(i * 1.6) * 1.5, 0.8, Math.sin(i * 1.6) * 1.5)
      this.#fx.sound('snow', hand.x, floor, hand.z, 0.7, 1.1, 14)
      this.#fx.grumble(hand.x, floor + 1, hand.z, 0.6)
      return
    }
    if (one.mode === 'stand') return
    hand.y = mix(hand.y, yard.ground(hand.x, hand.z), settle(18, dt))
    if (one.mode === 'down') {
      if (one.clock < DOWN) return
      this.#go(one, 'up')
      hand.play('rise')
      return
    }
    if (one.mode === 'up') {
      if (one.clock < UP) return
      this.#go(one, this.truce ? 'truce' : one.first === 'stand' ? 'work' : one.first)
    }
    const dx = hand.x - car.x
    const dz = hand.z - car.z
    const away = Math.hypot(dx, dz) || 1
    const level = Math.abs(car.y - hand.y) < 4
    if (level && car.speed > 3.5 && away < HOP) {
      const side = Math.sign(car.vx * dz - car.vz * dx) || 1
      const v = car.speed || 1
      this.hop(one, (-car.vz / v) * side * 4.6 + car.vx * 0.12, 5.4 + this.#random(), (car.vx / v) * side * 4.6 + car.vz * 0.12)
      return
    }
    const scared = level && car.speed > 5 && away < SCARE + car.speed * 0.4
    if (scared) one.mode = 'flee'
    else if (one.mode === 'flee' && one.clock > 1.2) one.mode = this.truce ? 'truce' : one.first === 'stand' ? 'work' : one.first
    let gx = one.home.x
    let gz = one.home.z
    let { quick, stop } = one
    if (one.mode === 'flee') {
      if (scared) one.clock = 0
      const side = Math.sign(car.vx * dz - car.vz * dx) || 1
      const v = car.speed || 1
      gx = hand.x + (dx / away) * 3 + (-car.vz / v) * side * 5
      gz = hand.z + (dz / away) * 3 + (car.vx / v) * side * 5
      quick = RUN
    } else if (one.mode === 'chase') {
      const i = this.catchers.indexOf(one)
      if (this.cub) {
        const shy = this.hiding > 0.1
        const sx = hand.x - this.spot.x
        const sz = hand.z - this.spot.z
        const gap = Math.hypot(sx, sz) || 1
        stop = 1.5 + i * 1.3
        gx = this.spot.x + (sx / gap) * stop
        gz = this.spot.z + (sz / gap) * stop
        if (shy) {
          const round = Math.atan2(car.z - this.spot.z, car.x - this.spot.x) + (i ? 1 : -1) * (0.95 + Math.sin(time * 0.75 + i * 2.2) * 0.42)
          gx = car.x + Math.cos(round) * PEEK
          gz = car.z + Math.sin(round) * PEEK
        }
        quick = shy ? 3.4 : 5 - i * 0.25 + clamp((gap - 5) / 6) * 1.6
        stop = 0.4
        one.stumble -= dt
        if (!shy && one.stumble < 0 && gap < 7) {
          one.stumble = 6 + this.#random() * 8
          this.fall(one)
          return
        }
      }
    } else if (one.mode === 'truce') stop = 0.8
    const rx = gx - hand.x
    const rz = gz - hand.z
    const far = Math.hypot(rx, rz)
    let pace = 0
    if (far > stop) {
      pace = Math.min(quick, far * 3)
      hand.yaw = wrap(hand.yaw + wrap(facing(rx, rz) - hand.yaw) * settle(9, dt))
      hand.x -= Math.sin(hand.yaw) * pace * dt
      hand.z -= Math.cos(hand.yaw) * pace * dt
    }
    const ox = hand.x - yard.x
    const oz = hand.z - yard.z
    const out = Math.hypot(ox, oz)
    if (out > yard.radius - 1.6) {
      hand.x = yard.x + (ox / out) * (yard.radius - 1.6)
      hand.z = yard.z + (oz / out) * (yard.radius - 1.6)
    }
    this.#clear(hand, 0.35)
    this.#apart(one)
    hand.pace = mix(hand.pace, pace, settle(8, dt))
    if (hand.pace > 0.8) hand.play(one.mode === 'chase' && this.cub ? 'chase' : one.mode === 'flee' ? 'run' : one.gait)
    else if (one.mode === 'truce') {
      hand.play('surrender')
      hand.yaw = wrap(hand.yaw + wrap(facing(car.x - hand.x, car.z - hand.z) - hand.yaw) * settle(4, dt))
    } else if (one.mode === 'chase') {
      const look = this.cub ? this.spot : car
      hand.play(!this.cub ? 'idle' : this.hiding > 0.1 && Math.sin(time * 0.9 + hand.phase) > -0.35 ? 'watch' : 'fist')
      hand.yaw = wrap(hand.yaw + wrap(facing(look.x - hand.x, look.z - hand.z) - hand.yaw) * settle(5, dt))
    } else if (far <= stop) {
      hand.play(one.act)
      hand.yaw = wrap(hand.yaw + wrap(one.home.yaw - hand.yaw) * settle(5, dt))
    }
    const { eye } = one
    if (!eye) {
      hand.look = Math.sin(time * 0.7 + hand.phase) * 0.3
      return
    }
    const ex = eye.x - hand.x
    const ez = eye.z - hand.z
    const rest = settle(6, dt)
    hand.look = mix(hand.look, clamp(wrap(facing(ex, ez) - hand.yaw), -1.1, 1.1), rest)
    hand.lift = mix(hand.lift, clamp(Math.atan2(eye.y - hand.y - 1.5, Math.hypot(ex, ez)), -0.5, 0.7), rest)
  }
}
