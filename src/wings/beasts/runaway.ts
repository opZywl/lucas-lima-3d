import type { Captive, Fugitive, Spot } from '../../hunt/pact.ts'
import { TAU, clamp, damp, ease, lerp, seeded, wrapAngle } from '../math.ts'
import { Route } from '../sky/route.ts'
import { BRASA_BONES } from './brasa.ts'
import { DRAGON_BONES, small, type Small } from './cub.ts'
import { CROUCH } from './limber.ts'
import type { Limber } from './limber.ts'
import type { Realm } from './realm.ts'
import { Snare } from './snare.ts'

type RunawayAct = 'caged' | 'burst' | 'joy' | 'home' | 'flee' | 'snared' | 'rise' | 'part' | 'gone'
type Whim = 'cower' | 'watch' | 'plead' | 'bite' | 'flap' | 'turn'

export const NEST = { x: -606, y: 48, z: -40 }
const LONG = 4.05
const ASLEEP = 340
const RING = { ahead: 11.5, radius: 7.4, up: 3.7, rate: 1.95 }
const HIGH = 15

const goal = [0, 0, 0]
const next = [0, 0, 0]

export class Runaway implements Captive, Fugitive {
  readonly kin: Small
  readonly body: Limber
  readonly snare: Snare
  readonly random: () => number
  act: RunawayAct
  clock = 0
  fade = 1
  done = false
  #realm: Realm
  #base: number
  #scale = 1
  #fear = 0.65
  #struggle = 0.25
  #x = 0
  #y = -1e4
  #z = 0
  #yaw = 0
  #turn = 0
  #facing = 0
  #shift = 0
  #whim: Whim = 'cower'
  #spell = 0
  #lasts = 1
  #bitten = false
  #voice: number
  #way = 1
  #angle = 0
  #swung = 0
  #span = 12
  #up = 4
  #hx = 0
  #hz = -1
  #sung = 0
  #route: Route | null = null
  #along = 0
  #pace = 15
  #haste = 1
  #hurry = 1
  #jag = 0
  #jagUp = 0
  #jagWait = 0
  #back = 0
  #backWait = 1.4
  #wary = 0
  #by = { x: 0, y: 0, z: 0 }
  #drip = 0

  constructor(realm: Realm, kin: Small, seed: number, act: 'caged' | 'flee') {
    this.#realm = realm
    this.kin = kin
    this.random = seeded(seed * 3571 + 7)
    const pick = Math.abs(Math.floor(seed)) % 97
    this.body = small(kin, realm.field, { cub: realm.stage.bones('dragon', DRAGON_BONES), brasa: realm.stage.bones('brasa', BRASA_BONES) }, pick)
    this.body.extra.reach = 460
    this.body.extra.close = 0.5
    this.body.flyer.rovers = realm.rovers
    this.#base = this.body.size * (0.92 + this.random() * 0.2)
    this.snare = new Snare(realm, this.#base * 1.75)
    this.#voice = 0.92 + this.random() * 0.4
    this.act = act
    if (act === 'caged') {
      this.body.settle(1)
      this.body.stand(1)
      this.#facing = this.#turn = (this.random() - 0.5) * 3
      this.#lasts = this.random() * 1.5
    } else {
      this.fade = 0
      this.body.settle(0)
    }
  }

  get x() {
    return this.body.flyer.spot[0]
  }

  get y() {
    return this.body.flyer.spot[1]
  }

  get z() {
    return this.body.flyer.spot[2]
  }

  get vx() {
    return this.body.flyer.velocity[0]
  }

  get vy() {
    return this.body.flyer.velocity[1]
  }

  get vz() {
    return this.body.flyer.velocity[2]
  }

  get size() {
    return this.#base * LONG
  }

  get gone() {
    return this.act === 'gone'
  }

  get free() {
    return this.act === 'flee' && !this.done
  }

  #enter(act: RunawayAct) {
    this.act = act
    this.clock = 0
    this.body.flyer.trusted = false
    this.body.flyer.haste = 1
  }

  #sing(strength: number, bright = 1) {
    const { spot } = this.body.flyer
    this.body.chirp = Math.max(this.body.chirp, strength)
    this.#realm.sound('bird', spot[0], spot[1], spot[2], 0.62 * strength, this.#voice * bright, 15)
  }

  place(x: number, y: number, z: number, yaw: number, scale = 1) {
    if (this.act !== 'caged') return
    this.#x = x
    this.#y = y
    this.#z = z
    this.#yaw = yaw
    this.#scale = scale
  }

  mood(fear: number, struggle: number) {
    this.#fear = clamp(fear, 0, 1)
    this.#struggle = clamp(struggle, 0, 1)
  }

  release(vx: number, vy: number, vz: number) {
    if (this.act !== 'caged') return
    const { flyer } = this.body
    this.#stand(1e-3)
    flyer.velocity[0] = vx
    flyer.velocity[1] = Math.max(vy, 5.5)
    flyer.velocity[2] = vz
    this.#way = this.random() < 0.5 ? -1 : 1
    this.#enter('burst')
    this.#sing(1, 1.15)
    this.#realm.tell(this.kin, 'freed', flyer.spot[0], flyer.spot[1], flyer.spot[2])
  }

  dispose() {
    this.act = 'gone'
    this.done = true
  }

  lead(route: readonly (readonly [number, number, number])[], speed: number) {
    if (route.length < 2) return
    const { flyer } = this.body
    const { spot } = flyer
    this.#route = new Route(route, false, 3)
    this.#along = this.#route.near(spot[0], spot[1], spot[2])
    this.#pace = clamp(speed, 6, 27)
  }

  haste(factor: number) {
    this.#haste = clamp(factor, 0.4, 2)
  }

  leave() {
    if (this.act === 'flee' || this.act === 'rise') {
      this.done = true
      this.#enter('part')
    }
  }

  start(from: Spot, yaw: number) {
    const { flyer } = this.body
    flyer.place(from.x, from.y, from.z, yaw)
    flyer.speed = 13
    flyer.velocity[0] = -Math.sin(yaw) * 13
    flyer.velocity[2] = -Math.cos(yaw) * 13
  }

  threatened(by: Spot) {
    if (!this.free || this.#wary > 0) return
    const { flyer } = this.body
    const { spot, yaw } = flyer
    this.#wary = 1.7
    this.#by.x = by.x
    this.#by.y = by.y
    this.#by.z = by.z
    const side = (by.x - spot[0]) * Math.cos(yaw) - (by.z - spot[2]) * Math.sin(yaw)
    this.#jag = side > 0 ? -1.5 : 1.5
    this.#jagUp = by.y < spot[1] ? 1.4 : -0.2
    this.#jagWait = 1.1
    this.#sing(1, 1.2)
    if (!flyer.trusted && spot[1] > this.#realm.field.floor(spot[0], spot[2]) + 2.6) flyer.perform('roll', side > 0 ? 1 : -1)
    this.#realm.tell(this.kin, 'dodge', spot[0], spot[1], spot[2])
  }

  netted(seconds: number) {
    if (!this.free) return
    const { flyer } = this.body
    this.#enter('snared')
    this.snare.hold(flyer, seconds, this.#way)
    this.#sing(1, 0.8)
    this.#realm.tell(this.kin, 'netted', flyer.spot[0], flyer.spot[1], flyer.spot[2])
  }

  #fidget(gap: number) {
    const dice = this.random()
    const fight = this.#struggle
    const hope = gap < 50 ? (1 - this.#fear * 0.7) * (gap < 20 ? 1 : 0.6) : 0
    this.#spell = 0
    this.#bitten = false
    if (dice < fight * 0.5) this.#whim = 'bite'
    else if (dice < fight * 0.72) this.#whim = 'flap'
    else if (this.random() < hope) this.#whim = this.random() < 0.5 ? 'plead' : 'watch'
    else this.#whim = this.random() < 0.3 ? 'turn' : 'cower'
    this.#lasts = { cower: 1.6 + this.random() * 2.4, watch: 1.4 + this.random() * 1.8, plead: 1.8, bite: 1.5, flap: 1.1 + this.random() * 0.6, turn: 1.3 }[this.#whim]
    if (this.#whim === 'turn') this.#facing = wrapAngle(this.#facing + (this.random() < 0.5 ? -1 : 1) * (0.9 + this.random() * 1.4))
    if (this.#whim === 'plead' && gap < 60) this.#sing(0.8, 1.15)
  }

  #pen(dt: number) {
    const { body } = this
    const { flyer, wish } = body
    const { car } = this.#realm.ctx
    const { position } = car
    const gap = Math.hypot(position.x - this.#x, position.y - this.#y, position.z - this.#z)
    this.#spell += dt
    if (this.#spell > this.#lasts) this.#fidget(gap)
    const t = this.#spell
    const fear = this.#fear
    const tuck = this.kin === 'cub' ? 2 : 0.35
    Object.assign(wish, { power: 0, fold: 1, crouch: lerp(0.2, 1.25, fear), ears: lerp(0.5, -1.2, fear), drop: lerp(0, tuck, fear), squint: 0.03 })
    let shift = 0
    const bearing = wrapAngle(Math.atan2(this.#x - position.x, this.#z - position.z) - this.#yaw)
    switch (this.#whim) {
      case 'cower':
        wish.crouch = Math.max(wish.crouch, 0.95)
        wish.ears = Math.min(wish.ears, -0.5)
        wish.lookPitch = -0.35
        wish.lookYaw = Math.sin(this.clock * 1.9) * 0.8
        break
      case 'watch':
      case 'plead':
        this.#facing += wrapAngle(bearing - this.#facing) * damp(2.2, dt)
        body.gaze(position.x, position.y + 0.8, position.z)
        wish.ears = this.#whim === 'plead' ? 0.9 : 0.4
        wish.crouch *= 0.45
        wish.drop *= 0.4
        wish.tilt = Math.sin(this.clock * 1.4) * 0.22
        wish.lean = this.#whim === 'plead' ? 0.2 * ease(0, 0.3, t) * ease(1.8, 1.4, t) : 0
        break
      case 'bite': {
        const wind = ease(0, 0.24, t)
        const dart = ease(0.24, 0.34, t) * ease(1.45, 1.15, t)
        shift = (-0.12 * wind * (1 - dart) + 0.24 * dart) * body.size
        wish.crouch = 0.75
        wish.ears = -0.9
        wish.jaw = t < 0.33 ? wind : 0.12
        wish.lookPitch = 0.12
        wish.tilt = dart > 0.9 ? Math.sin(t * 24) * 0.3 : 0
        if (t > 0.34 && !this.#bitten) {
          this.#bitten = true
          body.shake = 0.3
          if (gap < 55) this.#realm.sound('metal', this.#x, this.#y + 0.8, this.#z, 0.32, 1.35 + this.random() * 0.4, 9)
        }
        break
      }
      case 'flap':
        Object.assign(wish, { power: 0.62, fold: 0.5, crouch: 0.3, pace: 1.3, ears: -0.5, jaw: 0.4, lookPitch: 0.4 })
        shift = Math.sin(t * 19) * 0.03 * body.size
        if (!this.#bitten) {
          this.#bitten = true
          if (gap < 45) this.#realm.sound('metal', this.#x, this.#y + 1, this.#z, 0.22, 1.8, 8)
        }
        break
      case 'turn':
        wish.lookYaw = clamp(wrapAngle(this.#facing - this.#turn), -1, 1)
        break
    }
    const swing = clamp(wrapAngle(this.#facing - this.#turn) * 5, -2.6, 2.6)
    this.#turn = wrapAngle(this.#turn + swing * dt)
    this.#shift += (shift - this.#shift) * damp(26, dt)
    const yaw = wrapAngle(this.#yaw + this.#turn)
    const { spot } = flyer
    const hop = Math.abs(Math.sin(this.clock * 11)) * Math.min(1, Math.abs(swing)) * 0.05 * body.size
    spot[0] = this.#x - Math.sin(yaw) * this.#shift
    spot[1] = this.#y + this.body.feet + hop
    spot[2] = this.#z - Math.cos(yaw) * this.#shift
    flyer.yaw = yaw
    flyer.pitch = flyer.roll = 0
    flyer.turning = swing * 0.4
    flyer.climbing = 0
    flyer.speed = 0
  }

  #stand(share: number) {
    this.body.stand(share < 0.01 ? 0 : share)
  }

  #burst(dt: number) {
    const { body, clock } = this
    const { flyer, wish } = body
    const { spot, velocity: v } = flyer
    const { field, mist } = this.#realm
    const wild = 1 - ease(0.35, 0.85, clock)
    v[1] -= (clock < 0.6 ? 9.8 : 3) * dt
    for (let i = 0; i < 3; i++) spot[i] += v[i] * dt
    const floor = field.floor(spot[0], spot[2]) + 1
    if (spot[1] < floor) {
      spot[1] = floor
      v[1] = Math.abs(v[1]) * 0.4 + 4
    }
    if (wild > 0.02) {
      flyer.pitch += 7.4 * wild * dt
      flyer.roll += 4.2 * wild * this.#way * dt
    }
    const calm = damp(10 * (1 - wild), dt)
    flyer.pitch = wrapAngle(flyer.pitch)
    flyer.roll = wrapAngle(flyer.roll)
    flyer.pitch += (0.35 - flyer.pitch) * calm
    flyer.roll -= flyer.roll * calm
    Object.assign(wish, { power: 1.35, fold: 0, pace: 1.35, jaw: wild, ears: wild > 0.5 ? -0.8 : 0.8, legs: wild, flare: clock > 0.5 ? 0.7 : 0, squint: 0 })
    if (clock < 1.05) return
    for (let i = 0; i < 3; i++) mist.spark(spot[0] - Math.sin(flyer.yaw) * 1.4, spot[1] + 0.5, spot[2] - Math.cos(flyer.yaw) * 1.4, -Math.sin(flyer.yaw) * 4 + (i - 1), 1 + i, -Math.cos(flyer.yaw) * 4, 0.14, 0.7)
    flyer.speed = Math.max(9, Math.hypot(v[0], v[1], v[2]))
    flyer.release()
    this.#celebrate()
  }

  #celebrate() {
    const { field, ctx, rovers } = this.#realm
    const { car } = ctx
    const { spot } = this.body.flyer
    const { position, velocity, forward } = car
    const quick = Math.hypot(velocity.x, velocity.z)
    const fx = quick > 3 ? velocity.x / quick : forward.x / (Math.hypot(forward.x, forward.z) || 1)
    const fz = quick > 3 ? velocity.z / quick : forward.z / (Math.hypot(forward.x, forward.z) || 1)
    const cx = position.x + fx * RING.ahead
    const cz = position.z + fz * RING.ahead
    const gap = Math.hypot(spot[0] - cx, spot[2] - cz)
    let high = position.y + RING.up
    for (let i = 0; i < 9 && gap < 85; i++) {
      const r = i < 8 ? RING.radius : 0
      const px = cx + Math.cos((i * TAU) / 8) * r
      const pz = cz + Math.sin((i * TAU) / 8) * r
      high = Math.max(high, field.lowest(px, pz, 1.9, 1.3, high))
      for (const rover of rovers) if (Math.hypot(rover.x - px, rover.z - pz) < rover.r + 2 && Math.abs(rover.y - high) < rover.r + 2) high = Math.max(high, rover.y + rover.r + 2)
    }
    if (gap > 85 || high > position.y + HIGH) {
      this.#enter('home')
      if (this.body.flyer.clearing(18, 14)) this.body.flyer.perform('loop')
      return
    }
    this.#hx = fx
    this.#hz = fz
    this.#up = high - position.y
    this.#span = gap
    this.#angle = Math.atan2(spot[2] - cz, spot[0] - cx)
    const { velocity: v } = this.body.flyer
    this.#way = (spot[0] - cx) * v[2] - (spot[2] - cz) * v[0] > 0 ? 1 : -1
    this.#swung = 0
    this.#sung = 0
    this.#enter('joy')
  }

  #joy(dt: number) {
    const { body, clock } = this
    const { flyer, wish } = body
    const { car } = this.#realm.ctx
    const { position, velocity } = car
    const quick = Math.hypot(velocity.x, velocity.z)
    if (quick > 3) {
      const soft = damp(2.4, dt)
      this.#hx += (velocity.x / quick - this.#hx) * soft
      this.#hz += (velocity.z / quick - this.#hz) * soft
    }
    const radius = lerp(this.#span, RING.radius, ease(0, 1.5, clock))
    const rate = RING.rate * clamp(14 / Math.max(radius * RING.rate, 14), 0.3, 1)
    this.#angle += this.#way * rate * dt
    this.#swung += rate * dt
    const c = Math.cos(this.#angle)
    const s = Math.sin(this.#angle)
    const up = this.#up + Math.sin(this.#swung * 1.5) * 0.7
    const speed = this.#way * rate * radius
    flyer.haste = 1.25
    flyer.join(position.x + this.#hx * RING.ahead + c * radius, position.y + up, position.z + this.#hz * RING.ahead + s * radius, velocity.x - s * speed, 0, velocity.z + c * speed, flyer.yaw, dt, 1)
    Object.assign(wish, { power: 1.05, pace: 1.1, ears: 0.9, fan: 1, squint: 0.05 })
    body.gaze(position.x, position.y + 0.8, position.z, 0.9)
    if (this.#swung > this.#sung * 2.6 + 0.8) {
      this.#sung++
      this.#sing(0.9, 1 + this.#sung * 0.06)
      if (this.#sung === 1) this.#realm.tell(this.kin, 'joy', flyer.spot[0], flyer.spot[1], flyer.spot[2])
    }
    const beyond = c * this.#hx + s * this.#hz
    if ((this.#swung > TAU * 1.2 && beyond > 0.55) || this.#swung > TAU * 2.4 || clock > 10) {
      flyer.release()
      this.#enter('home')
      if (flyer.clearing(16, 13)) flyer.perform('loop')
    }
  }

  #home(dt: number) {
    const { body, clock } = this
    const { flyer, wish } = body
    const { spot } = flyer
    const { car } = this.#realm.ctx
    const dx = NEST.x - spot[0]
    const dz = NEST.z - spot[2]
    const left = Math.hypot(dx, dz) || 1
    const weave = Math.sin(clock * 0.7 + this.#voice * 9) * 16
    const reach = Math.min(left, 60)
    flyer.steer(spot[0] + (dx / left) * reach - (dz / left) * weave, lerp(spot[1] + 10, NEST.y, ease(0, 8, clock)), spot[2] + (dz / left) * reach + (dx / left) * weave, 18, dt)
    const gap = this.#realm.away(spot[0], spot[1], spot[2])
    Object.assign(wish, { power: Math.sin(clock * 0.8) > 0.55 && flyer.pitch < 0.1 ? 0.1 : 0.9, ears: 0.5, fan: 0.6 })
    if (clock > 1.6 && clock < 3.4 && !flyer.busy) {
      body.gaze(car.position.x, car.position.y + 1, car.position.z, 0.9)
      if (!this.#sung) {
        this.#sung = 1
        this.#sing(0.8, 1.1)
      }
    } else wish.lookYaw = clamp(flyer.turning * 0.55, -0.7, 0.7)
    if (this.#sung > 1) this.#sung = 0
    if ((gap > 125 && this.#realm.hidden(spot[0], spot[1], spot[2], 4)) || gap > 175 || left < 95 || clock > 40) this.#vanish(dt)
  }

  #vanish(dt: number) {
    this.fade = Math.max(0, this.fade - dt / 1.1)
    if (this.fade <= 0) {
      this.act = 'gone'
      this.done = true
    }
  }

  #flee(dt: number) {
    const { body } = this
    const { flyer, wish } = body
    const { spot } = flyer
    const { field, mist } = this.#realm
    const route = this.#route
    this.fade = Math.min(1, this.fade + dt / 0.45)
    this.#wary = Math.max(0, this.#wary - dt)
    this.#hurry += (this.#haste - this.#hurry) * damp(1.6, dt)
    const speed = this.#pace * this.#hurry * (this.#wary > 0.6 ? 1.18 : 1)
    if (!route) {
      flyer.steer(spot[0] - Math.sin(flyer.yaw) * 30, Math.max(spot[1], field.lowest(spot[0], spot[2], 2, 2)), spot[2] - Math.cos(flyer.yaw) * 30, speed, dt)
      return
    }
    this.#along = Math.max(this.#along, route.near(spot[0], spot[1], spot[2], this.#along, Math.min(route.length, this.#along + 26), 1.5))
    const ahead = 5 + flyer.speed * 0.52
    route.at(this.#along + ahead, goal)
    route.at(this.#along + ahead + 5, next)
    const tight = field.hits(goal[0], goal[1], goal[2], 3.2, 1.6) || field.hits(next[0], next[1], next[2], 3.2, 1.6)
    flyer.trusted = tight
    this.#jagWait -= dt
    if (this.#jagWait < 0) {
      this.#jagWait = 0.7 + this.random() * 0.9
      const swap = this.#jag > 0 ? -1 : 1
      this.#jag = swap * (0.35 + this.random() * 0.65)
      this.#jagUp = this.random() * 1.1 - 0.4
    }
    if (!tight) {
      const tx = next[0] - goal[0]
      const tz = next[2] - goal[2]
      const size = Math.hypot(tx, tz) || 1
      const wide = this.#jag * 8.5
      const px = goal[0] - (tz / size) * wide
      const pz = goal[2] + (tx / size) * wide
      const py = Math.max(goal[1] + this.#jagUp * 1.5, field.floor(px, pz) + 1.5)
      if (!field.hits(px, py, pz, 2.4, 1.2)) {
        goal[0] = px
        goal[1] = py
        goal[2] = pz
      }
    }
    flyer.steer(goal[0], goal[1], goal[2], speed, dt)
    Object.assign(wish, { power: 1.1, pace: 1.22 * clamp(this.#hurry, 0.9, 1.3), ears: -0.6, drop: 0.2, fan: 0.3, squint: 0 })
    this.#backWait -= dt
    if (this.#backWait < 0) {
      this.#backWait = 1.9 + this.random() * 2.2
      this.#back = 0.75
      this.#way = this.random() < 0.5 ? 1 : -1
      if (this.random() < 0.7) this.#sing(0.85, 1.12 + this.random() * 0.2)
    }
    this.#back = Math.max(0, this.#back - dt)
    if (this.#wary > 0.4) body.gaze(this.#by.x, this.#by.y, this.#by.z)
    else if (this.#back > 0 && !tight) Object.assign(wish, { lookYaw: this.#way * 1.7, lookPitch: 0.15, jaw: 0.35 })
    else wish.lookYaw = clamp(flyer.turning * 0.5, -0.7, 0.7)
    this.#drip -= dt
    if (this.#drip < 0 && spot[1] < 2.6 && field.floor(spot[0], spot[2]) < 0.05 && this.#realm.away(spot[0], spot[1], spot[2]) < 110) {
      this.#drip = 0.085
      mist.ring(spot[0], 0, spot[2], 0.3, 2, 1)
      mist.drop(spot[0], 0.2, spot[2], flyer.velocity[0] * 0.4, 2.4, flyer.velocity[2] * 0.4, 0.2, 0.6)
    }
    if (this.#along > route.length - 7) this.leave()
  }

  #rise(dt: number) {
    const { body, clock } = this
    const { flyer, wish } = body
    const { spot } = flyer
    const s = Math.sin(flyer.yaw)
    const c = Math.cos(flyer.yaw)
    const out = Math.min(13, 3 + clock * 9)
    const lift = 7 - Math.min(5, clock * 4)
    flyer.join(spot[0] - s * out * 0.4, spot[1] + lift * 0.4, spot[2] - c * out * 0.4, -s * out, lift, -c * out, flyer.yaw, dt, 1.1)
    Object.assign(wish, { power: 1.35, pace: 1.4, ears: 0.2 })
    if (clock < 1.15) return
    if (this.#route && !this.done) {
      const { spot: now } = flyer
      this.#along = this.#route.near(now[0], now[1], now[2])
      flyer.release()
      this.#enter('flee')
    } else {
      flyer.release()
      this.#enter('part')
    }
  }

  #part(dt: number) {
    const { body, clock } = this
    const { flyer, wish } = body
    const { spot } = flyer
    const yaw = flyer.yaw + 0.3 * this.#way
    flyer.steer(spot[0] - Math.sin(yaw) * 50, spot[1] + 22, spot[2] - Math.cos(yaw) * 50, 19, dt)
    Object.assign(wish, { power: 1, ears: 0.2, lookYaw: clamp(flyer.turning * 0.5, -0.7, 0.7) })
    const gap = this.#realm.away(spot[0], spot[1], spot[2])
    if (clock > 2.5 && (gap > 150 || clock > 7 || this.#realm.hidden(spot[0], spot[1], spot[2], 4))) this.#vanish(dt)
  }

  update(dt: number) {
    const { body, snare } = this
    if (this.act === 'gone') return
    this.clock += dt
    if (this.act === 'caged') {
      if (this.#realm.away(this.#x, this.#y, this.#z) > ASLEEP) return
      body.easy()
      this.#pen(dt)
      body.size = this.#base * this.#scale
      body.update(dt)
      return
    }
    body.easy()
    if (body.standing > 0) this.#stand(Math.max(0, body.standing - dt * 6))
    switch (this.act) {
      case 'burst':
        this.#burst(dt)
        break
      case 'joy':
        this.#joy(dt)
        break
      case 'home':
        this.#home(dt)
        break
      case 'flee':
        this.#flee(dt)
        break
      case 'snared': {
        const { flyer, wish } = body
        const free = snare.update(flyer, dt)
        Object.assign(wish, { power: 0.5, fold: 0.55 + Math.sin(this.clock * 9) * 0.25, pace: 1.7, jaw: Math.max(0, Math.sin(this.clock * 6)), ears: -1, squint: 0 })
        if (snare.down) body.shake = Math.max(body.shake, 0.35)
        if (free) {
          this.#realm.tell(this.kin, 'loose', flyer.spot[0], flyer.spot[1], flyer.spot[2])
          this.#sing(1, 1.1)
          this.#enter('rise')
        }
        break
      }
      case 'rise':
        this.#rise(dt)
        break
      case 'part':
        this.#part(dt)
        break
    }
    if (this.act !== 'snared') snare.update(body.flyer, dt)
    body.size = this.#base * lerp(this.#scale, 1, ease(0, 1, this.clock + (this.act === 'burst' ? 0 : 1))) * this.fade
    if (body.standing <= 0) body.springs.set(CROUCH, 0)
    body.update(dt)
  }

  show() {
    if (this.act === 'gone' || (this.act === 'caged' && this.#realm.away(this.#x, this.#y, this.#z) > ASLEEP)) return
    if (this.fade > 0.01) this.body.show(this.#realm.stage)
    this.snare.show(this.#realm.stage)
  }
}
