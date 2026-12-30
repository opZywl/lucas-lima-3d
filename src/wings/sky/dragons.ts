import { Vector3 } from 'three/webgpu'
import type { Ctx } from '../../core/context.ts'
import type { Frame } from '../../types.ts'
import plan from '../data/route.json' with { type: 'json' }
import type { Stage } from '../draw/stage.ts'
import { clamp, ease, seeded, wrapAngle } from '../math.ts'
import type { Splash } from '../sea/splash.ts'
import { ADULT, CHILD, DRAGON_BONES, Dragon } from './dragon.ts'
import { GENTLE, Pilot, type Manner } from './pilot.ts'
import { Route } from './route.ts'

const BRISK: Manner = { cruise: 15.5, slow: 7, fast: 30, turn: 1.15, climb: 0.8, bank: 1.15 }
const SEATS = [
  { side: 17, up: -3, back: 5, seed: 0.31 },
  { side: -13, up: 5, back: 20, seed: 0.77 }
]
const LEAD_IN = 200
const HUB = 150
const PATIENCE = 4.5
const REST = 80
const ZONE = 34
const EARSHOT = 170
const GIRTH = 24

interface Child {
  body: Dragon
  pilot: Pilot
  spin: number
  next: number
}

export interface Place {
  name: string
  x: number
  z: number
}

const goal = [0, 0, 0]
const ahead = [0, 0, 0]
const watch = [0, 0, 0]
const tip = new Float32Array(3)

export class Dragons {
  readonly mother: Dragon
  readonly pilot = new Pilot(GENTLE)
  readonly children: Child[]
  readonly route = new Route(plan.points, true)
  along = 0
  path: Route = this.route
  #ctx: Ctx
  #stage: Stage
  #splash: Splash
  #visits: (Place & { route: Route })[]
  #random = seeded(77)
  #still = 0
  #rested = 30
  #wet = 0
  #begun = false
  #welcome = new Route(plan.greet, false)
  #seat = new Vector3()
  #leaving = 0
  #off: (() => void)[]

  constructor(ctx: Ctx, stage: Stage, splash: Splash, places: Place[]) {
    this.#ctx = ctx
    this.#stage = stage
    this.#splash = splash
    const bones = stage.bones('dragon', DRAGON_BONES)
    this.mother = new Dragon(ADULT, bones, 0)
    this.children = SEATS.map(({ seed }, i) => ({ body: new Dragon(CHILD, bones, i + 1), pilot: new Pilot(BRISK), spin: 0, next: 14 + seed * 30 }))
    this.#visits = places.filter(({ name }) => name === 'lookout' || name === 'summit').map((place) => ({ ...place, route: new Route(plan[place.name as 'lookout' | 'summit'], false) }))
    this.#off = [ctx.events.on('start', () => this.#greet()), ctx.events.on('horn', () => this.#answer())]
    this.settle()
  }

  #answer() {
    const { spot } = this.pilot
    const { position } = this.#ctx.car
    if (Math.hypot(spot[0] - position.x, spot[1] - position.y, spot[2] - position.z) > EARSHOT || this.mother.call > 0.2) return
    this.mother.call = 1
    this.#ctx.events.emit('dragon', { kin: 'mother', act: 'answer', position: { x: spot[0], y: spot[1], z: spot[2] } })
    for (const child of this.children) {
      child.body.call = 0.9
      if (child.spin <= 0) child.next = 0.4 + this.#random() * 0.7
    }
  }

  settle() {
    const { car } = this.#ctx
    const { x, z } = car.position
    const home = Math.hypot(x, z) < HUB
    this.#seat.copy(car.position)
    if (home && !this.#begun) {
      this.path = new Route(plan.wait, true)
      this.along = 0
    } else {
      this.path = this.route
      this.along = this.route.near(x, car.position.y + 30, z) - LEAD_IN
    }
    this.place(this.along)
  }

  place(along: number) {
    const { path, pilot } = this
    path.at(along, goal)
    path.at(along + 6, ahead)
    const yaw = Math.atan2(goal[0] - ahead[0], goal[2] - ahead[2])
    pilot.place(goal[0], goal[1], goal[2], yaw)
    this.along = along
    this.mother.reset()
    this.children.forEach((child, i) => {
      const seat = SEATS[i]
      child.pilot.place(goal[0] + Math.cos(yaw) * seat.side + Math.sin(yaw) * seat.back, goal[1] + seat.up, goal[2] - Math.sin(yaw) * seat.side + Math.cos(yaw) * seat.back, yaw)
      child.body.reset()
    })
  }

  #greet() {
    if (this.#begun) return
    this.#begun = true
    this.#leaving = this.path.closed && this.path !== this.route ? 0.001 : 0
  }

  #arrive(dt: number) {
    if (this.#leaving <= 0) return
    this.#leaving += dt
    if (this.#leaving < 1.3) return
    const { car } = this.#ctx
    const { x, y, z } = car.position
    const seen = [this.pilot, ...this.children.map((child) => child.pilot)].some(({ spot }) => this.#visible(spot))
    if (seen && this.#leaving < 14) return
    this.#leaving = 0
    if (!seen && Math.abs(x) < 26 && z > -20 && z < 100) {
      this.path = this.#welcome
      this.place(Math.max(0, this.path.near(x, y + 24, z) - 44 - Math.max(0, car.speed) * 3))
    } else {
      this.path = this.route
      this.along = this.#join(this.route, this.pilot.spot, this.pilot.yaw)
    }
  }

  #visible(spot: Float32Array) {
    return this.#stage.sight.sees(spot[0], spot[1], spot[2], GIRTH)
  }

  #join(path: Route, spot: Float32Array, yaw: number, from = 0, to = path.length) {
    let best = from
    let least = Infinity
    for (let s = from; s < to; s += 8) {
      path.at(s, goal)
      path.at(s + 8, ahead)
      const gap = Math.hypot(goal[0] - spot[0], (goal[1] - spot[1]) * 1.5, goal[2] - spot[2])
      const reach = Math.atan2(spot[0] - goal[0], spot[2] - goal[2])
      const way = Math.atan2(goal[0] - ahead[0], goal[2] - ahead[2])
      const cost = gap + Math.abs(wrapAngle(reach - yaw)) * 45 + Math.abs(wrapAngle(way - yaw)) * 30 + (gap < 30 ? 60 : 0)
      if (cost < least) {
        least = cost
        best = s
      }
    }
    return best
  }

  #watch() {
    const { position } = this.#ctx.car
    const moved = this.#seat.distanceTo(position)
    if (!this.#begun && moved > 4) this.#greet()
    if (moved > 90) {
      this.#begun = true
      this.settle()
    } else if (this.#begun) this.#seat.copy(position)
  }

  #visit(dt: number) {
    const { car, camera } = this.#ctx
    this.#rested -= dt
    this.#still = Math.abs(car.speed) < 1.4 ? this.#still + dt : 0
    if (this.#rested > 0 || this.#still < PATIENCE || this.path !== this.route) return
    const place = this.#visits.find(({ x, z }) => Math.hypot(car.position.x - x, car.position.z - z) < ZONE)
    if (!place) return
    this.#rested = REST
    const { spot } = this.pilot
    const far = Math.hypot(spot[0] - camera.position.x, spot[2] - camera.position.z)
    const visible = this.#visible(spot)
    if (far < 150 && visible) return
    this.path = place.route
    if (far > 330 || !visible) this.place(0)
    else this.along = 0
  }

  #lead(dt: number) {
    const { pilot, path } = this
    const { spot } = pilot
    const next = path.near(spot[0], spot[1], spot[2], this.along, this.along + 34, 2)
    this.along = Math.max(next, this.along + pilot.speed * dt * 0.35)
    path.at(this.along + 20 + pilot.speed * 0.8, goal)
    pilot.steer(goal[0], goal[1], goal[2], path === this.route ? 15.8 : path === this.#welcome ? 14.5 + clamp(this.#ctx.car.speed, 0, 14) * 0.6 : path.closed ? 12.5 : 13.5, dt)
    if (!path.closed && this.along > path.length - 26) {
      this.path = this.route
      this.along = this.#join(this.route, spot, pilot.yaw)
    }
  }

  #follow(child: Child, index: number, time: number, dt: number) {
    const { pilot, body } = child
    const mother = this.pilot
    const seat = SEATS[index]
    const t = time * 0.31 + seat.seed * 20
    const side = seat.side + Math.sin(t) * 5.5 + Math.sin(t * 2.3) * 1.6
    const up = seat.up + Math.sin(t * 1.37 + 1) * 3.2
    const back = seat.back + Math.sin(t * 0.77 + 2) * 6
    const s = Math.sin(mother.yaw)
    const c = Math.cos(mother.yaw)
    const x = mother.spot[0] + c * side + s * back
    const y = mother.spot[1] + up - Math.sin(mother.pitch) * back
    const z = mother.spot[2] - s * side + c * back
    const { spot } = pilot
    const lag = (x - spot[0]) * -s + (z - spot[2]) * -c
    pilot.steer(x - s * 15, y + Math.sin(mother.pitch) * 15, z - c * 15, mother.speed + clamp(lag * 0.55, -6, 11), dt)
    child.next -= dt
    if (child.next < 0) {
      child.next = 17 + this.#random() * 26
      child.spin = 1
    }
    const twirl = child.spin > 0 ? 1 - child.spin : 0
    child.spin = Math.max(0, child.spin - dt / 2.7)
    body.spot.set(spot)
    body.yaw = pilot.yaw
    body.pitch = pilot.pitch
    body.roll = pilot.roll + ease(0, 1, twirl) * Math.PI * 2 * (index ? 1 : -1)
    body.speed = pilot.speed
    body.turning = pilot.turning
    body.climbing = pilot.climbing + Math.sin(pilot.pitch) * 0.6 + (twirl > 0 ? 0.3 : 0)
    body.update(dt, watch)
  }

  #skim(dt: number) {
    const { ground } = this.#ctx
    this.#wet -= dt
    if (this.pilot.spot[1] > 30 || this.#wet > 0) return
    const { bones } = this.mother
    for (const bone of [bones.wing4R, bones.wing4L]) {
      this.#stage.spot(bone, tip)
      const level = ground.water(tip[0], tip[2])
      if (level < -1e5 || tip[1] - level > 3.4) continue
      this.#wet = 0.16
      const { yaw, speed } = this.pilot
      this.#splash.burst(tip[0], level, tip[2], 0.8, -Math.sin(yaw) * speed * 0.35, -Math.cos(yaw) * speed * 0.35)
    }
  }

  update({ dt, time }: Frame) {
    if (dt <= 0) return
    const { pilot, mother } = this
    const { car } = this.#ctx
    watch[0] = car.position.x
    watch[1] = car.position.y + 1
    watch[2] = car.position.z
    this.#watch()
    this.#arrive(dt)
    this.#visit(dt)
    this.#lead(dt)
    mother.spot.set(pilot.spot)
    mother.yaw = pilot.yaw
    mother.pitch = pilot.pitch
    mother.roll = pilot.roll
    mother.speed = pilot.speed
    mother.turning = pilot.turning
    mother.climbing = pilot.climbing + Math.sin(pilot.pitch) * 0.55
    mother.update(dt, watch)
    this.children.forEach((child, i) => this.#follow(child, i, time, dt))
  }

  show(dt: number) {
    if (this.mother.show(this.#stage)) this.#skim(dt)
    for (const { body } of this.children) body.show(this.#stage)
  }

  dispose() {
    for (const off of this.#off) off()
  }
}
