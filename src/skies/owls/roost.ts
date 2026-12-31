import type { MagicName, MagicOptions } from '../../audio/magic.ts'
import { Mode } from '../../wings/birds/bird.ts'
import { clamp, damp, seeded } from '../../wings/math.ts'
import { Route } from '../../wings/sky/route.ts'
import type { Stage } from '../draw/stage.ts'
import { rest, span, wayOf, type Link, type Seat, type Spot, type WayId } from '../ways.ts'
import type { ActId } from './acts.ts'
import { Owl, owlBones, type Breed, type OwlBones } from './owl.ts'

export interface Eye {
  x: number
  y: number
  z: number
}

export interface Scene {
  car: Eye
  pace: number
  eye: Eye
  train: Eye | null
  gate: (Eye & { shut: boolean }) | null
  calm: boolean
  here: ReadonlySet<string> | null
  say: (name: MagicName, options: MagicOptions) => unknown
}

const MOST = 48
const TOWER = { x: 258.6, z: 119, near: 14 }
const FULL = 0.8
const PATROL: readonly (readonly [WayId, Breed, number])[] = [['owlA', 'judge', 0.1], ['owlA', 'post', 0.6], ['owlB', 'post', 0.3]]
const TRAVELLERS = 4
const PATROLLING = 6.8
const HEED = 62
const NEAR = 9
const LOUD = 48
const RAIL = 46
const LATE = 12
const TICK = 0.1
const FIRST = { x: 193, z: 5.4 }
const IDLE: readonly (readonly [ActId, number])[] = [['preen', 0.26], ['stretch', 0.42], ['nod', 0.55], ['hoot', 0.7], ['tilt', 0.8], ['shuffle', 0.9]]
const spot = new Float32Array(3)

export class Dweller {
  readonly owl: Owl
  readonly late: boolean
  seat = -1
  sleepy: number
  awake = 0
  next: number
  horns = 0
  route: Route | null = null
  along = 0
  to = -1
  loop = false
  gone = 0
  lag = 0
  shift = new Float32Array(3)
  stay: number

  constructor(owl: Owl, sleepy: number) {
    this.owl = owl
    this.late = owl.breed === 'owlet'
    this.sleepy = sleepy
    this.next = 1 + owl.random() * 7
    this.stay = 8 + owl.random() * 40
  }
}

export class Roost {
  readonly all: Dweller[] = []
  readonly seats: Seat[]
  readonly links: Link[][]
  readonly #trail = new Float32Array(LATE * 3)
  #head = 0
  #due = 0
  #random = seeded(4217)
  #turn = 0
  #hoot = 6
  #clock = 0
  #horns = 0
  #hush = 0

  constructor(points: readonly Spot[], stage: Stage) {
    const { seats, links } = rest(points)
    this.seats = seats
    this.links = links
    const bones: Record<Breed, OwlBones> = { post: owlBones(stage, 'post'), judge: owlBones(stage, 'judge'), owlet: owlBones(stage, 'owlet') }
    const open = seats.map((_, i) => i).filter((i) => seats[i].open)
    const front = [...open].sort((a, b) => span(seats[a].x - FIRST.x, seats[a].z - FIRST.z) - span(seats[b].x - FIRST.x, seats[b].z - FIRST.z)).slice(0, 2)
    const home = open.filter((i) => !front.includes(i) && span(seats[i].x - TOWER.x, seats[i].z - TOWER.z) < TOWER.near)
    const others = open.filter((i) => !front.includes(i) && !home.includes(i)).map((i) => ({ i, luck: this.#random() })).sort((a, b) => a.luck - b.luck).map(({ i }) => i)
    const count = Math.min(MOST - PATROL.length, Math.ceil(open.length * FULL))
    let seed = 11
    for (const [n, i] of [...front, ...home, ...others].slice(0, count).entries()) {
      const luck = this.#random()
      const breed: Breed = n === 0 ? 'post' : n === 1 ? 'judge' : luck < 0.58 ? 'post' : luck < 0.78 ? 'judge' : 'owlet'
      const dweller = new Dweller(new Owl(breed, bones[breed], seed++, n < 2 ? 0 : undefined), n < 2 ? 0 : this.#random())
      this.#sit(dweller, i)
      this.all.push(dweller)
    }
    for (const [way, breed, from] of PATROL) {
      const dweller = new Dweller(new Owl(breed, bones[breed], seed++), 0)
      dweller.route = wayOf(way)
      dweller.loop = true
      dweller.along = from * dweller.route.length
      dweller.route.at(dweller.along, spot)
      dweller.owl.soar(spot[0], spot[1], spot[2], 0)
      this.all.push(dweller)
    }
  }

  #sit(dweller: Dweller, i: number) {
    const seat = this.seats[i]
    seat.taken = true
    dweller.seat = i
    dweller.owl.sit(seat.x, seat.y, seat.z, seat.yaw, seat)
    if (dweller.sleepy > 0.62) {
      dweller.owl.drowsy = dweller.sleepy
      dweller.owl.play('sleep')
    }
  }

  get flying() {
    let count = 0
    for (const { owl } of this.all) if (owl.mode !== Mode.Perched) count++
    return count
  }

  horn(x: number, y: number, z: number) {
    this.#horns = this.#hush > 0 ? this.#horns + 1 : 1
    this.#hush = 5
    for (const dweller of this.all) {
      const { owl } = dweller
      if (owl.mode !== Mode.Perched || span(owl.x - x, owl.y - y, owl.z - z) > LOUD) continue
      owl.drowsy = 0
      dweller.awake = 14 + owl.random() * 10
      if (this.#horns >= 3 && owl.breed !== 'judge' && this.#depart(dweller)) continue
      owl.play('watch')
      owl.play(owl.breed === 'judge' && this.#horns > 1 ? 'huff' : 'puff')
    }
  }

  startle(x: number, y: number, z: number, reach: number) {
    for (const dweller of this.all) {
      const { owl } = dweller
      if (owl.mode !== Mode.Perched || span(owl.x - x, owl.y - y, owl.z - z) > reach) continue
      owl.drowsy = 0
      dweller.awake = 20
      if (!this.#depart(dweller)) owl.play('startle')
    }
  }

  #depart(dweller: Dweller) {
    const { owl, seat } = dweller
    const ways = this.links[seat]
    if (!ways?.length || owl.mode !== Mode.Perched) return false
    const from = Math.floor(this.#random() * ways.length)
    for (let k = 0; k < ways.length; k++) {
      const { to, points } = ways[(from + k) % ways.length]
      const goal = this.seats[to]
      if (goal.taken || !goal.open) continue
      goal.taken = true
      const start = this.seats[seat]
      dweller.route = new Route([[start.x, start.y + 0.7, start.z], ...points, [goal.x, goal.y + 0.7, goal.z]], false, 0.8)
      dweller.to = to
      dweller.along = 0
      dweller.gone = 0
      const [ax, , az] = points[0]
      owl.play('watch')
      owl.leap(Math.atan2(start.x - ax, start.z - az), 0.7)
      return true
    }
    return false
  }

  #fly(dweller: Dweller, dt: number, scene: Scene) {
    const { owl } = dweller
    const route = dweller.route!
    if (owl.mode === Mode.Leaping) return
    if (owl.mode === Mode.Landing) return
    if (owl.mode === Mode.Perched) {
      dweller.route = null
      dweller.seat = dweller.to
      dweller.stay = 14 + owl.random() * 50
      dweller.next = 2 + owl.random() * 5
      this.#welcome(dweller)
      return
    }
    const { shift } = dweller
    if (!dweller.loop && dweller.gone === 0) {
      dweller.along = 1.6
      route.at(dweller.along, spot)
      shift[0] = owl.x - spot[0]
      shift[1] = owl.y - spot[1]
      shift[2] = owl.z - spot[2]
      this.seats[dweller.seat].taken = false
      if (span(owl.x - scene.eye.x, owl.z - scene.eye.z) < 26) scene.say('owlWings', { position: owl })
    }
    dweller.gone += dt
    const left = dweller.loop ? 1e3 : route.length - dweller.along
    const pace = dweller.loop ? PATROLLING : Math.min(owl.habit.cruise * 1.06, 4.6 + dweller.gone * 3.4, 3.8 + left * 0.42)
    dweller.along += pace * dt
    const keep = Math.exp(-dweller.gone * 2.6)
    route.at(dweller.along, spot)
    const before = owl.y
    const burst = Math.sin(owl.clock * 0.8 + owl.size * 20) + 0.5 * Math.sin(owl.clock * 1.9)
    const y = spot[1] + shift[1] * keep
    const climb = dt > 0 ? (y - before) / (pace * dt) : 0
    const power = clamp((burst > (owl.breed === 'owlet' ? -2 : 0.1) ? 0.72 : 0.04) + climb * 2.2 + (dweller.gone < 1.4 && !dweller.loop ? 0.6 : 0), 0.03, 1.15)
    if (dt > 0) owl.drift(spot[0] + shift[0] * keep, y, spot[2] + shift[2] * keep, owl.power + (power - owl.power) * damp(5, dt), dt)
    if (dweller.loop) {
      if (dweller.along > route.length) dweller.along -= route.length
      return
    }
    if (left < 4.4) {
      owl.pitch = Math.max(owl.pitch, -0.3)
      owl.land(this.seats[dweller.to])
    }
  }

  #welcome({ owl }: Dweller) {
    for (const other of this.all) {
      if (other.owl === owl || other.owl.mode !== Mode.Perched || other.seat < 0) continue
      const mate = other.owl
      if (span(mate.x - owl.x, mate.y - owl.y, mate.z - owl.z) > 7) continue
      mate.drowsy = 0
      other.awake = 8
      const right = (owl.x - mate.x) * Math.cos(mate.yaw) - (owl.z - mate.z) * Math.sin(mate.yaw)
      mate.play('watch')
      mate.play('shuffle', right > 0 ? -1 : 1)
    }
  }

  #notice(dweller: Dweller, scene: Scene, dt: number) {
    const { owl, late } = dweller
    const { car, train } = scene
    dweller.awake -= dt
    let { x, y, z } = car
    if (late) {
      const o = this.#head * 3
      x = this.#trail[o]
      y = this.#trail[o + 1]
      z = this.#trail[o + 2]
    }
    let gap = span(x - owl.x, y - owl.y, z - owl.z)
    if (train) {
      const rail = span(train.x - owl.x, train.z - owl.z)
      if (rail < RAIL && rail < gap + 14) {
        x = train.x
        y = train.y + 2
        z = train.z
        gap = rail
        owl.drowsy = 0
        dweller.awake = Math.max(dweller.awake, 3)
      }
    }
    if (owl.act === 'sleep') {
      if (dweller.awake > 0 || (gap < 13 && scene.pace > 5)) {
        dweller.awake = Math.max(dweller.awake, 9)
        owl.drowsy = 0
        owl.play('watch')
        owl.blink()
      }
      return
    }
    if (owl.act === 'nod' || owl.act === 'preen' || owl.act === 'huff') return
    if (gap < HEED) {
      const flat = span(x - owl.x, z - owl.z)
      owl.look(Math.atan2(owl.x - x, owl.z - z), Math.atan2(y - owl.y, flat + 0.4), 0, 0.3)
    }
  }

  #muse(dweller: Dweller, scene: Scene, dt: number) {
    const { owl } = dweller
    dweller.next -= dt
    dweller.stay -= dt
    if (dweller.next > 0 || owl.act !== 'watch') return
    const { car, pace } = scene
    const gap = span(car.x - owl.x, car.y - owl.y, car.z - owl.z)
    dweller.next = 4 + owl.random() * 9
    if (gap < NEAR && pace < 1) return owl.play('tilt', owl.random() > 0.5 ? 1 : -1)
    if (dweller.sleepy > 0.62 && dweller.awake <= 0 && gap > 16) {
      owl.drowsy = dweller.sleepy
      return owl.play('sleep')
    }
    const luck = owl.random()
    for (const [act, upTo] of IDLE) {
      if (luck > upTo) continue
      if (act === 'hoot') return this.#call(owl, scene)
      if (act === 'nod' && gap < 30) return owl.blink(false)
      return owl.play(act, owl.random() > 0.5 ? 1 : -1)
    }
  }

  #call(owl: Owl, scene: Scene) {
    owl.play('hoot')
    if (this.#hoot > 0) return
    this.#hoot = 7 + this.#random() * 9
    const gap = span(owl.x - scene.eye.x, owl.y - scene.eye.y, owl.z - scene.eye.z)
    scene.say(gap < 70 ? 'hoot' : 'hootFar', { position: owl, rate: owl.breed === 'judge' ? 0.8 : owl.breed === 'owlet' ? 1.35 : 1 })
  }

  update(dt: number, scene: Scene) {
    this.#clock += dt
    this.#hoot -= dt
    this.#hush -= dt
    this.#due -= dt
    if (this.#due <= 0) {
      this.#due = TICK
      const o = this.#head * 3
      this.#trail[o] = scene.car.x
      this.#trail[o + 1] = scene.car.y
      this.#trail[o + 2] = scene.car.z
      this.#head = (this.#head + 1) % LATE
    }
    let away = 0
    for (const { route, loop } of this.all) if (route && !loop) away++
    if (away < TRAVELLERS) {
      const dweller = this.all[(this.#turn = (this.#turn + 1) % this.all.length)]
      if (!dweller.route && dweller.stay <= 0 && dweller.owl.calm && dweller.owl.drowsy < 0.5) this.#depart(dweller)
    }
    const { all } = this
    const tick = Math.floor(this.#clock * 60)
    for (let i = 0; i < all.length; i++) {
      const dweller = all[i]
      const { owl } = dweller
      dweller.lag += dt
      const gap = span(owl.x - scene.eye.x, owl.z - scene.eye.z)
      if (!dweller.route && gap > 42 && (tick + i) % (gap > 150 ? 8 : gap > 80 ? 5 : 3)) continue
      const step = Math.min(dweller.lag, 0.12)
      dweller.lag = 0
      if (dweller.route) this.#fly(dweller, step, scene)
      else {
        this.#notice(dweller, scene, step)
        this.#muse(dweller, scene, step)
      }
      owl.update(step)
    }
  }

  paint(stage: Stage, here: ReadonlySet<string> | null) {
    for (const { owl, seat, route } of this.all) if (route || !here || here.has(this.seats[seat].pack)) owl.paint(stage)
  }
}
