import type { Prey, Quarry, Spot as Point } from '../../hunt/pact.ts'
import { closed, nearest, nears, outside } from '../closed.ts'
import PERCHES from '../data/perches.json' with { type: 'json' }
import { clamp, damp, ease, lerp, wrapAngle } from '../math.ts'
import { BRASA_BONES, BRISK, Brasa, FEET } from './brasa.ts'
import type { Coals } from './coals.ts'
import type { Rover } from './flyer.ts'
import type { Realm } from './realm.ts'
import { Snare } from './snare.ts'

type Act = 'roam' | 'gate' | 'land' | 'perch' | 'leap' | 'come' | 'side' | 'race' | 'show' | 'flee' | 'snared' | 'rise' | 'raid'
type Pastime = 'look' | 'car' | 'wing' | 'preen' | 'stretch' | 'shake' | 'tail' | 'doze' | 'mirror' | 'sniff'

interface Spot {
  x: number
  y: number
  z: number
  yaw: number
  ground: boolean
}

export interface Rider {
  body: Brasa
  rover: Rover
  act: Act
  clock: number
  next: number
  trick: number
  sweep: number
  seed: number
  spot: Spot
  perch: number
  way: number
  side: number
  rise: number
  held: number
  tired: number
  stay: number
  pastime: Pastime
  spell: number
  hand: number
  called: boolean
  chase: number
  chasing: number
  hover: number
  tuck: number
  lane: number
  snare: Snare
  fear: number
  fx: number
  fz: number
  back: number
  target: Quarry | null
  leg: number
  ux: number
  uz: number
  spat: number
}

export interface Gate {
  x: number
  y: number
  z: number
  ax: number
  az: number
}

export const GATES: Gate[] = [
  { x: -61.5, y: 27, z: 596, ax: 0, az: 1 },
  { x: -598, y: 26, z: 166, ax: 1, az: 0 }
]
export const RUN = 46
const COUNT = 3
const EARSHOT = 260
const COMPANY = 10
const SEAT = { ahead: 1.7, side: 4.5, half: 1.9, up: 1.95 }
const LANE = { ahead: 21, half: 2.6, up: 5.2 }
const TUCK = { ahead: 11.5, half: 2, up: 2.6 }
const LIFT = 6.5
const HOP = 4.4
const LOST = 430
const NEAR = [38, 62]
const FAR = [58, 116]
const PERCHED: Pastime[] = ['look', 'wing', 'preen', 'stretch', 'shake', 'tail', 'look', 'doze', 'car']
const VISITING: Pastime[] = ['car', 'mirror', 'sniff', 'car', 'wing', 'mirror', 'shake']

const LONG = 6.3
const AIRY: Act[] = ['roam', 'flee', 'come', 'side', 'race', 'show', 'raid']
const RAID = { from: 64, high: 25, near: 21, up: 8.5, reach: 270 }
const CLOSED = { soon: 1.5, room: 10, post: 70, aim: 14, away: 30, fear: 3.4 }
const TIED: Act[] = ['come', 'side', 'race', 'show']

const aim = [0, 0, 0]
const pace = [0, 0, 0]
const band = [0, 0]
const bounds = [0, 0]

class Hunted implements Prey {
  readonly kin = 'brasa'
  readonly size = LONG
  #rider: Rider
  #trio: Trio

  constructor(trio: Trio, rider: Rider) {
    this.#trio = trio
    this.#rider = rider
  }

  get x() {
    return this.#rider.body.flyer.spot[0]
  }

  get y() {
    return this.#rider.body.flyer.spot[1]
  }

  get z() {
    return this.#rider.body.flyer.spot[2]
  }

  get vx() {
    return this.#rider.body.flyer.velocity[0]
  }

  get vy() {
    return this.#rider.body.flyer.velocity[1]
  }

  get vz() {
    return this.#rider.body.flyer.velocity[2]
  }

  get free() {
    const { act, body } = this.#rider
    return AIRY.includes(act) && body.standing < 0.1 && !body.flyer.busy
  }

  threatened(by: Point) {
    if (this.free) this.#trio.dodge(this.#rider, by)
  }

  netted(seconds: number) {
    if (this.free) this.#trio.snare(this.#rider, seconds)
  }
}

export class Trio {
  readonly riders: Rider[]
  readonly prey: Prey[]
  readonly coals: Coals | null
  #realm: Realm
  #anchor = [0, 0, 0]
  #view = 0
  #heading = 0
  #bend = 0
  #still = 0
  #cruising = 0
  #raced = 25
  #visited = 20
  #answered = 0
  #begun = false
  #shut = false
  #post = [0, 0, 0]
  #taken = new Set<number>()
  #off: () => void

  constructor(realm: Realm, others: readonly Rover[], coals: Coals | null = null) {
    this.#realm = realm
    this.coals = coals
    const bones = realm.stage.bones('brasa', BRASA_BONES)
    const rovers = Array.from({ length: COUNT }, () => ({ x: 0, y: -1e4, z: 0, r: 2.2 }))
    this.riders = rovers.map((rover, i) => {
      const body = new Brasa(realm.field, bones, i)
      body.flyer.rovers = [...others, ...rovers.filter((other) => other !== rover)]
      return { body, rover, act: 'roam' as Act, clock: 0, next: 6 + i * 7, trick: 8 + i * 5, sweep: i * 2.1, seed: 0.31 + i * 0.37, spot: { x: 0, y: 0, z: 0, yaw: 0, ground: false }, perch: -1, way: 1, side: -1, rise: 0, held: 0, tired: 0, stay: 0, pastime: 'look' as Pastime, spell: 0, hand: 1, called: false, chase: 0, chasing: -1, hover: 0, tuck: 0, lane: 0, snare: new Snare(realm, 2.7), fear: 0, fx: 0, fz: 0, back: 0, target: null, leg: 0, ux: 0, uz: -1, spat: 0 }
    })
    this.prey = this.riders.map((rider) => new Hunted(this, rider))
    this.#off = realm.ctx.events.on('horn', () => this.#horn())
  }

  settle() {
    const { car } = this.#realm.ctx
    const { x, y, z } = car.position
    this.#post = [x, y, z]
    this.#shut = closed(x, z, CLOSED.room)
    if (this.#shut) outside(this.#post, CLOSED.post)
    this.#anchor = [...this.#post]
    this.#view = this.#realm.view
    this.#begun = true
    for (const rider of this.riders) this.#scatter(rider)
  }

  #scatter(rider: Rider) {
    const { field, view } = this.#realm
    const [x, , z] = this.#anchor
    const { flyer } = rider.body
    for (let i = 0; i < 24; i++) {
      const turn = view + Math.PI * 0.55 + rider.seed * 2 + i * 0.83
      const away = 150 + ((i * 37) % 60)
      const px = x - Math.sin(turn) * away
      const pz = z - Math.cos(turn) * away
      if (closed(px, pz, CLOSED.aim)) continue
      const py = field.lowest(px, pz, 5, 4, this.#anchor[1] + 22 + rider.seed * 20)
      if (py > 110 || (!this.#realm.hidden(px, py, pz, 6) && i < 18 && this.#begun)) continue
      flyer.place(px, py, pz, wrapAngle(turn + Math.PI + 0.7))
      flyer.speed = BRISK.cruise
      rider.body.settle(0)
      rider.body.stand(0)
      this.#enter(rider, 'roam')
      rider.rover.y = -1e4
      return
    }
  }

  #enter(rider: Rider, act: Act) {
    if (rider.perch >= 0 && act !== 'perch' && act !== 'land') {
      this.#taken.delete(rider.perch)
      rider.perch = -1
    }
    rider.act = act
    rider.clock = 0
    rider.held = 0
    rider.body.flyer.trusted = false
    rider.body.flyer.haste = 1
    if (act === 'roam') {
      rider.next = 7 + rider.body.random() * 9
      rider.body.flyer.release()
    }
  }

  scare(rider: Rider, x: number, z: number, time: number) {
    if (rider.act === 'snared' || rider.act === 'rise' || rider.act === 'raid') return
    rider.fx = x
    rider.fz = z
    rider.fear = time
    rider.back = 0.9
    this.#chirp(rider, 1)
    if (rider.act === 'perch' || rider.body.standing > 0.2) {
      if (rider.act !== 'leap') this.#enter(rider, 'leap')
    } else if (rider.act !== 'flee') this.#enter(rider, 'flee')
  }

  alarm(x: number, z: number, reach: number) {
    for (const rider of this.riders) {
      const { spot } = rider.body.flyer
      const gap = Math.hypot(spot[0] - x, spot[2] - z)
      if (gap < reach) this.scare(rider, x, z, 3.4 + (1 - gap / reach) * 3 + rider.seed)
    }
  }

  dodge(rider: Rider, by: Point) {
    const { flyer } = rider.body
    const { spot, yaw } = flyer
    const side = (by.x - spot[0]) * Math.cos(yaw) - (by.z - spot[2]) * Math.sin(yaw)
    const raiding = rider.act === 'raid'
    if (!raiding) this.scare(rider, by.x, by.z, 2.6 + rider.body.random() * 2)
    if (!raiding && flyer.clearing(16, 3)) flyer.perform('roll', side > 0 ? 1 : -1)
    this.#realm.tell('brasa', 'dodge', spot[0], spot[1], spot[2])
  }

  snare(rider: Rider, seconds: number) {
    const { flyer } = rider.body
    this.#enter(rider, 'snared')
    rider.target = null
    rider.snare.hold(flyer, seconds, rider.body.random() < 0.5 ? 1 : -1)
    this.#chirp(rider, 1)
    this.#realm.tell('brasa', 'netted', flyer.spot[0], flyer.spot[1], flyer.spot[2])
  }

  raid(target: Quarry) {
    const { car } = this.#realm.ctx
    if (Math.hypot(target.x - car.position.x, target.z - car.position.z) > 300) return false
    let best: Rider | null = null
    let least = RAID.reach
    for (const rider of this.riders) {
      const { flyer, standing } = rider.body
      if (rider.act === 'raid') return false
      if (flyer.busy || standing > 0.1 || (rider.act !== 'roam' && rider.act !== 'flee')) continue
      const gap = Math.hypot(flyer.spot[0] - target.x, flyer.spot[2] - target.z)
      if (gap < least) {
        least = gap
        best = rider
      }
    }
    if (!best) return false
    const { spot } = best.body.flyer
    const turn = Math.atan2(spot[0] - target.x, spot[2] - target.z)
    for (const lean of [0, 0.6, -0.6, 1.2, -1.2, 2]) {
      best.ux = -Math.sin(turn + lean)
      best.uz = -Math.cos(turn + lean)
      if (!this.#lane(target, best.ux, best.uz)) continue
      this.#enter(best, 'raid')
      best.target = target
      best.leg = 0
      best.spat = 0
      return true
    }
    return false
  }

  #lane(target: Quarry, ux: number, uz: number) {
    const { field } = this.#realm
    for (let d = -RAID.from; d <= 44; d += 9) {
      const y = d < 0 ? lerp(target.mast * 0.6 + RAID.up, RAID.high, clamp((-d - RAID.near) / (RAID.from - RAID.near), 0, 1)) : target.mast + 9
      if (field.hits(target.x + ux * d, y, target.z + uz * d, 4, 2)) return false
    }
    return true
  }

  #raid(rider: Rider, dt: number) {
    const { body, ux, uz } = rider
    const { flyer, wish } = body
    const { spot } = flyer
    const target = rider.target!
    const over = target.mast * 0.6 + RAID.up
    if (rider.leg === 0) {
      const lead = 2.2
      const gx = target.x + target.vx * lead - ux * RAID.from
      const gz = target.z + target.vz * lead - uz * RAID.from
      flyer.haste = 1.1
      flyer.steer(gx, RAID.high, gz, 25, dt)
      Object.assign(wish, { power: 1.05, ears: 0.3 })
      body.gaze(target.x, target.mast * 0.5, target.z, 0.8)
      const off = Math.hypot(gx - spot[0], gz - spot[2])
      const along = (target.x - spot[0]) * ux + (target.z - spot[2]) * uz
      if (off < 15 || (along > 44 && along < 96 && Math.abs((target.x - spot[0]) * uz - (target.z - spot[2]) * ux) < 14 && spot[1] < 38 && spot[1] > 14)) {
        rider.leg = 1
        rider.held = clamp((along - RAID.near) / 25, 1.5, 3.2)
        this.#chirp(rider, 1)
      } else if (rider.clock > 13 || !target.sound) this.#flown(rider)
      return
    }
    rider.held -= dt
    const left = rider.held
    flyer.haste = 1.4
    if (rider.leg === 1) {
      const x = target.x + target.vx * Math.max(0, left) - ux * RAID.near
      const z = target.z + target.vz * Math.max(0, left) - uz * RAID.near
      flyer.swoop(x, over, z, ux * 23, -3, uz * 23, left, dt, 44)
      Object.assign(wish, { power: left > 1.2 ? 0.8 : 0.05, fold: left > 0.45 ? 0.35 : 0, ears: -0.4, fan: 0.1, jaw: left < 0.2 ? 0.9 : 0, squint: 0.3 })
      body.gaze(target.x, target.mast * 0.4, target.z)
      if (left < 0.03) {
        rider.leg = 2
        rider.held = 1.5
        if (!target.sound) rider.spat = 2
        else this.#realm.tell('brasa', 'strike', spot[0], spot[1], spot[2])
      }
      return
    }
    const t = 1.5 - left
    while (rider.spat < 2 && t > rider.spat * 0.2) {
      const time = 0.72 + rider.spat * 0.1
      const shift = (rider.spat - 0.5) * target.radius * 0.7
      const s = Math.sin(flyer.yaw)
      const c = Math.cos(flyer.yaw)
      this.coals?.lob(spot[0] - s * 1.7, spot[1] + 0.7, spot[2] - c * 1.7, target.x + target.vx * time + ux * shift, target.y + 1.2, target.z + target.vz * time + uz * shift, time, 0.72, 0.5, target)
      rider.spat++
    }
    if (t < 1.1) flyer.swoop(target.x + target.vx + ux * 18, target.y + target.mast + 7, target.z + target.vz + uz * 18, ux * 22, 6, uz * 22, Math.max(0.4, 1.3 - t), dt, 44)
    else flyer.join(spot[0] + ux * 8, spot[1] + 2, spot[2] + uz * 8, ux * 22, 6, uz * 22, flyer.yaw, dt)
    Object.assign(wish, { power: 1.2, jaw: t < 0.5 ? 1 : 0, fan: 0.9 })
    if (left <= 0) this.#flown(rider)
  }

  #flown(rider: Rider) {
    const { target } = rider
    rider.target = null
    rider.body.flyer.release()
    this.#enter(rider, 'flee')
    rider.fear = 3.2
    rider.fx = target?.x ?? rider.fx
    rider.fz = target?.z ?? rider.fz
  }

  #flee(rider: Rider, dt: number) {
    const { body, seed, clock } = rider
    const { flyer, wish } = body
    const { spot } = flyer
    const { field } = this.#realm
    const jag = Math.sin(clock * 4.1 + seed * 9) > 0 ? 0.55 : -0.55
    const yaw = Math.atan2(rider.fx - spot[0], rider.fz - spot[2]) + jag
    flyer.haste = 1.15
    const x = spot[0] - Math.sin(yaw) * 46
    const z = spot[2] - Math.cos(yaw) * 46
    flyer.steer(x, Math.max(spot[1] + 5, field.floor(x, z) + 14), z, 29, dt)
    Object.assign(wish, { power: 1.15, pace: 1.16, ears: -0.9, fan: 0.2, squint: 0 })
    rider.back -= dt
    if (rider.back < 0.7 && rider.back > 0) body.gaze(rider.fx, spot[1] - 6, rider.fz, 1)
    else wish.lookYaw = clamp(flyer.turning * 0.5, -0.7, 0.7)
    if (rider.back < 0) rider.back = 1.8 + body.random()
    if (clock < rider.fear || flyer.busy) return
    rider.fear = 0
    this.#enter(rider, 'roam')
    rider.next = 1.4 + body.random() * 2
    rider.called = body.random() < 0.6
  }

  #tangled(rider: Rider, dt: number) {
    const { body, snare, clock } = rider
    const { flyer, wish } = body
    const torn = snare.update(flyer, dt)
    Object.assign(wish, { power: 0.5, fold: 0.55 + Math.sin(clock * 8) * 0.25, pace: 1.5, jaw: Math.max(0, Math.sin(clock * 5)), ears: -1, squint: 0 })
    if (snare.down) body.shake = Math.max(body.shake, 0.3)
    if (!torn) return
    this.#enter(rider, 'rise')
    this.#chirp(rider, 1)
    this.#realm.tell('brasa', 'loose', flyer.spot[0], flyer.spot[1], flyer.spot[2])
  }

  #rise(rider: Rider, dt: number) {
    const { body, clock } = rider
    const { flyer, wish } = body
    const { spot } = flyer
    const s = Math.sin(flyer.yaw)
    const c = Math.cos(flyer.yaw)
    const out = Math.min(14, 3 + clock * 9)
    const lift = 8 - Math.min(5, clock * 4)
    flyer.join(spot[0] - s * out * 0.4, spot[1] + lift * 0.4, spot[2] - c * out * 0.4, -s * out, lift, -c * out, flyer.yaw, dt, 1.1)
    Object.assign(wish, { power: 1.35, pace: 1.25, ears: 0.2 })
    if (clock < 1.2) return
    flyer.release()
    this.#enter(rider, 'flee')
    rider.fear = 2.6
    rider.fx = spot[0] + s * 20
    rider.fz = spot[2] + c * 20
  }

  #horn() {
    const { car } = this.#realm.ctx
    if (car.speed > 17) {
      const { position, velocity } = car
      let shied = false
      for (const rider of this.riders) {
        const { spot } = rider.body.flyer
        const dx = spot[0] - position.x
        const dz = spot[2] - position.z
        if (rider.act === 'race' || rider.act === 'side' || Math.hypot(dx, spot[1] - position.y, dz) > 44 || dx * velocity.x + dz * velocity.z < 0) continue
        this.scare(rider, position.x, position.z, 3.6)
        shied = true
      }
      if (shied) return
    }
    if (this.#answered > 0) return
    let best: Rider | null = null
    let least = EARSHOT
    for (const rider of this.riders) {
      const { spot } = rider.body.flyer
      const gap = Math.hypot(spot[0] - car.position.x, spot[1] - car.position.y, spot[2] - car.position.z) + rider.tired * 3
      if (rider.act === 'side' || rider.act === 'come') return this.#chirp(rider, 0.9)
      if (gap < least && rider.act !== 'gate' && rider.act !== 'leap' && !rider.body.flyer.busy) {
        least = gap
        best = rider
      }
    }
    if (!best) return
    this.#answered = 3
    best.called = !this.#shut
    this.#chirp(best, 1)
    if (this.#shut) return
    if (best.act === 'perch') this.#enter(best, 'leap')
    else this.#call(best)
  }

  #call(rider: Rider) {
    rider.called = false
    const { car } = this.#realm.ctx
    if (!car.afloat && Math.abs(car.speed) < 1.5 && this.#beside(rider)) {
      this.#enter(rider, 'land')
      return
    }
    this.#enter(rider, 'come')
    rider.held = 0
    rider.tuck = 0
    rider.lane = 0
    rider.rise = rider.body.flyer.spot[1]
    rider.side = this.#cover(-1) <= this.#cover(1) + 0.6 ? -1 : 1
  }

  #chirp(rider: Rider, strength: number) {
    const { spot } = rider.body.flyer
    rider.body.chirp = strength
    this.#realm.sound('bird', spot[0], spot[1], spot[2], 0.85 * strength, 0.5 + rider.seed * 0.22, 26)
  }

  #cover(side: number) {
    const { car } = this.#realm.ctx
    let sum = 0
    for (let d = 0; d < 48; d += 8) {
      this.#corridor(d, d, side * SEAT.side, SEAT.half, 0, 0)
      sum += Math.min(20, Math.max(0, bounds[0] - car.position.y - 2))
    }
    return sum
  }

  #corridor(from: number, to: number, wide: number, half: number, flat: number, slack: number) {
    const { field, lanes, ctx } = this.#realm
    const { position } = ctx.car
    const base = position.y - 0.6
    const at = lanes.locate(position.x, position.z, base, this.#heading)
    let low = -Infinity
    let high = Infinity
    const rush = Math.max(flat, 6)
    if (at >= 0) {
      const way = Math.cos(this.#heading - lanes.yaw[at]) >= 0 ? 1 : -1
      const middle = slack ? 0 : lanes.side(at, position.x, position.z)
      const lat = middle + wide * way
      for (let d = from - 4; d <= to; d += 4) {
        const t = Math.max(0, d - from) / rush
        const k = at + Math.round(d / 4) * way
        if (k < lanes.first[at] || k > lanes.last[at]) break
        const fits = lanes.band(k, lat, half, band)
        const road = lanes.y[k]
        if (!fits) {
          bounds[0] = Infinity
          bounds[1] = -Infinity
          return false
        }
        low = Math.max(low, road + band[0] - t * LIFT)
        high = Math.min(high, road + band[1] + t * LIFT)
      }
    } else {
      const s = Math.sin(this.#heading)
      const c = Math.cos(this.#heading)
      for (let d = from - 4; d <= to; d += 4) {
        const x = position.x + c * wide - s * d
        const z = position.z - s * wide - c * d
        const over = field.cover(x, z, half)
        const own = field.floor(x, z)
        low = Math.max(low, own + (over > 0 ? over + 1.4 : 1.7) - (Math.max(0, d - from) / rush) * LIFT)
      }
    }
    bounds[0] = low
    bounds[1] = high
    return true
  }

  #beside(rider: Rider) {
    const { field, ctx } = this.#realm
    const { ground, car } = ctx
    const { x, z } = car.position
    for (const [side, ahead] of [[-1, 2.6], [1, 2.6], [-1, 4.4], [1, 4.4], [0, 7.4], [-1, -0.4], [1, -0.4]]) {
      const c = Math.cos(this.#heading)
      const s = Math.sin(this.#heading)
      const wide = side * 5.4
      const px = x + c * wide - s * ahead
      const pz = z - s * wide - c * ahead
      const y = ground.height(px, pz)
      if (y < 0.35 || Math.abs(y - car.position.y) > 1.6 || field.cover(px, pz, 3) > 0) continue
      let rough = 0
      for (let i = 0; i < 6; i++) rough = Math.max(rough, Math.abs(ground.height(px + Math.cos(i * 1.05) * 1.7, pz + Math.sin(i * 1.05) * 1.7) - y))
      if (rough > 0.55) continue
      Object.assign(rider.spot, { x: px, y, z: pz, yaw: Math.atan2(px - x, pz - z), ground: true })
      return true
    }
    return false
  }

  #choose(rider: Rider) {
    const { car } = this.#realm.ctx
    const { spot } = rider.body.flyer
    let best = -1
    let least = Infinity
    PERCHES.forEach(([x, y, z], i) => {
      if (this.#taken.has(i)) return
      const near = Math.hypot(x - car.position.x, z - car.position.z)
      const own = Math.hypot(x - spot[0], y - spot[1], z - spot[2])
      if (near > 210 || own > 230 || own < 34 || y - spot[1] > 46) return
      const cost = near + own * 0.3 + Math.max(0, y - car.position.y - 45) * 1.5 + rider.body.random() * 90
      if (cost < least) {
        least = cost
        best = i
      }
    })
    if (best < 0) return false
    const [x, y, z, yaw] = PERCHES[best]
    this.#taken.add(best)
    this.#enter(rider, 'land')
    rider.perch = best
    Object.assign(rider.spot, { x, y, z, yaw, ground: false })
    return true
  }

  #gate(rider: Rider) {
    const { car } = this.#realm.ctx
    const { spot } = rider.body.flyer
    const gate = GATES.findIndex(({ x, y, z }) => Math.hypot(x - spot[0], y - spot[1], z - spot[2]) < 250 && Math.hypot(x - car.position.x, z - car.position.z) < 330)
    if (gate < 0 || this.riders.some((other) => other !== rider && other.act === 'gate' && other.clock < 7)) return false
    const { x, z, ax, az } = GATES[gate]
    this.#enter(rider, 'gate')
    rider.perch = -1
    rider.hand = gate
    rider.way = (spot[0] - x) * ax + (spot[2] - z) * az > 0 ? -1 : 1
    rider.held = 0
    return true
  }

  #watch(dt: number) {
    const { ctx, view } = this.#realm
    const { car } = ctx
    const { position, velocity } = car
    const soft = damp(1.4, dt)
    const post = this.#post
    const was = this.#shut
    this.#shut = nears(position.x, position.z, velocity.x, velocity.z, CLOSED.soon, CLOSED.room)
    if (!this.#shut || !was) {
      post[0] = position.x + velocity.x * (this.#shut ? 0 : 1.1)
      post[2] = position.z + velocity.z * (this.#shut ? 0 : 1.1)
      if (this.#shut) outside(post, CLOSED.post)
    }
    post[1] = position.y
    for (let i = 0; i < 3; i++) this.#anchor[i] += (post[i] - this.#anchor[i]) * soft
    const wall = this.#shut ? nearest(post[0], post[2]) : null
    this.#view += wrapAngle((wall ? Math.atan2(-wall.x, -wall.z) : view) - this.#view) * damp(0.7, dt)
    const flat = Math.hypot(velocity.x, velocity.z)
    const want = flat > 3 ? Math.atan2(-velocity.x, -velocity.z) : Math.atan2(-car.forward.x, -car.forward.z)
    const turn = clamp(wrapAngle(want - this.#heading) * 4, -1.6, 1.6)
    this.#bend += (turn - this.#bend) * damp(5, dt)
    this.#heading = wrapAngle(this.#heading + this.#bend * dt)
    this.#still = Math.abs(car.speed) < 1.2 ? this.#still + dt : 0
    this.#cruising = car.speed > 9.5 && !car.airborne ? this.#cruising + dt : 0
    this.#raced -= dt
    this.#visited -= dt
    this.#answered -= dt
  }

  #seat(rider: Rider, ahead: number, wide: number, up: number, half: number, dt: number) {
    const { ctx, field } = this.#realm
    const { position, velocity } = ctx.car
    const { spot } = rider.body.flyer
    const s = Math.sin(this.#heading)
    const c = Math.cos(this.#heading)
    const along = -(spot[0] - position.x) * s - (spot[2] - position.z) * c
    const out = (spot[0] - position.x) * c - (spot[2] - position.z) * s
    const flat = Math.hypot(velocity.x, velocity.z)
    const sight = flat * 1.7
    const racing = rider.act === 'race'
    let wish = position.y + up
    let open = this.#corridor(ahead, ahead + sight, wide, half, flat, racing ? 1 : 0)
    let tuck = racing ? 0 : open && bounds[0] < position.y + HOP ? 0 : 1
    if (racing && !open) open = this.#corridor(ahead, ahead + sight, 0, 1.6, flat, 1)
    if (tuck) {
      open = this.#corridor(TUCK.ahead - 6, TUCK.ahead + sight, 0, TUCK.half, flat, 1)
      if (open) wish = position.y + TUCK.up
      else open = this.#corridor(ahead, ahead + sight, wide, 0.6, flat, 0)
    }
    if (!open) {
      bounds[0] = field.floor(spot[0], spot[2]) + Math.min(60, field.cover(spot[0], spot[2], 3)) + 2
      bounds[1] = Infinity
    }
    if (!tuck && rider.tuck > 0.02) {
      rider.lane += dt
      if (rider.lane < 0.7) tuck = 1
    } else rider.lane = 0
    rider.tuck += clamp(tuck - rider.tuck, -dt * 0.9, dt * 1.35)
    const k = ease(0, 1, rider.tuck)
    const lane = this.#realm.lanes.locate(position.x, position.z, position.y - 0.6, this.#heading)
    const middle = lane < 0 ? 0 : -this.#realm.lanes.side(lane, position.x, position.z) * (Math.cos(this.#heading - this.#realm.lanes.yaw[lane]) >= 0 ? 1 : -1)
    if (racing) wide += middle
    const front = lerp(ahead, TUCK.ahead, k)
    const late = clamp(front - 2.5 - along, 0, 14)
    const hand = Math.abs(wide) > 2 ? Math.sign(wide) : Math.sign(out) || 1
    let side = lerp(wide, middle, ease(0.25, 1, rider.tuck))
    if (late > 1.5 && k < 0.9) side = hand * Math.max(Math.abs(side), 4.4 + Math.min(4, late * 0.5))
    const x = position.x + c * side - s * front
    const z = position.z - s * side - c * front
    if (Math.abs(along) < 6.5 && Math.abs(out) < 7 && Math.sign(out) !== Math.sign(side) && !racing) wish = Math.max(wish, position.y + 4.8)
    let goal = Math.max(bounds[0], Math.min(bounds[1], wish))
    const near = Math.hypot(x - spot[0], z - spot[2])
    if (near > 9) {
      const over = field.cover(spot[0], spot[2], 2.4)
      goal = Math.max(goal, field.floor(spot[0], spot[2]) + Math.min(60, over) + 2)
    }
    if (Math.abs(rider.rise - goal) > 60) rider.rise = goal
    rider.rise += clamp((goal - rider.rise) * 5, -5, 9) * dt
    aim[0] = x
    aim[1] = rider.rise
    aim[2] = z
    pace[0] = velocity.x + this.#bend * (z - position.z) * 0.8
    pace[1] = clamp(velocity.y, -6, 6) * 0.6
    pace[2] = velocity.z - this.#bend * (x - position.x) * 0.8
    return open
  }

  #roam(rider: Rider, dt: number, time: number) {
    const { body, seed } = rider
    const { flyer } = body
    const { ctx, field, wild } = this.#realm
    const [ax, ay, az] = this.#anchor
    const { spot } = flyer
    const index = this.riders.indexOf(rider)
    rider.sweep += dt * (0.21 + index * 0.034)
    const near = wild ? NEAR[0] + index * 10 : FAR[0] + index * 18
    const far = wild ? NEAR[1] + index * 12 : FAR[1] + index * 12
    const t = rider.sweep
    let speed = BRISK.cruise + index * 1.4 + Math.sin(t * 1.7 + seed * 9) * 2.5
    const other = rider.chasing >= 0 ? this.riders[rider.chasing] : null
    if (rider.chase > 0 && other && other.act === 'roam') {
      rider.chase -= dt
      const { spot: ahead, velocity } = other.body.flyer
      aim[0] = ahead[0] - velocity[0] * 0.35 + Math.sin(time * 1.7) * 4
      aim[1] = ahead[1] + 2 + Math.sin(time * 1.1) * 2
      aim[2] = ahead[2] - velocity[2] * 0.35
      const gap = Math.hypot(aim[0] - spot[0], aim[1] - spot[1], aim[2] - spot[2])
      speed = other.body.flyer.speed + clamp((gap - 9) * 0.6, -4, 9)
      if (gap < 9) {
        aim[0] += velocity[0]
        aim[1] += velocity[1]
        aim[2] += velocity[2]
      }
    } else {
      rider.chasing = -1
      const turn = this.#view + Math.sin(t) * 1.9 + Math.sin(t * 0.37 + seed * 5) * 0.8
      const away = lerp(near, far, 0.5 + 0.5 * Math.sin(t * 0.61 + seed * 3))
      aim[0] = ax - Math.sin(turn) * away
      aim[2] = az - Math.cos(turn) * away
      const base = Math.max(field.floor(aim[0], aim[2]), Math.min(ay, 60))
      aim[1] = base + (wild ? 13 : 30) + index * 3 + Math.sin(t * 0.83 + seed * 5) * (wild ? 8 : 11)
      const gap = Math.hypot(aim[0] - spot[0], aim[2] - spot[2])
      const rush = Math.max(0, ctx.car.speed - 8) * 0.55
      speed += rush + clamp((gap - 40) * 0.12, 0, 13)
      if (gap < 16) {
        aim[0] = spot[0] - Math.sin(flyer.yaw + 0.5) * 20
        aim[2] = spot[2] - Math.cos(flyer.yaw + 0.5) * 20
      }
    }
    outside(aim, CLOSED.aim)
    flyer.steer(aim[0], aim[1], aim[2], speed, dt)
    body.wish.fan = clamp(0.35 + Math.abs(flyer.turning) * 0.4 - flyer.pressed * 0.04, 0.2, 1)
    const push = clamp(0.55 + flyer.pitch * 1.4 + flyer.pressed * 0.05, 0.06, 1.15)
    const glide = Math.sin(time * 0.43 + seed * 11) > 0.35 && flyer.pitch < 0.12 ? 0.08 : push
    body.wish.power = flyer.busy ? 0.5 : glide
    const gap = Math.hypot(ctx.car.position.x - spot[0], ctx.car.position.y - spot[1], ctx.car.position.z - spot[2])
    if (gap < 90 && Math.sin(time * 0.31 + seed * 7) > -0.2 && !flyer.busy) {
      if (body.gaze(ctx.car.position.x, ctx.car.position.y + 0.5, ctx.car.position.z, 0.9) > 2) body.wish.lookYaw = clamp(flyer.turning * 0.5, -0.6, 0.6)
    } else body.wish.lookYaw = clamp(flyer.turning * 0.55, -0.7, 0.7)
    rider.trick -= dt
    if (rider.trick < 0) {
      rider.trick = 7 + body.random() * 13
      const loop = body.random() < 0.55
      if (flyer.speed > 12 && flyer.pitch > -0.35 && Math.abs(flyer.roll) < 0.9 && flyer.clearing(24, loop ? 21 : 4)) {
        flyer.perform(loop ? 'loop' : 'roll', flyer.turning > 0 ? 1 : -1)
        if (gap < 120) this.#chirp(rider, 0.6)
      } else rider.trick = 1.5
    }
    rider.next -= dt
    rider.tired = Math.max(0, rider.tired - dt)
    if (rider.next < 0 && !flyer.busy) this.#idea(rider, gap)
    if ((this.#shut ? Math.hypot(ax - spot[0], az - spot[2]) : gap) > LOST && this.#realm.hidden(spot[0], spot[1], spot[2], 6)) this.#scatter(rider)
  }

  #idea(rider: Rider, gap: number) {
    const { body } = rider
    const { ctx, wild, raid } = this.#realm
    const { car } = ctx
    rider.next = 3 + body.random() * 6
    if (this.#shut) rider.called = false
    if (rider.called) return this.#call(rider)
    if (raid) return
    if (!this.#shut && this.#still > 5 && this.#visited < 0 && gap < 260 && !car.afloat && this.#beside(rider)) {
      this.#visited = 55
      this.#enter(rider, 'land')
      return
    }
    if (!this.#shut && this.#cruising > 2.5 && this.#raced < 0 && gap < 170 && car.speed < 34) {
      this.#raced = 38 + body.random() * 25
      this.#enter(rider, 'race')
      rider.rise = car.position.y + LANE.up
      rider.held = 0
      this.#chirp(rider, 0.8)
      return
    }
    const dice = body.random()
    if (dice < 0.4 && this.#gate(rider)) return
    if (dice < (wild ? 0.7 : 0.55) && this.riders.filter(({ act }) => act === 'perch' || act === 'land').length < 2 && this.#choose(rider)) return
    const prey = this.riders.findIndex((other) => other !== rider && other.act === 'roam' && other.chasing < 0 && Math.hypot(other.body.flyer.spot[0] - body.flyer.spot[0], other.body.flyer.spot[2] - body.flyer.spot[2]) < 120)
    if (prey >= 0) {
      rider.chasing = prey
      rider.chase = 8 + body.random() * 7
    }
  }

  #through(rider: Rider, dt: number) {
    const { flyer, wish } = rider.body
    const { x, y, z, ax, az } = GATES[rider.hand]
    const { spot } = flyer
    const way = rider.way
    const along = ((spot[0] - x) * ax + (spot[2] - z) * az) * way
    wish.power = 0.95
    wish.fan = 0.3
    if (rider.held === 0) {
      const back = RUN + 14
      flyer.steer(x - ax * way * back, y + 3, z - az * way * back, 17, dt)
      const gap = Math.hypot(spot[0] - (x - ax * way * back), spot[2] - (z - az * way * back))
      const line = Math.atan2(-ax * way, -az * way)
      if (gap < 15) rider.held = Math.abs(wrapAngle(line - flyer.yaw)) < 1.5 ? 1 : 0
      if (gap < 15 && !rider.held) rider.held = 0.5
      if (rider.clock > 24) this.#enter(rider, 'roam')
      return
    }
    if (rider.held === 0.5) {
      flyer.steer(x - ax * way * (RUN + 60), y + 8, z - az * way * (RUN + 60), 14, dt)
      if (Math.hypot(spot[0] - (x - ax * way * (RUN + 60)), spot[2] - (z - az * way * (RUN + 60))) < 18) rider.held = 1
      if (rider.clock > 30) this.#enter(rider, 'roam')
      return
    }
    const off = Math.hypot((spot[0] - x) * az, (spot[2] - z) * ax)
    const lean = Math.abs(wrapAngle(Math.atan2(-ax * way, -az * way) - flyer.yaw))
    const straight = off < 2 && Math.abs(spot[1] - y) < 2.4
    if ((along > -36 && along < 0 && off > 5) || (along > -24 && along < 0 && !straight) || rider.clock > 30) return this.#enter(rider, 'roam')
    flyer.trusted = along > 26 ? false : along > -36 || (off < 9 && lean < 0.9)
    const reach = along < -36 ? 15 : 19
    flyer.steer(x + ax * way * Math.min(along + reach, 80), y, z + az * way * Math.min(along + reach, 80), lerp(15, 25, ease(-30, 6, along)), dt)
    if (along > -5 && along < 7) {
      wish.power = 0
      wish.fold = 0.5
      wish.fan = 0
    }
    if (along > 32) {
      this.#chirp(rider, 0.9)
      this.#realm.tell('brasa', 'gate', spot[0], spot[1], spot[2])
      this.#enter(rider, 'roam')
      rider.trick = 0.6
    }
  }

  #land(rider: Rider, dt: number) {
    const { body, spot: goal } = rider
    const { flyer, wish } = body
    const { spot } = flyer
    const s = Math.sin(goal.yaw)
    const c = Math.cos(goal.yaw)
    const feet = goal.y + FEET
    const dx = goal.x - spot[0]
    const dy = feet - spot[1]
    const dz = goal.z - spot[2]
    const flat = Math.hypot(dx, dz)
    const gap = Math.hypot(flat, dy)
    wish.power = 0.8
    if (rider.held === 0) {
      const back = goal.ground ? 13 : 20
      const px = goal.x + s * back
      const pz = goal.z + c * back
      const py = feet + (goal.ground ? 6 : 7)
      const far = Math.hypot(px - spot[0], py - spot[1], pz - spot[2])
      flyer.steer(px, py + clamp(far - 20, 0, 40) * 0.12, pz, clamp(far * 0.5, 9.5, 20), dt)
      wish.fan = 0.6
      if (far < 9 || (gap < 17 && flat > 5 && spot[1] > feet + 2)) rider.held = 1
      if (rider.clock > 26) this.#enter(rider, 'roam')
      return
    }
    const slow = Math.min(9.5, 0.9 + flat * 0.8)
    const lift = goal.ground ? 0.42 : 0.3
    const high = feet + Math.min(8, Math.max(0, flat - 0.7) * lift)
    if (gap > 0.9) {
      const vx = flat > 0.05 ? (dx / flat) * slow : 0
      const vz = flat > 0.05 ? (dz / flat) * slow : 0
      const vy = clamp((high - spot[1]) * 1.8, -5, 5)
      flyer.join(spot[0] + vx * 0.25, spot[1] + vy * 0.25, spot[2] + vz * 0.25, vx, vy, vz, goal.yaw, dt)
    } else flyer.join(goal.x, feet - 0.1, goal.z, 0, -0.5, 0, goal.yaw, dt, 1.4)
    wish.flare = ease(9, 2.5, flat) * 0.85
    wish.fan = 1
    wish.drop = ease(10, 3, flat)
    wish.legs = ease(9, 2, flat)
    wish.power = lerp(0.55, 1.2, ease(9, 3, flat))
    body.gaze(goal.x - s * 3, goal.y, goal.z - c * 3, 0.8)
    if (goal.ground && (Math.abs(this.#realm.ctx.car.speed) > 4 || Math.hypot(this.#realm.ctx.car.position.x - goal.x, this.#realm.ctx.car.position.z - goal.z) > 14)) return this.#enter(rider, 'roam')
    if (gap < 0.3) {
      this.#enter(rider, 'perch')
      body.springs.kick(3, 7.5)
      rider.stay = goal.ground ? 11 + body.random() * 5 : 14 + body.random() * 18
      rider.spell = 0.9
      rider.pastime = 'look'
      const { mist } = this.#realm
      for (let i = 0; i < 5; i++) mist.puff(goal.x + Math.cos(i * 1.26) * 0.8, goal.y + 0.1, goal.z + Math.sin(i * 1.26) * 0.8, Math.cos(i * 1.26) * 1.6, 0.5, Math.sin(i * 1.26) * 1.6, 0.42, 0.7)
      this.#realm.sound('soft', goal.x, goal.y, goal.z, 0.4, 0.8, 9)
      if (goal.ground) this.#realm.tell('brasa', 'visit', spot[0], spot[1], spot[2])
    } else if (rider.clock > 40) this.#enter(rider, 'roam')
  }

  #perch(rider: Rider, dt: number) {
    const { body, spot: goal } = rider
    const { flyer, wish, random } = body
    const { spot, velocity } = flyer
    const { car } = this.#realm.ctx
    const soft = damp(9, dt)
    spot[0] += (goal.x - spot[0]) * soft
    spot[1] += (goal.y + FEET - spot[1]) * soft
    spot[2] += (goal.z - spot[2]) * soft
    velocity.fill(0)
    flyer.speed *= Math.exp(-6 * dt)
    flyer.pitch *= Math.exp(-6 * dt)
    flyer.roll *= Math.exp(-6 * dt)
    flyer.climbing *= Math.exp(-6 * dt)
    body.stand(Math.min(1, body.standing + dt * 4.5))
    const x = car.position.x - spot[0]
    const z = car.position.z - spot[2]
    const near = Math.hypot(x, z)
    let turn = 0
    if (goal.ground) turn = clamp(wrapAngle(Math.atan2(-x, -z) - flyer.yaw), -1, 1)
    else if (rider.pastime === 'car' && near < 120) turn = clamp(wrapAngle(Math.atan2(-x, -z) - flyer.yaw), -0.7, 0.7) * 0.5
    turn = Math.abs(turn) < 0.12 ? 0 : clamp(turn * 1.6, -1.2, 1.2)
    flyer.turning += (turn - flyer.turning) * damp(6, dt)
    flyer.yaw = wrapAngle(flyer.yaw + flyer.turning * dt)
    if (Math.abs(flyer.turning) > 0.25 && Math.sin(rider.clock * 13) > 0.97) body.springs.kick(3, 1.8)
    Object.assign(wish, { power: 0, fold: 1, fan: 0.12, lean: 0.16, legs: 0, drop: 0, ears: 0.2, squint: 0.2 })
    rider.spell -= dt
    if (rider.spell < 0) {
      const list = goal.ground ? VISITING : PERCHED
      rider.pastime = list[Math.floor(random() * list.length)]
      rider.spell = 1.8 + random() * 2.4
      rider.hand = random() < 0.5 ? -1 : 1
      if (rider.pastime === 'shake') {
        body.shake = 1
        rider.spell = 1.3
      }
      if (goal.ground && rider.pastime === 'car') this.#chirp(rider, 0.7)
    }
    this.#idle(rider)
    const startled = goal.ground && (Math.abs(car.speed) > 3 || near > 12)
    if (rider.clock > rider.stay || startled || (!goal.ground && near > 330)) {
      this.#enter(rider, 'leap')
      if (startled) this.#chirp(rider, 1)
    }
  }

  #idle(rider: Rider) {
    const { body, hand, clock } = rider
    const { wish } = body
    const { car } = this.#realm.ctx
    const drift = Math.sin(clock * 0.9 + rider.seed * 6)
    switch (rider.pastime) {
      case 'look':
        wish.lookYaw = Math.sign(drift) * 0.9 * hand
        wish.lookPitch = 0.1
        break
      case 'car':
        body.gaze(car.position.x, car.position.y + 0.6, car.position.z)
        wish.tilt = 0.32 * hand
        wish.ears = 0.9
        wish.squint = 0
        break
      case 'mirror':
        body.gaze(car.position.x, car.position.y + 0.2, car.position.z)
        wish.lookYaw += Math.sin(clock * 2.1) * 0.35
        wish.tilt = Math.sin(clock * 2.1) * 0.5
        wish.lean = -0.1
        wish.crouch = 0.45
        wish.ears = 0.6
        break
      case 'sniff':
        body.gaze(car.position.x, car.position.y - 0.4, car.position.z)
        wish.lean = -0.16
        wish.crouch = 0.3
        wish.jaw = Math.max(0, Math.sin(clock * 9)) * 0.12
        break
      case 'wing':
        wish.open = hand
        wish.lookYaw = -1.55 * hand
        wish.lookPitch = 0.25
        wish.tilt = -0.2 * hand
        wish.squint = 0.38
        break
      case 'preen':
        wish.lookYaw = -1.7 * hand
        wish.lookPitch = -0.75 + Math.sin(clock * 6) * 0.1
        wish.jaw = 0.12 + Math.max(0, Math.sin(clock * 11)) * 0.16
        wish.squint = 0.7
        break
      case 'stretch':
        wish.fold = 0
        wish.lean = 0.35
        wish.fan = 1
        wish.jaw = 0.9
        wish.squint = 0.9
        wish.lookPitch = 0.5
        break
      case 'tail':
        wish.fan = 1
        wish.lookYaw = 1.75 * hand
        wish.lookPitch = -0.1
        wish.tilt = 0.2 * hand
        break
      case 'doze':
        wish.squint = 1
        wish.lookPitch = -0.7
        wish.lookYaw = 0.5 * hand
        wish.crouch = 0.6
        wish.ears = -0.5
        break
      default:
        wish.squint = 0.8
    }
  }

  #leap(rider: Rider, dt: number) {
    const { body } = rider
    const { flyer, wish } = body
    const { spot } = flyer
    const wind = 0.46
    if (rider.clock < wind) {
      const k = rider.clock / wind
      Object.assign(wish, { power: 0, fold: 1 - ease(0.1, 0.7, k), crouch: ease(0, 0.8, k) * 1.25, lean: 0.28 * k, ears: 1, fan: 0.7, squint: 0 })
      wish.open = 0
      flyer.turning *= Math.exp(-6 * dt)
      return
    }
    if (body.standing > 0.95) {
      body.springs.kick(3, -9)
      this.#realm.sound('leap', spot[0], spot[1], spot[2], 0.22, 0.7, 10)
    }
    body.stand(Math.max(0, body.standing - dt * 3.4))
    const s = Math.sin(flyer.yaw)
    const c = Math.cos(flyer.yaw)
    const t = rider.clock - wind
    const out = Math.min(13, 4 + t * 12)
    flyer.join(spot[0] - s * out * 0.4, spot[1] + 7 * 0.4, spot[2] - c * out * 0.4, -s * out, 7.5 - t * 2, -c * out, flyer.yaw, dt, 1.2)
    Object.assign(wish, { power: 1.3, fold: 0, fan: 0.8, legs: 0.2, lookPitch: 0.2, pace: 1.12 })
    if (t > 0.95) {
      const scared = rider.fear > 0
      this.#enter(rider, scared ? 'flee' : 'roam')
      if (scared) flyer.release()
      else if (rider.called) rider.next = 0.4
    }
  }

  #accompany(rider: Rider, dt: number, time: number) {
    const { body } = rider
    const { flyer, wish } = body
    const { spot } = flyer
    const { car } = this.#realm.ctx
    const racing = rider.act === 'race'
    const pause = !racing && Math.abs(car.speed) < 3
    const ahead = racing ? LANE.ahead + Math.sin(time * 0.7) * 4 : pause ? 3.6 : SEAT.ahead + Math.sin(time * 0.9) * 0.5
    const wide = racing ? Math.sin(time * 1.25 + rider.seed * 4) * 4.2 : rider.side * (SEAT.side + Math.sin(time * 1.1) * 0.35)
    const up = racing ? LANE.up + Math.sin(time * 1.9) * 1.1 : SEAT.up + Math.sin(time * 1.4) * 0.25 + (car.afloat ? 0.5 : 0)
    const open = this.#seat(rider, ahead, wide, up, racing ? LANE.half : SEAT.half, dt)
    const gap = Math.hypot(aim[0] - spot[0], aim[1] - spot[1], aim[2] - spot[2])
    flyer.haste = 1.35
    body.gaze(car.position.x, car.position.y + 0.7, car.position.z, racing ? (Math.sin(time * 0.8) > 0.1 ? 1 : 0) : 1)
    wish.fan = 0.45
    if (gap > 30) {
      rider.hover = 0
      flyer.steer(aim[0] + pace[0] * 1.3, Math.max(aim[1] + clamp(gap - 34, 0, 40) * 0.16, aim[1]), aim[2] + pace[2] * 1.3, Math.hypot(pace[0], pace[2]) + 14, dt)
      wish.power = 1
    } else {
      if (rider.hover === 0) rider.hover = 1
      flyer.join(aim[0], aim[1], aim[2], pace[0], pace[1], pace[2], pause ? Math.atan2(spot[0] - car.position.x, spot[2] - car.position.z) : this.#heading, dt, ease(32, 6, gap) * 0.6 + 0.4)
      wish.power = clamp(0.62 + flyer.pressed * 0.04 + (aim[1] - spot[1]) * 0.12 + (pause ? 0.45 : 0), 0.12, 1.2)
      wish.flare = pause ? 0.75 : clamp(-flyer.pressed * 0.05, 0, 0.6)
      wish.legs = pause ? 0.35 : 0
      wish.fan = clamp(0.4 - flyer.pressed * 0.08, 0.2, 1)
    }
    const lost = rider.clock > (racing ? 26 : rider.act === 'come' ? 17 : 34)
    if (!open && rider.rise > car.position.y + 14) return this.#enter(rider, 'show')
    if (racing) {
      if (gap < 7) rider.held += dt
      if (rider.held > 13 || lost || car.speed < 5) {
        if (rider.held > 6) this.#realm.tell('brasa', 'race', spot[0], spot[1], spot[2])
        this.#enter(rider, 'show')
      }
      return
    }
    if (rider.act === 'come') {
      if (gap < 1.9) {
        const { clock } = rider
        this.#enter(rider, 'side')
        rider.clock = Math.min(2, clock * 0)
        this.#chirp(rider, 0.8)
        this.#realm.tell('brasa', 'answer', spot[0], spot[1], spot[2])
      } else if (lost) this.#enter(rider, 'show')
      return
    }
    if (gap < 4.5 && rider.tuck < 0.4) rider.held += dt
    if (rider.held > COMPANY) {
      this.#realm.tell('brasa', 'side', spot[0], spot[1], spot[2])
      rider.tired = 30
      this.#enter(rider, 'show')
    } else if (lost) this.#enter(rider, 'show')
  }

  #show(rider: Rider, dt: number) {
    const { body } = rider
    const { flyer, wish } = body
    const { spot } = flyer
    const { velocity } = this.#realm.ctx.car
    const s = Math.sin(this.#heading)
    const c = Math.cos(this.#heading)
    const flat = Math.min(34, Math.hypot(velocity.x, velocity.z))
    const t = rider.clock
    const rush = Math.max(10, flat + 7)
    const out = rider.side * 2.2
    flyer.haste = 1.35
    flyer.join(spot[0] + (-s * rush + c * out) * 0.3, spot[1] + 2.6, spot[2] + (-c * rush - s * out) * 0.3, -s * rush + c * out, 6.5, -c * rush - s * out, this.#heading, dt)
    Object.assign(wish, { power: 1.25, fan: 0.6, ears: 0.6 })
    if (t > 1.3) {
      this.#enter(rider, 'roam')
      rider.next = 9 + body.random() * 8
      if (flyer.clearing(24, 5)) {
        flyer.perform('roll', rider.side > 0 ? -1 : 1)
        this.#chirp(rider, 1)
      } else rider.trick = 0.5
    }
  }

  #part(rider: Rider) {
    const { spot } = rider.body.flyer
    const { x, z } = nearest(spot[0], spot[2])
    rider.called = false
    this.scare(rider, spot[0] - x * CLOSED.away, spot[2] - z * CLOSED.away, CLOSED.fear)
  }

  update(dt: number, time: number) {
    if (!this.#begun) this.settle()
    this.#watch(dt)
    for (const rider of this.riders) {
      const { body, rover, act, spot: seat } = rider
      rider.clock += dt
      if (this.#shut && (TIED.includes(act) || (seat.ground && (act === 'land' || act === 'perch')))) this.#part(rider)
      body.easy()
      switch (rider.act) {
        case 'gate':
          this.#through(rider, dt)
          break
        case 'land':
          this.#land(rider, dt)
          break
        case 'perch':
          this.#perch(rider, dt)
          break
        case 'leap':
          this.#leap(rider, dt)
          break
        case 'come':
        case 'side':
        case 'race':
          this.#accompany(rider, dt, time)
          break
        case 'show':
          this.#show(rider, dt)
          break
        case 'flee':
          this.#flee(rider, dt)
          break
        case 'raid':
          this.#raid(rider, dt)
          break
        case 'snared':
          this.#tangled(rider, dt)
          break
        case 'rise':
          this.#rise(rider, dt)
          break
        default:
          this.#roam(rider, dt, time)
      }
      if (rider.act !== 'perch' && rider.act !== 'leap' && body.standing > 0) body.stand(Math.max(0, body.standing - dt * 3))
      if (rider.act !== 'snared') rider.snare.update(body.flyer, dt)
      body.update(dt)
      const { spot } = body.flyer
      rover.x = spot[0]
      rover.y = spot[1]
      rover.z = spot[2]
    }
  }

  show() {
    for (const { body, snare } of this.riders) {
      body.show(this.#realm.stage)
      snare.show(this.#realm.stage)
    }
  }

  dispose() {
    this.#off()
  }
}

