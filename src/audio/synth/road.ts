import type { Feel } from './feel.ts'
import { CHUNK } from './parts.ts'
import { Bed, Boards, Grains, Slosh, Squeak, Tread } from './rolling.ts'
import { Air, Skid } from './sliding.ts'
import { Stretch } from './stretch.ts'

export class RoadSynth implements Feel {
  speed = 0
  spin = 0
  squeal = 0
  scrape = 0
  wind = 0

  hiss = 0
  tone = 900
  spray = 0
  rumble = 0
  hum = 0
  grain = 0
  density = 40
  pitch = 2400
  plank = 0
  gap = 0.4
  body = 210
  squeak = 0
  slosh = 0
  wash = 0

  #on: Stretch
  #bed: Bed
  #tread: Tread
  #grains: Grains
  #boards: Boards
  #squeak: Squeak
  #slosh: Slosh
  #skid: Skid
  #air: Air

  constructor(rate: number) {
    this.#on = new Stretch(rate)
    this.#bed = new Bed(rate)
    this.#tread = new Tread(rate)
    this.#grains = new Grains(rate)
    this.#boards = new Boards(rate)
    this.#squeak = new Squeak(rate)
    this.#slosh = new Slosh(rate)
    this.#skid = new Skid(this.#on)
    this.#air = new Air(this.#on)
  }

  render(road: Float32Array, left: Float32Array, right: Float32Array) {
    road.fill(0)
    left.fill(0)
    right.fill(0)
    const on = this.#on
    for (let at = 0; at < road.length; at += CHUNK) {
      on.advance(this.speed, this.wash, Math.min(CHUNK, road.length - at))
      this.#bed.render(road, at, on, this)
      this.#tread.render(road, at, on, this)
      this.#grains.render(road, at, on, this, this.spin)
      this.#boards.render(road, at, on, this)
      this.#squeak.render(road, at, on, this)
      this.#slosh.render(road, at, on, this)
      this.#skid.render(road, at, on, this.squeal, this.scrape)
      this.#air.render(left, right, at, on, this.wind)
    }
  }
}
