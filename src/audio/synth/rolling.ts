import type { Feel } from './feel.ts'
import { clamp, Fader, Filter, mix } from './parts.ts'
import type { Stretch } from './stretch.ts'

const TREAD = 0.066

export class Bed {
  #hiss: Filter
  #spray: Filter
  #rumble: Filter
  #hissing = new Fader()
  #spraying = new Fader()
  #rumbling = new Fader()

  constructor(rate: number) {
    this.#hiss = new Filter(rate, 900, 0.6)
    this.#spray = new Filter(rate, 5200, 0.6)
    this.#rumble = new Filter(rate, 96, 0.8)
  }

  render(out: Float32Array, at: number, on: Stretch, feel: Feel) {
    const { white, other, sway, count, seconds, rough } = on
    const deep = Math.pow(clamp(on.pace / 30, 0, 1.5), 0.9)
    const hissing = this.#hissing.aim(feel.hiss * on.rolling * 0.62, seconds, count)
    const rumbling = this.#rumbling.aim(feel.rumble * deep * 1.3, seconds, count)
    this.#hiss.tune(feel.tone * mix(0.8, 1.25, clamp(on.pace / 30)), 0.6)
    if (hissing || rumbling) {
      for (let i = 0; i < count; i++) {
        this.#hissing.level += this.#hissing.slope
        this.#rumbling.level += this.#rumbling.slope
        this.#hiss.step(white[i])
        this.#rumble.step(other[i] * rough)
        out[at + i] += (this.#hiss.band * this.#hissing.level + this.#rumble.band * this.#rumbling.level) * sway[i]
      }
    }
    if (!this.#spraying.aim(feel.spray * on.rolling * 0.3, seconds, count)) return
    for (let i = 0; i < count; i++) {
      this.#spraying.level += this.#spraying.slope
      this.#spray.step(white[i])
      out[at + i] += this.#spray.band * this.#spraying.level
    }
  }
}

export class Tread {
  #blocks: Filter
  #edges: Filter
  #fader = new Fader()

  constructor(rate: number) {
    this.#blocks = new Filter(rate, 240, 6)
    this.#edges = new Filter(rate, 480, 5)
  }

  render(out: Float32Array, at: number, on: Stretch, feel: Feel) {
    const { white, other, sway, count } = on
    if (!this.#fader.aim(feel.hum * on.rolling * 0.8, on.seconds, count)) return
    const pitch = Math.max(30, on.pace / TREAD)
    this.#blocks.tune(pitch, 6)
    this.#edges.tune(pitch * 2.06, 5)
    for (let i = 0; i < count; i++) {
      this.#fader.level += this.#fader.slope
      this.#blocks.step(other[i])
      this.#edges.step(white[i])
      out[at + i] += (this.#blocks.band + this.#edges.band * 0.35) * this.#fader.level * sway[i]
    }
  }
}

export class Grains {
  #small: Filter
  #middle: Filter
  #large: Filter
  #fader = new Fader()

  constructor(rate: number) {
    this.#small = new Filter(rate, 4300, 3)
    this.#middle = new Filter(rate, 2400, 3.4)
    this.#large = new Filter(rate, 1250, 3)
  }

  render(out: Float32Array, at: number, on: Stretch, feel: Feel, spin: number) {
    const { dice, count, sway } = on
    const busy = on.pace + spin * 9
    const crunch = Math.pow(clamp(busy / 16, 0, 1.4), 0.8)
    if (!this.#fader.aim(feel.grain * crunch, on.seconds, count)) return
    const chance = clamp((feel.density * busy) / on.rate, 0, 0.35)
    const crowd = 1 / Math.sqrt(1 + chance * 40)
    this.#small.tune(feel.pitch * 1.75 * (1 + dice.noise() * 0.24), 3)
    this.#middle.tune(feel.pitch * (1 + dice.noise() * 0.24), 3.4)
    this.#large.tune(feel.pitch * 0.52 * (1 + dice.noise() * 0.24), 2.6)
    for (let i = 0; i < count; i++) {
      this.#fader.level += this.#fader.slope
      let chip = 0
      let pebble = 0
      let stone = 0
      if (dice.unit() < chance) {
        const size = dice.unit()
        const hit = (0.12 + size * size * size * 2.2) * (dice.unit() < 0.5 ? -crowd : crowd)
        if (size > 0.8) stone = hit * 8
        else if (size > 0.42) pebble = hit * 6.5
        else chip = hit * 5
      }
      this.#small.step(chip)
      this.#middle.step(pebble)
      this.#large.step(stone)
      out[at + i] += (this.#small.band + this.#middle.band + this.#large.band) * this.#fader.level * sway[i]
    }
  }
}

export class Boards {
  #deck: Filter
  #joist: Filter
  #fader = new Fader()
  #way = [0, 0.37]
  #knock = [0, 0]

  constructor(rate: number) {
    this.#deck = new Filter(rate, 210, 4)
    this.#joist = new Filter(rate, 470, 5)
  }

  render(out: Float32Array, at: number, on: Stretch, feel: Feel) {
    const { dice, white, other, count } = on
    if (!this.#fader.aim(feel.plank * clamp(on.pace / 5) * 0.8, on.seconds, count)) return
    const step = on.travel / feel.gap
    this.#deck.tune(feel.body, 4)
    this.#joist.tune(feel.body * 2.27, 5)
    for (let i = 0; i < count; i++) {
      this.#fader.level += this.#fader.slope
      let thump = 0
      for (let axle = 0; axle < 2; axle++) {
        this.#way[axle] += step
        if (this.#way[axle] >= 1) {
          this.#way[axle] -= 1 + dice.noise() * 0.16
          this.#knock[axle] = 0.55 + dice.unit() * 0.75
        }
        thump += this.#knock[axle]
        this.#knock[axle] *= 0.994
      }
      this.#deck.step(thump * (0.75 + 0.25 * white[i]))
      this.#joist.step(thump * (0.5 + 0.5 * other[i]))
      out[at + i] += (this.#deck.band + this.#joist.band * 0.6) * this.#fader.level
    }
  }
}

export class Squeak {
  #high: Filter
  #low: Filter
  #fader = new Fader()

  constructor(rate: number) {
    this.#high = new Filter(rate, 1250, 9)
    this.#low = new Filter(rate, 760, 6)
  }

  render(out: Float32Array, at: number, on: Stretch, feel: Feel) {
    const { dice, white, sway, count } = on
    const slow = clamp(on.pace / 1.5) * clamp(1.35 - on.pace / 15)
    if (!this.#fader.aim(feel.squeak * slow * (0.4 + dice.unit()), on.seconds, count, 0.02)) return
    this.#high.tune(1180 + 210 * dice.noise() + 14 * on.pace, 9)
    this.#low.tune(740 + 90 * dice.noise(), 6)
    for (let i = 0; i < count; i++) {
      this.#fader.level += this.#fader.slope
      this.#high.step(white[i])
      this.#low.step(white[i])
      out[at + i] += (this.#high.band * 0.5 + this.#low.band * 0.42) * this.#fader.level * sway[i]
    }
  }
}

export class Slosh {
  #wash: Filter
  #bubble: Filter
  #fader = new Fader()

  constructor(rate: number) {
    this.#wash = new Filter(rate, 900, 0.7)
    this.#bubble = new Filter(rate, 520, 6)
  }

  render(out: Float32Array, at: number, on: Stretch, feel: Feel) {
    const { dice, other, sway, count, rough } = on
    if (!this.#fader.aim(feel.slosh * clamp(on.pace / 6, 0, 1.3) * rough, on.seconds, count)) return
    this.#wash.tune(700 + 26 * on.pace, 0.7)
    this.#bubble.tune(420 + 260 * dice.unit(), 6)
    for (let i = 0; i < count; i++) {
      this.#fader.level += this.#fader.slope
      const drop = other[i]
      this.#wash.step(drop)
      this.#bubble.step(drop * drop * drop)
      out[at + i] += (this.#wash.band * 0.4 + this.#bubble.band * 0.9) * this.#fader.level * sway[i]
    }
  }
}
