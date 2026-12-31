import { mix } from '../ease.ts'
import type { Spot3 } from '../reach.ts'
import { Scamper, type Floor } from './scamper.ts'

export type Mood = 'roost' | 'leap' | 'loose' | 'bolt' | 'puffed' | 'dead' | 'taken'

const CELL = 1.2
const EARTH = 1 << 16
const SCARE = 11.5
const TEASE = 26
const BREATH = 1.9
const PUFFED = 1.9
const DEAD = 2.6
const FRESH = 0.55
const STROLL = 7
const GAP = 0.09
const ARC = 3.2
const APART = 2.6

export class Chart {
  left = Infinity
  readonly #known = new Map<number, number>()
  readonly at: Floor

  constructor(floor: Floor, ground: Floor) {
    this.at = (x, z) => {
      const i = Math.round(x / CELL)
      const j = Math.round(z / CELL)
      const key = (i + EARTH) * EARTH * 2 + j + EARTH
      let lift = this.#known.get(key)
      if (lift === undefined) {
        if (this.left-- <= 0) return NaN
        this.#known.set(key, (lift = floor(i * CELL, j * CELL) - ground(i * CELL, j * CELL)))
      }
      return ground(x, z) + lift
    }
  }
}

export function landings(home: Spot3, count: number, near: number, far: number, floor: Floor, random: () => number): Spot3[] {
  const spots: Spot3[] = []
  for (let i = 0; i < count * 40 && spots.length < count; i++) {
    const angle = random() * Math.PI * 2
    const reach = near + Math.sqrt(random()) * (far - near)
    const x = home.x + Math.sin(angle) * reach
    const z = home.z + Math.cos(angle) * reach
    if (spots.some((spot) => Math.hypot(spot.x - x, spot.z - z) < APART)) continue
    const y = floor(x, z)
    if (!Number.isNaN(y)) spots.push({ x, y, z })
  }
  return spots
}

export class Runner {
  readonly legs = new Scamper()
  readonly from: Spot3 = { x: 0, y: 0, z: 0 }
  readonly to: Spot3 = { x: 0, y: 0, z: 0 }
  mood: Mood = 'roost'
  age = 0
  wait = 0
  span = 1
  wish = 0
  seat = -1

  get at() {
    return this.legs.at
  }

  get abroad() {
    return this.mood !== 'roost' && this.mood !== 'leap' && this.mood !== 'taken'
  }

  turn(mood: Mood) {
    this.mood = mood
    this.age = 0
  }
}

export class Stampede {
  readonly all: Runner[]
  readonly steps: Runner[] = []
  readonly #random: () => number
  readonly #behind = { x: 0, z: 0 }
  taken = 0

  constructor(count: number, random: () => number = Math.random) {
    this.all = Array.from({ length: count }, () => new Runner())
    this.#random = random
  }

  open(home: Spot3, spots: readonly Spot3[]) {
    this.taken = 0
    this.all.forEach((runner, i) => {
      Object.assign(runner.to, spots[i % spots.length])
      Object.assign(runner.at, home)
      runner.seat = -1
      runner.turn('roost')
    })
  }

  leap(runner: Runner, from: Spot3, to: Spot3, wait: number) {
    Object.assign(runner.from, from)
    Object.assign(runner.to, to)
    runner.wait = wait
    runner.span = 0.7 + 0.034 * Math.hypot(to.x - from.x, to.z - from.z) + 0.02 * Math.abs(from.y - to.y)
    runner.seat = -1
    runner.turn('leap')
  }

  go() {
    this.all.forEach((runner, i) => this.leap(runner, runner.at, runner.to, i * GAP))
  }

  honk({ x, z }: { x: number; z: number }, reach: number) {
    let heard = 0
    for (const runner of this.all) {
      if (!runner.abroad || Math.hypot(runner.at.x - x, runner.at.z - z) > reach) continue
      runner.turn('dead')
      heard++
    }
    return heard
  }

  take(runner: Runner) {
    Object.assign(runner.from, runner.at)
    runner.seat = this.taken++
    runner.turn('taken')
  }

  step(dt: number, car: { x: number; z: number }, floor: Floor) {
    this.steps.length = 0
    for (const runner of this.all) {
      runner.age += dt
      const { mood, age, legs, at } = runner
      if (mood === 'leap') this.#fly(runner)
      else if (mood === 'loose' || mood === 'bolt') {
        const away = Math.hypot(at.x - car.x, at.z - car.z)
        if (mood === 'bolt') {
          if (age > BREATH) runner.turn('puffed')
        } else if (away < SCARE && !legs.startled) {
          runner.turn('bolt')
          legs.age = FRESH
        }
        const from = runner.mood === 'bolt' ? car : this.#stroll(runner, dt, away, car)
        if (runner.mood !== 'puffed' && this.#walk(runner, dt, from, floor)) this.steps.push(runner)
      } else if (mood === 'puffed' && age > PUFFED) this.#rise(runner, STROLL)
      else if (mood === 'dead' && age > DEAD) this.#rise(runner, 0)
    }
  }

  #walk({ legs, at }: Runner, dt: number, from: { x: number; z: number }, floor: Floor) {
    const { x, z } = at
    const stepped = legs.step(dt, from, floor)
    if (!Number.isNaN(floor(at.x, at.z))) return stepped
    if (!Number.isNaN(floor(at.x, z))) at.z = z
    else if (!Number.isNaN(floor(x, at.z))) at.x = x
    else Object.assign(at, { x, z })
    return stepped
  }

  #fly(runner: Runner) {
    const { at, from, to, legs } = runner
    const k = Math.max(0, (runner.age - runner.wait) / runner.span)
    if (k >= 1) {
      legs.start(to, from)
      runner.wish = legs.yaw
      return runner.turn('loose')
    }
    at.x = mix(from.x, to.x, k)
    at.z = mix(from.z, to.z, k)
    at.y = mix(from.y, to.y, k * k) + ARC * 4 * k * (1 - k)
    legs.yaw = Math.atan2(to.x - from.x, to.z - from.z)
  }

  #rise(runner: Runner, age: number) {
    runner.legs.age = age
    runner.wish = runner.legs.yaw + (this.#random() - 0.5) * 2
    runner.turn('loose')
  }

  #stroll(runner: Runner, dt: number, away: number, car: { x: number; z: number }) {
    const { at, legs } = runner
    if (legs.age > FRESH) legs.age = STROLL
    if (this.#random() < dt * 0.6) runner.wish = away > TEASE ? Math.atan2(car.x - at.x, car.z - at.z) + this.#random() - 0.5 : legs.yaw + (this.#random() - 0.5) * 2.4
    this.#behind.x = at.x - Math.sin(runner.wish) * 10
    this.#behind.z = at.z - Math.cos(runner.wish) * 10
    return this.#behind
  }
}
