import { clamp, wrapAngle } from '../../wings/math.ts'
import type { Route } from '../../wings/sky/route.ts'
import type { Crew } from '../draw/crew.ts'
import type { Stage } from '../draw/stage.ts'
import type { Scene } from '../owls/roost.ts'
import { span, wayOf, type WayId } from '../ways.ts'
import { Rider, riderBones, type Seat } from './rider.ts'

const CAST: readonly (Seat & { way: WayId })[] = [
  { role: 'commuter', way: 'moon', from: 0.02, speed: 9.4, side: -0.5, wear: 0 },
  { role: 'commuter', way: 'moon', from: 0.02, speed: 9.4, side: 0.65, up: 0.4, wear: 3 },
  { role: 'commuter', way: 'moon', from: 0.35, speed: 9.4, wear: 4 },
  { role: 'commuter', way: 'moon', from: 0.69, speed: 9.4, wear: 5, order: { biome: 'mistico', age: 'elder' } },
  { role: 'sweet', way: 'pair', from: 0, speed: 4.2, side: -0.6, wear: 1 },
  { role: 'sweet', way: 'pair', from: 0, speed: 4.2, side: 0.6, wear: 2 },
  { role: 'learner', way: 'learner', from: 0.3, speed: 3.6, wear: 2, order: { biome: 'mistico', age: 'teen' } },
  { role: 'baker', way: 'bridge', from: 0.4, speed: 5.4, wear: 3 },
  { role: 'kid', way: 'tag', from: 0, speed: 6.4, side: -0.4, wear: 5, order: { biome: 'mistico', age: 'child' } },
  { role: 'kid', way: 'tag', from: 0.2, speed: 6.4, side: 0.4, wear: 0, order: { biome: 'mistico', age: 'child' } },
  { role: 'commuter', way: 'out', from: 0.5, speed: 7.6, wear: 1 },
  { role: 'commuter', way: 'home', from: 0.1, speed: 8.2, wear: 0 }
]
const FRIEND = 3.4
const GREET = 58
const LOOK = 40
const SWISH = 9
const TOUCH = 1.5
const MOON = [214.9, 34.6, 31.5] as const
const CURTAIN = 2.3
const STREET = 12
const KEEP = 7
const SEEN = 30

export class Fleet {
  readonly riders: Rider[]
  readonly kids: Rider[]
  #close = new Set<Rider>()
  #chase = 0
  #tag = 0
  #clock = 0
  #love = 4
  #stops = new Map<Rider, number>()

  constructor(stage: Stage) {
    const routes = new Map<WayId, Route>()
    const bones = riderBones(stage)
    this.riders = CAST.map((seat, i) => {
      if (!routes.has(seat.way)) routes.set(seat.way, wayOf(seat.way))
      return new Rider(seat, routes.get(seat.way)!, bones, i + 21)
    })
    this.kids = this.riders.filter(({ role }) => role === 'kid')
    const [lead, friend, , , one, two] = this.riders
    friend.ahead = lead
    friend.gap = FRIEND
    two.ahead = one
    one.partner = two
    two.partner = one
  }

  welcome() {
    const [lead, friend, second, third] = this.riders
    const { route, cruise } = lead
    const { length } = route
    lead.along = route.near(...MOON, 0, length, 1) - cruise * CURTAIN
    friend.along = lead.along - FRIEND
    second.along = lead.along - 0.67 * length
    third.along = lead.along - 0.33 * length
  }

  horn(x: number, y: number, z: number, calm = false) {
    let best: Rider | null = null
    let least = GREET
    for (const rider of this.riders) {
      const gap = span(rider.x - x, rider.y - y, rider.z - z)
      if (gap > GREET) continue
      rider.greet(1.6 + rider.random() * 0.8)
      if (gap < least && rider.role !== 'learner' && rider.role !== 'sweet') {
        least = gap
        best = rider
      }
    }
    if (best && !calm) best.flips = 1
  }

  boom(x: number, y: number, z: number, calm = false) {
    for (const rider of this.riders) {
      if (span(rider.x - x, rider.y - y, rider.z - z) > 42) continue
      rider.flips = calm ? 1 : 3
      rider.guest.actor.feel('stars', 4)
    }
  }

  #space() {
    const [lead, , second, third] = this.riders
    this.#follow(second, lead, 0.67)
    this.#follow(third, lead, 0.33)
  }

  #follow(rider: Rider, lead: Rider, behind: number) {
    const { length } = rider.route
    const off = lead.along - behind * length - rider.along
    rider.wish = clamp(1 + (off - length * Math.round(off / length)) * 0.02, 0.78, 1.2)
  }

  #queue({ gate }: Scene) {
    if (!gate) return
    for (const rider of this.riders) {
      const { way, route } = rider
      if (way !== 'out' && way !== 'home') continue
      const { length } = route
      if (!this.#stops.has(rider)) this.#stops.set(rider, route.near(gate.x, gate.y + STREET, gate.z, 0, length, 1))
      const gap = this.#stops.get(rider)! - rider.along
      const left = gap - length * Math.floor(gap / length)
      rider.hold = gate.shut && left > KEEP * 0.6 && left < SEEN ? left - KEEP : Infinity
    }
  }

  #play(dt: number) {
    const { kids } = this
    this.#tag -= dt
    const it = kids[this.#chase]
    const prey = kids[1 - this.#chase]
    const { length } = it.route
    const lead = prey.along - it.along
    const gap = lead - length * Math.floor(lead / length)
    if (this.#tag > 0) {
      it.wish = 0.55
      prey.wish = 1.25
      return
    }
    it.wish = 1.22 + 0.1 * Math.sin(this.#clock * 1.7)
    prey.wish = 0.94 + 0.2 * Math.sin(this.#clock * 0.9)
    if (gap > TOUCH) return
    this.#chase = 1 - this.#chase
    this.#tag = 2.6
    it.wave = 0.7
    prey.flips = 1
    prey.guest.actor.feel('bang', 1)
  }

  #court(dt: number) {
    const [, , , , one, two] = this.riders
    this.#love -= dt
    if (this.#love > 0) return
    this.#love = 8
    one.guest.actor.feel('heart', 2.4)
    two.guest.actor.feel('heart', 2.1)
  }

  #gaze(rider: Rider, scene: Scene) {
    const { actor } = rider.guest
    const { car } = scene
    const gap = span(car.x - rider.x, car.y - rider.y, car.z - rider.z)
    if (rider.partner && this.#love > 5) return actor.watch(rider.partner.x, rider.partner.y + 0.7, rider.partner.z, 1)
    if (gap < LOOK || rider.wave > 0) {
      const side = Math.abs(wrapAngle(Math.atan2(rider.x - car.x, rider.z - car.z) - rider.yaw))
      return actor.watch(car.x, car.y + 0.6, car.z, side < 2.2 ? 1 : 0)
    }
    actor.watch(rider.x, rider.y, rider.z, 0)
  }

  update(dt: number, scene: Scene) {
    this.#clock += dt
    this.#space()
    this.#queue(scene)
    this.#play(dt)
    this.#court(dt)
    const { eye } = scene
    for (const rider of this.riders) {
      rider.update(dt)
      this.#gaze(rider, scene)
      const near = span(rider.x - eye.x, rider.y - eye.y, rider.z - eye.z) < SWISH
      if (near && !this.#close.has(rider)) {
        this.#close.add(rider)
        scene.say('broomSwish', { position: rider })
      } else if (!near) this.#close.delete(rider)
    }
  }

  paint(stage: Stage, crew: Crew, dt: number) {
    for (const rider of this.riders) rider.paint(stage, crew, dt)
  }
}
