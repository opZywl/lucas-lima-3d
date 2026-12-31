import type { Material } from 'three/webgpu'
import { BONE } from '../../people/body/bones.ts'
import type { Order } from '../../people/draw/wardrobe.ts'
import { attitude, clamp, damp, rotate, seeded, wrapAngle } from '../../wings/math.ts'
import type { Route } from '../../wings/sky/route.ts'
import { Guest, type Crew } from '../draw/crew.ts'
import type { Stage } from '../draw/stage.ts'
import type { Scene } from '../owls/roost.ts'
import { span, type WayId } from '../ways.ts'
import { ACTS, Mind, heightOf, type Part as Role } from './acts.ts'
import type { Seat } from './cloth.ts'
import type { Good, Held } from './goods.ts'
import { sizeOf, type Weave } from './loom.ts'
import { Rug } from './rug.ts'

export interface Place {
  role: Role
  x: number
  z: number
  look: readonly [number, number]
  order: Order
  seed: number
}

export interface Load {
  weave: Weave
  way: WayId
  from: number
  speed: number
  up?: number
  seats: readonly Place[]
}

const SWAP = 27
const REACH = 300
const LOOK = 44
const CLOSE = 30
const NEAR = 60
const TOP = 0.012
const GRASP = { ahead: 0.085, up: 0.035 }
const NIGHT = ['hair:ring', 'beard:flow', 'hat:gorro']
const DAY = /^(foot|hair|beard|hat|eyes|gear):/
const here = [0, 0, 0]
const next = [0, 0, 0]
const later = [0, 0, 0]
const spot = [0, 0, 0]
const seat: Seat = { y: 0, pitch: 0, roll: 0 }
const held = new Float32Array(3)
const turned = new Float32Array(4)
const back = new Float32Array(4)

export class Passenger {
  readonly role: Role
  readonly guest: Guest
  readonly mind = new Mind()
  readonly x: number
  readonly z: number
  readonly yaw: number
  readonly high: number
  readonly cup = new Float32Array(3)
  holds: Held | null = null

  constructor({ role, x, z, look, order, seed }: Place) {
    this.role = role
    this.x = x
    this.z = z
    this.yaw = Math.atan2(x - look[0], z - look[1])
    const pose = role === 'doze' || role === 'peek' || role === 'scope' ? 'lie' : 'sitGround'
    this.guest = new Guest({ ...order, pose }, seed, false)
    if (role === 'doze') {
      const { names, look: suit } = this.guest
      names.splice(0, names.length, ...names.filter((name) => !DAY.test(name)), ...NIGHT)
      suit.hat = true
      suit.tuft = 1
    }
    const { tall, hips } = this.guest.look.shape
    this.high = heightOf(role, hips[1]) * tall
    this.guest.actor.play(ACTS[role](this.mind))
    this.cup.set([x - Math.sin(this.yaw) * 0.42 * tall, 0.52 * tall, z - Math.cos(this.yaw) * 0.42 * tall])
  }
}

export class Floater {
  readonly rug: Rug
  readonly route: Route
  readonly load: Load
  readonly folk: Passenger[]
  readonly goods: Good[] = []
  readonly random: () => number
  readonly spin = new Float32Array(4)
  along: number
  speed: number
  wish = 1
  most = Infinity
  quick = 2
  side = 0
  rise = 0
  extra = 0
  look = 0
  wag = 0
  nose = 0
  tail = 0
  brake = 0
  pull = 0
  rate = 0
  wave = 0
  away = 1e5
  car = 1e5
  clock: number
  #yaw = 0
  #pitch = 0
  #roll = 0
  #fresh = true
  #shown = false
  #top: number

  constructor(load: Load, route: Route, material: Material, seed: number) {
    this.load = load
    this.route = route
    this.rug = new Rug(load.weave, material)
    this.rug.spread = 0.5
    this.random = seeded(seed * 7001 + 5)
    this.clock = this.random() * 30
    this.along = load.from * route.length
    this.speed = load.speed
    this.folk = load.seats.map((place) => new Passenger(place))
    this.#top = sizeOf(load.weave).thick + TOP
  }

  greet(seconds: number) {
    this.wave = Math.max(this.wave, seconds)
  }

  #steer(dt: number) {
    const { route, load } = this
    const goal = Math.min(load.speed * this.wish, this.most)
    const before = this.speed
    this.speed += clamp(goal - this.speed, -1.3 * this.quick * dt, this.quick * dt)
    this.pull = dt > 0 ? (this.speed - before) / dt : 0
    this.brake += (clamp(-this.pull * 0.5, 0, 1) - this.brake) * damp(5, dt)
    this.along += this.speed * dt
    if (this.along > route.length) this.along -= route.length
    route.at(this.along, here)
    route.at(this.along + 2.4, next)
    route.at(this.along + 5.4, later)
    const run = span(next[0] - here[0], next[2] - here[2]) || 1
    const yaw = Math.atan2(here[0] - next[0], here[2] - next[2])
    this.rate = wrapAngle(Math.atan2(next[0] - later[0], next[2] - later[2]) - yaw) / 2.7
    if (this.#fresh) {
      this.#yaw = yaw
      this.#fresh = false
    }
    this.#yaw = wrapAngle(this.#yaw + wrapAngle(yaw - this.#yaw) * damp(3, dt))
    this.#pitch += (Math.atan2(next[1] - here[1], run) * 0.7 + 0.12 * this.brake - this.#pitch) * damp(2.4, dt)
    this.#roll += (clamp(this.rate * this.speed * 0.34, -0.26, 0.26) - this.#roll) * damp(2, dt)
  }

  update(dt: number, scene: Scene) {
    const { rug, clock } = this
    const { car, eye, calm } = scene
    this.clock += dt
    this.wave = Math.max(0, this.wave - dt)
    this.#steer(dt)
    const lively = calm ? 0.35 : 1
    const wag = this.wag * lively
    const c = Math.cos(this.#yaw)
    const s = Math.sin(this.#yaw)
    rug.x = here[0] + c * this.side
    rug.y = here[1] + (this.load.up ?? 0) + this.rise + 0.11 * lively * Math.sin(clock * 1.1)
    rug.z = here[2] - s * this.side
    rug.yaw = this.#yaw + this.look + 0.03 * lively * Math.sin(clock * 0.6) + wag * Math.sin(clock * 11)
    rug.pitch = this.#pitch + 0.02 * lively * Math.sin(clock * 0.9) + 0.3 * this.nose
    rug.roll = this.#roll + 0.025 * lively * Math.sin(clock * 0.7) - wag * 0.9 * Math.sin(clock * 11 + 0.7) + this.extra
    this.away = span(rug.x - eye.x, rug.y - eye.y, rug.z - eye.z)
    this.car = span(rug.x - car.x, rug.y - car.y, rug.z - car.z)
    this.#billow()
    for (const good of this.goods) good.update(dt, this, scene)
    for (const one of this.folk) {
      const { mind, guest, role } = one
      mind.wave += ((this.wave > 0 && role !== 'doze' ? 1 : 0) - mind.wave) * damp(8, dt)
      mind.cheer += ((this.wave > 0 && role === 'sip' ? 1 : 0) - mind.cheer) * damp(6, dt)
      if (role === 'scope' || role === 'peek') mind.keen += ((this.car < CLOSE ? 1 : 0) - mind.keen) * damp(5, dt)
      const near = this.car < LOOK && role !== 'doze' && (role !== 'study' || this.wave > 0)
      guest.actor.watch(car.x, car.y + 0.6, car.z, near ? 1 : 0)
    }
    rug.update(dt, calm)
    this.#shown = rug.place(eye.x, eye.y, eye.z, SWAP, REACH)
  }

  #billow() {
    const { rug, folk, brake, speed, clock } = this
    const { goal } = rug
    const loaded = folk.length > 0
    const lazy = 0.1 + 0.05 * Math.sin(clock * 0.8)
    rug.press = loaded ? 0.82 : 0
    rug.swell = (loaded ? 0.075 : 0.11) + speed * 0.004
    rug.ripple = 1.35
    rug.pace = 1.7 + speed * 0.42
    goal.left = goal.right = lazy + 0.85 * brake
    goal.front = lazy + 0.75 * brake + this.nose
    goal.back = lazy + 0.5 * brake + this.tail
    rug.corner = 0.06 + 0.3 * brake
    rug.point = 0.15 + 0.4 * brake
    rug.trail = -0.12 + 0.14 * Math.sin(clock * 5.3)
  }

  #put(x: number, y: number, z: number) {
    rotate(this.spin, 0, x, y, z, spot, 0)
    spot[0] += this.rug.x
    spot[1] += this.rug.y
    spot[2] += this.rug.z
  }

  paint(stage: Stage, crew: Crew, dt: number) {
    if (!this.#shown) return
    const { rug, spin } = this
    attitude(rug.yaw, rug.pitch, rug.roll, spin)
    if (this.goods.length) {
      rug.seat(0, 0, seat)
      this.#put(0, seat.y + this.#top, 0)
      for (const good of this.goods) good.paint(stage, spot[0], spot[1], spot[2], spin)
    }
    for (const one of this.folk) {
      rug.seat(one.x, one.z, seat)
      this.#put(one.x, seat.y + this.#top + one.high, one.z)
      const pitch = rug.pitch + seat.pitch * 0.6
      const roll = rug.roll + seat.roll * 0.6
      const s = Math.sin(one.yaw)
      const c = Math.cos(one.yaw)
      const nose = pitch * c - roll * s
      const lean = roll * c + pitch * s
      if (!crew.draw(one.guest, spot[0], spot[1], spot[2], rug.yaw + one.yaw, nose, lean, dt) || !one.holds || one.guest.away > NEAR) continue
      if (one.role === 'sip') this.#sip(one, one.holds, stage, crew, nose, lean)
      else {
        const wide = crew.turn(one.guest, BONE.head, turned)
        crew.spot(one.guest, BONE.head, 0, 1.425, -0.32, held)
        one.holds.hold(stage, held[0], held[1], held[2], wide * 1.1, turned)
      }
    }
  }

  #sip(one: Passenger, mug: Held, stage: Stage, crew: Crew, nose: number, lean: number) {
    const { rug, spin } = this
    const yaw = rug.yaw + one.yaw
    crew.spot(one.guest, BONE.handR, 0.64, 1.055, 0, held)
    held[0] -= Math.sin(yaw) * GRASP.ahead
    held[1] += GRASP.up
    held[2] -= Math.cos(yaw) * GRASP.ahead
    attitude(yaw + 0.5, nose + one.mind.drink * 0.85, lean, turned)
    mug.hold(stage, held[0], held[1], held[2], 1, turned)
    back[0] = -spin[0]
    back[1] = -spin[1]
    back[2] = -spin[2]
    back[3] = spin[3]
    rotate(back, 0, held[0] - rug.x, held[1] - rug.y, held[2] - rug.z, one.cup, 0)
  }
}
