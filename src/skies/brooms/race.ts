import { clamp, damp, ease, lerp, seeded } from '../../wings/math.ts'
import { Route } from '../../wings/sky/route.ts'
import type { Crew } from '../draw/crew.ts'
import type { Stage } from '../draw/stage.ts'
import type { Scene } from '../owls/roost.ts'
import { plan, span } from '../ways.ts'
import type { Arch } from './arch.ts'
import { Rider, riderBones, type Seat } from './rider.ts'

export type Who = 'hasty' | 'grand' | 'rookie' | 'granny'
export type RaceMood = 'away' | 'line' | 'run' | 'part'

export interface Gate extends Arch {
  s: number
}

const CAST: readonly (Seat & { who: Who; slot: number })[] = [
  { who: 'hasty', role: 'commuter', way: 'race', from: 0, speed: 12.4, side: -1.8, wear: 5, slot: 7.8 },
  { who: 'grand', role: 'sweet', way: 'race', from: 0, speed: 12.4, side: 0.95, wear: 4, slot: 5.6 },
  { who: 'rookie', role: 'learner', way: 'race', from: 0, speed: 12.4, side: -0.95, wear: 2, slot: 7.8, order: { biome: 'mistico', age: 'teen' } },
  { who: 'granny', role: 'commuter', way: 'race', from: 0, speed: 12.4, side: 1.8, wear: 1, slot: 5.6, order: { biome: 'mistico', age: 'elder' } }
]
const LEADS: Record<Who, (share: number) => number> = {
  hasty: (u) => lerp(13, -1, ease(0.4, 0.46, u)) + 5 * ease(0.6, 0.95, u),
  grand: (u) => 5 + 3 * Math.sin(u * 9),
  rookie: (u) => 1 + 4.5 * Math.sin(u * 8),
  granny: (u) => lerp(-15, 10, ease(0.28, 0.6, u))
}
const GRIP = 17
const HASTE = 2.6
const ENTER = 1.9
const EVERY = 0.24
const HEIGHT = 26
const SWOOP = 15
const LANE = 1.8
const SPIN = [0.41, 0.45] as const
const SPRINT = 0.8
const LOST = 40
const TOUCH = { long: 5.5, wide: 2, least: 1.6, spare: 0.1, rush: 0.55, cross: 3.4 }
const LIFT = 1.1
const LENS = { from: -13, to: -2.8, keep: -6 }
const SOON = 0.45
const PACK = { long: 3, wide: 1.05 }
const LUCK = [0.2, 0.45, 0.6]
const BEHIND = 8
const AHEAD = 24
const NEAR = 9
const STAGE = { far: 11, ahead: 6.5, sides: [2.4, -2.6, 5, -5.2], room: 4.4, apart: 1.9, roll: 0.7, hop: 1.7, shy: 3.6 }
const REST = { pace: 0.8, wait: 0.35, move: 2.5, sure: 1, near: 1.6 }
const PART = 1.5
const TALKS = 1.5
const JUMP = 1.7
const spot = new Float32Array(3)
const next = new Float32Array(3)

export class Race {
  readonly course: Route
  readonly gates: Gate[]
  readonly start: Gate
  readonly riders: Rider[] = []
  readonly who: Who[] = CAST.map(({ who }) => who)
  readonly order: number[] = []
  mood: RaceMood = 'away'
  age = 0
  mine = 0
  lane = 0
  allowed = 0
  onPart: ((x: number, y: number, z: number) => void) | null = null
  #wide: number[]
  #roof: number[]
  #star = 0
  #squeeze = CAST.map(() => 0)
  #yard: number[]
  #taken = CAST.map(() => -1)
  #side = CAST.map(({ side }) => side ?? 0)
  #lift = CAST.map(() => 0)
  #spun = CAST.map(() => 0)
  #near = CAST.map(() => false)
  #gone = CAST.map(() => false)
  #random = seeded(907)
  #cheer = 0
  #early = 0
  #still = 0

  static open(stage: Stage) {
    return plan.race?.gates.length ? new Race(plan.race, stage) : null
  }

  constructor({ points, gates, yard }: NonNullable<typeof plan.race>, stage: Stage) {
    this.#yard = yard
    this.course = new Route(points.map(([x, y, z, up]) => [x, y + up, z]), false, 1)
    this.#wide = points.map((point) => point[4])
    this.#roof = points.map((point) => point[5])
    const { course } = this
    this.gates = gates.map(([s, x, y, z, yaw, half, top]) => ({ s: course.near(x, y + 3, z, Math.max(0, s - 14), Math.min(course.length, s + 14), 0.25), x, y, z, yaw, half, top }))
    const [x, y, z] = points[0]
    course.at(0, spot)
    course.at(3, next)
    this.start = { s: 0, x, y, z, yaw: Math.atan2(spot[0] - next[0], spot[2] - next[2]), half: 4.6, top: 5 }
    const bones = riderBones(stage)
    CAST.forEach((seat, i) => {
      const rider = new Rider(seat, course, bones, 71 + i * 3)
      rider.grip = GRIP
      rider.haste = HASTE
      this.riders.push(rider)
    })
  }

  get goal() {
    return this.gates[this.gates.length - 1].s
  }

  get out() {
    return this.mood !== 'away'
  }

  get place() {
    if (this.mood === 'line') return 1
    let ahead = 0
    for (let i = 0; i < this.riders.length; i++) if (this.order.includes(i) || this.riders[i].along > this.mine) ahead++
    return ahead + 1
  }

  get leader() {
    if (this.order.length) return this.who[this.order[0]]
    let best = 0
    for (let i = 1; i < this.riders.length; i++) if (this.riders[i].along > this.riders[best].along) best = i
    return this.who[best]
  }

  #turn(mood: RaceMood) {
    this.mood = mood
    this.age = 0
  }

  line() {
    this.order.length = 0
    this.mine = this.lane = this.#early = this.#still = 0
    this.allowed = this.gates[0].s
    const luck = Math.random()
    this.#star = LUCK.filter((share) => luck > share).length
    this.riders.forEach((rider, i) => {
      rider.route = this.course
      rider.along = 0
      rider.speed = 5
      rider.nose = rider.flips = rider.extra = 0
      rider.fresh = true
      this.#side[i] = CAST[i].side ?? 0
      this.#lift[i] = this.#spun[i] = 0
      this.#taken[i] = -1
      rider.side = this.#side[i] + SWOOP * Math.sign(this.#side[i])
      rider.up = HEIGHT
      rider.hold = CAST[i].slot - rider.along
    })
    this.#turn('line')
  }

  go() {
    if (this.mood !== 'line') this.line()
    this.riders.forEach((rider, i) => {
      rider.hold = Infinity
      rider.along = Math.max(rider.along, CAST[i].slot - 1)
      this.#lift[i] = rider.up
    })
    this.#turn('run')
  }

  leave() {
    if (this.mood === 'away' || this.mood === 'part') return
    this.#gone.fill(false)
    this.#turn('part')
  }

  stop() {
    this.#turn('away')
  }

  horn(x: number, y: number, z: number) {
    if (this.mood === 'away') return
    for (const rider of this.riders) if (span(rider.x - x, rider.y - y, rider.z - z) < 30) rider.greet(1.2)
  }

  #read(list: number[], along: number) {
    const at = clamp(along / this.course.length, 0, 1) * (list.length - 1)
    const i = Math.min(list.length - 2, Math.floor(at))
    return lerp(list[i], list[i + 1], at - i)
  }

  #follow(x: number, z: number) {
    const { course } = this
    const from = Math.max(0, this.mine - BEHIND)
    const to = Math.min(this.allowed, this.mine + AHEAD, course.length)
    let best = this.mine
    let least = Infinity
    for (let s = from; s <= to; s += 0.75) {
      course.at(s, spot)
      const gap = (spot[0] - x) ** 2 + (spot[2] - z) ** 2
      if (gap >= least) continue
      least = gap
      best = s
    }
    this.mine = best
    course.at(best, spot)
    course.at(best + 1, next)
    if (best + 1 > course.length) {
      course.at(best - 1, next)
      next[0] = 2 * spot[0] - next[0]
      next[2] = 2 * spot[2] - next[2]
    }
    const dx = next[0] - spot[0]
    const dz = next[2] - spot[2]
    const long = span(dx, dz) || 1
    this.lane = ((z - spot[2]) * dx - (x - spot[0]) * dz) / long
  }

  #enter(rider: Rider, i: number, dt: number, pace: number) {
    const { slot, side = 0 } = CAST[i]
    const k = clamp((this.age - i * EVERY) / ENTER, 0, 1)
    if (k >= 1) this.#dodge(rider, i, dt, pace)
    else {
      const left = 1 - ease(0, 1, k)
      rider.side = (side * this.#read(this.#wide, slot)) / LANE + SWOOP * Math.sign(side) * left
      rider.up = this.#lift[i] = HEIGHT * left * left
      rider.nose = -0.42 * Math.sin(Math.PI * clamp(k * 1.25, 0, 1))
    }
    rider.face = 0
    rider.hold = Math.max(0, slot - rider.along)
    rider.wish = 0.75
    if (i || !this.#early) return
    this.#early += dt
    rider.along = slot + 3.4 * ease(0, 0.22, this.#early) * (1 - ease(0.7, 1.25, this.#early))
  }

  early() {
    if (this.mood !== 'line' || this.#early || this.age < ENTER + 1) return
    this.#early = 0.001
    this.riders[0].guest.actor.feel('drops', JUMP)
  }

  #chase(rider: Rider, i: number, scene: Scene) {
    const { goal } = this
    const who = this.who[i]
    const u = rider.along / goal
    const lead = rider.along - this.mine
    if (who === 'granny' && this.age < TALKS) {
      rider.wish = 0.1
      rider.talk = 0.2
      return
    }
    const sprint = u > SPRINT
    const usual = LEADS[who](u)
    const want = lerp(usual, i === this.#star ? 12 : usual * 0.3 - 3, ease(0.5, 0.8, u))
    let wish = clamp(1 + (want - lead) * 0.05, lead > LOST && u < 0.9 ? 0.15 : sprint ? 0.82 : 0.5, sprint ? 1.06 : lead < 0 ? 1.9 : 1.42)
    if (who === 'hasty' && !this.#spun[i] && u > SPIN[0]) {
      this.#spun[i] = this.age
      rider.flips = scene.calm ? 1 : 3
      rider.guest.actor.feel('stars', 3)
    }
    if (this.#spun[i] && this.age - this.#spun[i] < 2.4) wish = 0.3
    if (!sprint && lead < LENS.to && lead > LENS.from) wish = want > LENS.keep ? Math.max(wish, 1.7) : Math.min(wish, 0.6)
    if (this.#squeeze[i]) wish = this.#squeeze[i] > 0 ? Math.max(wish, 1.45) : Math.min(wish, 0.55)
    for (const other of this.riders) {
      const gap = other.along - rider.along
      if (other !== rider && other.route === rider.route && gap >= 0 && gap < PACK.long && Math.abs(other.side - rider.side) < PACK.wide) wish = Math.min(wish, (other.speed / rider.cruise) * 0.9)
    }
    if (lead > LOST * 0.6 && u < 0.9) rider.greet(0.4)
    rider.wish = wish
    if (rider.along < goal || this.order.includes(i)) return
    this.order.push(i)
    this.#settle(rider, i, scene)
  }

  #dodge(rider: Rider, i: number, dt: number, pace: number) {
    const wide = Math.min(this.#read(this.#wide, rider.along), this.#read(this.#wide, rider.along + rider.speed * SOON))
    const lead = rider.along - this.mine
    let side = clamp((this.#side[i] * wide) / LANE + (this.mood === 'run' ? 0.35 * Math.sin(this.age * 0.9 + i * 2.1) : 0), -wide - 0.2, wide + 0.2)
    let lift = 0
    this.#squeeze[i] = 0
    const long = TOUCH.long + (lead > 0 ? Math.max(0, pace - rider.speed) * TOUCH.rush : 0)
    const near = 1 - ease(long * 0.6, long, Math.abs(lead))
    if (near > 0) {
      const now = rider.side - this.lane
      const way = Math.abs(now) > 0.3 ? Math.sign(now) : side >= this.lane ? 1 : -1
      const most = wide + TOUCH.spare
      const edge = clamp(this.lane + TOUCH.wide * way, -most, most)
      const other = this.lane - TOUCH.wide * way
      const tight = (edge - this.lane) * way < TOUCH.least
      if (tight && Math.abs(other) <= most && Math.abs(lead) > TOUCH.cross) side = lerp(side, other, near)
      else side = lerp(side, way > 0 ? Math.max(side, edge) : Math.min(side, edge), near)
      if (tight && this.#read(this.#roof, rider.along) > LIFT) lift = near * LIFT
      else if (tight) this.#squeeze[i] = lead >= 0 ? 1 : -1
    }
    if (lead < LENS.to && lead > LENS.from && this.#read(this.#roof, rider.along) > LIFT) lift = LIFT
    rider.side += (side - rider.side) * damp(3.6, dt)
    this.#lift[i] += (lift - this.#lift[i]) * damp(4, dt)
    rider.up = this.#lift[i]
    rider.nose += (0 - rider.nose) * damp(5, dt)
  }

  #open(ax: number, az: number, bx: number, bz: number) {
    const yard = this.#yard
    const parts = Math.ceil(span(bx - ax, bz - az))
    for (let n = 1; n < parts; n++) {
      const x = lerp(ax, bx, n / parts)
      const z = lerp(az, bz, n / parts)
      let room = 0
      for (let k = 1; k < yard.length && room < 2; k += 2) {
        const gap = span(yard[k] - x, yard[k + 1] - z)
        if (gap < REST.near) room += gap < REST.sure ? 2 : 1
      }
      if (room < 2) return false
    }
    return true
  }

  #choose(i: number, rank: number, { car, eye, pace }: Scene, from?: Rider) {
    const { course, goal } = this
    const here = this.mine > goal - 3
    const was = this.#taken[i]
    this.#taken[i] = -1
    course.at(goal + STAGE.far, spot)
    course.at(goal, next)
    const [cx, cz] = here ? [car.x, car.z] : [spot[0], spot[2]]
    const dx = here ? car.x - eye.x : spot[0] - next[0]
    const dz = here ? car.z - eye.z : spot[2] - next[2]
    const long = span(dx, dz) || 1
    const side = STAGE.sides[rank]
    const ahead = STAGE.ahead + (here ? pace * STAGE.roll : 0)
    const tx = cx + (dx * ahead - dz * side) / long
    const tz = cz + (dz * ahead + dx * side) / long
    let best = from ? was : 1
    let least = Infinity
    for (let k = 1; k < this.#yard.length; k += 2) {
      const x = this.#yard[k]
      const z = this.#yard[k + 1]
      const close = span(x - cx, z - cz) < STAGE.room || this.#taken.some((other) => other > 0 && span(this.#yard[other] - x, this.#yard[other + 1] - z) < STAGE.apart)
      const score = span(x - tx, z - tz) + (close ? 50 : 0)
      if (score >= least || (from && !this.#open(from.x, from.z, x, z))) continue
      least = score
      best = k
    }
    this.#taken[i] = best
    return best
  }

  #send(rider: Rider, best: number, by?: Float32Array) {
    const here = [rider.x, rider.y, rider.z]
    const there = [this.#yard[best], this.#yard[0], this.#yard[best + 1]]
    rider.route = new Route(by ? [here, [by[0], by[1] + 0.4, by[2]], there] : [here, there], false, 1)
    rider.along = rider.side = rider.up = rider.face = 0
    rider.wish = 0.8
  }

  #gather(dt: number, scene: Scene) {
    if (this.#still < 0) return
    this.#still = this.mine > this.goal - 3 && scene.pace < REST.pace ? this.#still + dt : 0
    if (this.#still < REST.wait) return
    this.#still = -1
    this.order.forEach((i, rank) => {
      const was = this.#taken[i]
      const best = this.#choose(i, rank, scene, this.riders[i])
      if (span(this.#yard[best] - this.#yard[was], this.#yard[best + 1] - this.#yard[was + 1]) < REST.move) this.#taken[i] = was
      else this.#send(this.riders[i], best)
    })
  }

  #settle(rider: Rider, i: number, scene: Scene) {
    const rank = this.order.length - 1
    const best = this.#choose(i, rank, scene)
    this.course.at(this.goal + 4, next)
    this.#send(rider, best, next)
    if (!rank && !scene.calm) rider.flips = 2
    rider.greet(3)
    rider.guest.actor.feel(rank ? 'bang' : 'heart', 2.4)
  }

  #rest(rider: Rider, dt: number, { car }: Scene) {
    rider.hold = Math.max(0, rider.route.length - rider.along)
    rider.nose = 0
    rider.up += ((span(car.x - rider.x, car.z - rider.z) < STAGE.shy ? STAGE.hop : 0) - rider.up) * damp(4, dt)
    if (rider.hold < 2) rider.look(car.x, car.z)
  }

  #part(rider: Rider, i: number, dt: number) {
    const t = this.age - i * 0.16
    if (t < 0) return
    rider.hold = Infinity
    rider.face = 0
    rider.wish = 1.1
    rider.up += (1.5 + t * 13) * dt
    rider.nose += (0.85 - rider.nose) * damp(4, dt)
    if (t < PART || this.#gone[i]) return
    this.#gone[i] = true
    this.onPart?.(rider.x, rider.y + 0.6, rider.z)
  }

  update(dt: number, scene: Scene) {
    if (this.mood === 'away') return
    this.age += dt
    const { car, eye } = scene
    const { riders } = this
    if (this.mood !== 'part') this.#follow(car.x, car.z)
    if (this.mood === 'run') this.#gather(dt, scene)
    let gone = 0
    for (let i = 0; i < riders.length; i++) {
      const rider = riders[i]
      const parting = this.mood === 'part'
      if (this.mood === 'line') this.#enter(rider, i, dt, scene.pace)
      else if (parting) this.#part(rider, i, dt)
      else if (this.order.includes(i)) this.#rest(rider, dt, scene)
      else {
        this.#dodge(rider, i, dt, scene.pace)
        this.#chase(rider, i, scene)
      }
      rider.update(dt)
      const away = span(car.x - rider.x, car.y - rider.y, car.z - rider.z)
      rider.guest.actor.watch(car.x, car.y + 0.7, car.z, away < 34 && (this.mood !== 'run' || rider.wave > 0 || away < 7) ? 1 : 0)
      if (parting) {
        if (this.#gone[i]) gone++
        continue
      }
      const close = span(rider.x - eye.x, rider.y - eye.y, rider.z - eye.z) < NEAR
      if (close && !this.#near[i] && rider.speed > 5) scene.say('broomSwish', { position: rider, rate: 0.95 + this.#random() * 0.25 })
      this.#near[i] = close
    }
    if (this.mood === 'part') {
      if (gone === riders.length) this.mood = 'away'
      return
    }
    this.#cheer -= dt
    if (this.#cheer > 0) return
    this.#cheer = 1.1 + this.#random() * 1.6
    const rider = riders[Math.floor(this.#random() * riders.length)]
    if (this.mood === 'line' || rider.route !== this.course) rider.greet(1.4)
  }

  paint(stage: Stage, crew: Crew, dt: number) {
    if (this.mood === 'away') return
    for (let i = 0; i < this.riders.length; i++) if (this.mood !== 'part' || !this.#gone[i]) this.riders[i].paint(stage, crew, dt)
  }
}
