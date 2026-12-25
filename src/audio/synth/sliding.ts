import { clamp, Fader, Filter, mix, settle, Wander, wave } from './parts.ts'
import type { Stretch } from './stretch.ts'

export class Skid {
  #tyre: Filter
  #scrub: Filter
  #loose: Filter
  #crying = new Fader()
  #scraping = new Fader()
  #cry: Wander
  #shake: Wander
  #slip: Wander
  #stick: Wander
  #one = 0
  #two = 0

  constructor(on: Stretch) {
    this.#tyre = new Filter(on.rate, 1700, 0.8)
    this.#scrub = new Filter(on.rate, 1700, 0.7)
    this.#loose = new Filter(on.rate, 1150, 0.6)
    this.#cry = new Wander(on.dice, 13)
    this.#shake = new Wander(on.dice, 41)
    this.#slip = new Wander(on.dice, 170)
    this.#stick = new Wander(on.dice, 130)
  }

  render(out: Float32Array, at: number, on: Stretch, squeal: number, scrape: number) {
    this.#squeal(out, at, on, squeal)
    const { white, count, rough } = on
    if (!this.#scraping.aim(scrape * 0.42 * rough, on.seconds, count)) return
    this.#loose.tune(mix(820, 1500, scrape), 0.6)
    for (let i = 0; i < count; i++) {
      this.#scraping.level += this.#scraping.slope
      this.#loose.step(white[i])
      out[at + i] += this.#loose.band * this.#scraping.level
    }
  }

  #squeal(out: Float32Array, at: number, on: Stretch, squeal: number) {
    const { white, count, rate, seconds } = on
    const cry = this.#cry.step(seconds)
    const shake = 1 + 0.3 * this.#shake.step(seconds)
    if (!this.#crying.aim(squeal * shake, seconds, count, squeal > this.#crying.level ? 0.045 : 0.075)) return
    const pitch = (620 + 290 * squeal + 4 * on.pace + 44 * cry) / rate
    const step = 1 / rate
    for (let i = 0; i < count; i++) {
      this.#crying.level += this.#crying.slope
      const level = this.#crying.level
      this.#one += pitch * (1 + this.#slip.step(step) * 0.13)
      this.#two += pitch * 1.137 * (1 + this.#stick.step(step) * 0.16)
      const reed = 0.6 * (wave(this.#one) + 0.42 * wave(this.#one * 2) + 0.2 * wave(this.#one * 3)) + 0.4 * (wave(this.#two) + 0.35 * wave(this.#two * 2))
      this.#tyre.step(reed)
      this.#scrub.step(white[i])
      out[at + i] += (this.#tyre.low * 0.24 * level + this.#scrub.band * 0.3) * level
    }
    this.#one %= 1
    this.#two %= 1
  }
}

export class Air {
  #deep: Filter[]
  #rush: Filter[]
  #fader = new Fader()
  #gusts: Wander
  #flutter: Wander
  #strength = 0

  constructor(on: Stretch) {
    this.#deep = [new Filter(on.rate, 420), new Filter(on.rate, 470)]
    this.#rush = [new Filter(on.rate, 1700, 0.5), new Filter(on.rate, 1900, 0.5)]
    this.#gusts = new Wander(on.dice, 0.9)
    this.#flutter = new Wander(on.dice, 6.5)
  }

  render(left: Float32Array, right: Float32Array, at: number, on: Stretch, wind: number) {
    const { white, other, count, seconds } = on
    this.#strength = settle(this.#strength, wind, seconds, 0.12)
    const churn = 1 + this.#flutter.step(seconds) * 0.3 + this.#gusts.step(seconds) * 0.28
    if (!this.#fader.aim(this.#strength * this.#strength * churn, seconds, count, 0.05)) return
    const tone = mix(300, 720, clamp(this.#strength))
    this.#deep[0].tune(tone, 0.7)
    this.#deep[1].tune(tone * 1.13, 0.7)
    for (let i = 0; i < count; i++) {
      this.#fader.level += this.#fader.slope
      this.#deep[0].step(white[i])
      this.#deep[1].step(other[i])
      this.#rush[0].step(white[i])
      this.#rush[1].step(other[i])
      left[at + i] += (this.#deep[0].band + this.#rush[0].band * 0.3) * this.#fader.level
      right[at + i] += (this.#deep[1].band + this.#rush[1].band * 0.3) * this.#fader.level
    }
  }
}
