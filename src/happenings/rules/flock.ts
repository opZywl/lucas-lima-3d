import { clamp } from '../ease.ts'

export interface Step {
  x: number
  y: number
  z: number
  yaw: number
}

export type Mood = 'loose' | 'leap' | 'ride' | 'home'

export interface Ewe extends Step {
  mood: Mood
  hx: number
  hz: number
  hop: number
  glad: number
  seat: number
  k: number
  span: number
  high: number
  from: { x: number; y: number; z: number }
  next: Exclude<Mood, 'leap'>
  air: number
  rise: number
  wait: number
}

export interface Pen {
  x: number
  y: number
  z: number
  radius: number
}

export interface News {
  kind: 'join' | 'land' | 'vault'
  who: number
}

export const SEATS = 6
export const CALLS = 6.4
export const PEN = 15
const SEES = 24
const TURN = 7
const BEAT = 0.34
const FALL = 26
const WANDER = 0.8

export const ewe = (x: number, y: number, z: number, random: () => number): Ewe => ({ x, y, z, yaw: random() * Math.PI * 2, mood: 'loose', hx: x, hz: z, hop: random(), glad: 0, seat: -1, k: 0, span: 1, high: 0, from: { x, y, z }, next: 'loose', air: 0, rise: 0, wait: 0 })

const turnTo = (from: number, to: number, most: number) => from + clamp(Math.atan2(Math.sin(to - from), Math.cos(to - from)), -most, most)

export class Flock {
  readonly all: Ewe[]
  readonly riders: number[] = []
  readonly news: News[] = []
  home = 0
  readonly #pen: Pen
  readonly #ground: (x: number, z: number) => number
  readonly #mount: (seat: number, out: Step) => Step
  readonly #spot: Step = { x: 0, y: 0, z: 0, yaw: 0 }
  #beat = 0
  #penned = 0

  constructor(all: Ewe[], pen: Pen, ground: (x: number, z: number) => number, mount: (seat: number, out: Step) => Step) {
    this.all = all
    this.#pen = pen
    this.#ground = ground
    this.#mount = mount
  }

  honk() {
    this.riders.forEach((who, i) => (this.all[who].wait = 0.05 + i * 0.075))
  }

  scatter(spot: (who: number) => { x: number; z: number }) {
    for (const who of this.riders) {
      const own = this.all[who]
      const { x, z } = spot(who)
      own.hx = x
      own.hz = z
      own.seat = -1
      this.#leap(own, 'loose')
    }
    this.riders.length = 0
  }

  step(dt: number, car: { readonly x: number; readonly z: number }, live = true) {
    this.news.length = 0
    for (let who = 0; who < this.all.length; who++) {
      const own = this.all[who]
      if (own.mood === 'loose') this.#graze(who, own, dt, car, live)
      else if (own.mood === 'leap') this.#fly(who, own, dt)
      else if (own.mood === 'ride') this.#ride(own, dt)
      else this.#rest(own, dt)
    }
    this.#vault(dt, car, live)
  }

  #graze(who: number, own: Ewe, dt: number, car: { readonly x: number; readonly z: number }, live: boolean) {
    const away = Math.hypot(car.x - own.x, car.z - own.z)
    const glad = away < SEES
    own.glad += ((glad ? 1 : 0) - own.glad) * Math.min(1, dt * 6)
    own.hop += dt * (0.7 + own.glad * 2.1)
    if (glad) own.yaw = turnTo(own.yaw, Math.atan2(own.x - car.x, own.z - car.z), TURN * dt)
    else {
      own.k += dt
      const tx = own.hx + Math.sin(own.k * 0.31 + who) * WANDER
      const tz = own.hz + Math.cos(own.k * 0.23 + who * 2) * WANDER
      if (Math.hypot(tx - own.x, tz - own.z) > 0.12) own.yaw = turnTo(own.yaw, Math.atan2(own.x - tx, own.z - tz), 1.6 * dt)
      own.x += (tx - own.x) * Math.min(1, dt * 1.2)
      own.z += (tz - own.z) * Math.min(1, dt * 1.2)
    }
    own.y = this.#ground(own.x, own.z)
    if (!live || away > CALLS || this.riders.length >= SEATS) return
    own.seat = this.riders.length
    this.riders.push(who)
    this.#leap(own, 'ride')
    this.news.push({ kind: 'join', who })
  }

  #leap(own: Ewe, next: Exclude<Mood, 'leap'>) {
    Object.assign(own.from, { x: own.x, y: own.y, z: own.z })
    own.mood = 'leap'
    own.next = next
    own.k = own.air = own.rise = own.wait = 0
    const to = this.#goal(own)
    const long = Math.hypot(to.x - own.x, to.z - own.z)
    own.span = clamp(long / 17, 0.55, 1.05)
    own.high = 2.4 + long * 0.13
  }

  #goal(own: Ewe) {
    const spot = this.#spot
    if (own.next === 'ride') return this.#mount(own.seat, spot)
    if (own.next === 'loose') {
      spot.x = own.hx
      spot.z = own.hz
    } else {
      const { x, z, radius } = this.#pen
      const angle = own.seat * 2.4
      const far = Math.sqrt((own.seat + 0.4) / 8) * radius * 0.66
      spot.x = x + Math.cos(angle) * far
      spot.z = z + Math.sin(angle) * far
    }
    spot.y = this.#ground(spot.x, spot.z)
    return spot
  }

  #fly(who: number, own: Ewe, dt: number) {
    own.k = Math.min(1, own.k + dt / own.span)
    const to = this.#goal(own)
    const { from, k } = own
    own.yaw = turnTo(own.yaw, own.next === 'ride' ? to.yaw : Math.atan2(from.x - to.x, from.z - to.z), 14 * dt)
    own.x = from.x + (to.x - from.x) * k
    own.z = from.z + (to.z - from.z) * k
    own.y = from.y + (to.y - from.y) * k + own.high * 4 * k * (1 - k)
    if (k < 1) return
    own.mood = own.next
    own.k = 0
    if (own.next !== 'home') return
    this.home++
    this.news.push({ kind: 'land', who })
  }

  #ride(own: Ewe, dt: number) {
    const { x, y, z, yaw } = this.#mount(own.seat, this.#spot)
    own.x = x
    own.y = y
    own.z = z
    own.yaw = yaw
    own.hop += dt * 1.9
    if (own.wait > 0 && (own.wait -= dt) <= 0) own.rise = 8
    if (!own.rise && own.air <= 0) return
    own.rise -= FALL * dt
    own.air += own.rise * dt
    if (own.air <= 0) own.air = own.rise = 0
  }

  #rest(own: Ewe, dt: number) {
    own.hop += dt * 1.5
    own.yaw += Math.sin(own.hop * 0.8 + own.seat) * dt * 1.4
    own.y = this.#ground(own.x, own.z)
  }

  #vault(dt: number, car: { readonly x: number; readonly z: number }, live: boolean) {
    this.#beat -= dt
    if (!live || this.#beat > 0 || !this.riders.length) return
    const { x, z } = this.#pen
    if (Math.hypot(car.x - x, car.z - z) > PEN) return
    const who = this.riders[this.riders.length - 1]
    const own = this.all[who]
    if (own.mood !== 'ride') return
    this.riders.pop()
    own.seat = this.#penned++
    this.#leap(own, 'home')
    this.#beat = BEAT
    this.news.push({ kind: 'vault', who })
  }
}
