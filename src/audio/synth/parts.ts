export const TAU = Math.PI * 2
export const CHUNK = 128

export const clamp = (value: number, low = 0, high = 1) => (value < low ? low : value > high ? high : value)
export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount
export const between = (value: number, from: number, to: number) => clamp((value - from) / (to - from))
export const settle = (now: number, to: number, elapsed: number, time: number) => to + (now - to) * Math.exp(-elapsed / time)

const QUIET = 1e-20
const SINE = Float32Array.from({ length: 1025 }, (_, i) => Math.sin((TAU * i) / 1024))

export const wave = (turns: number) => {
  const at = (turns - Math.floor(turns)) * 1024
  const i = at | 0
  return SINE[i] + (SINE[i + 1] - SINE[i]) * (at - i)
}

export const soften = (x: number) => {
  if (x > 3) return 1
  if (x < -3) return -1
  const square = x * x
  return (x * (27 + square)) / (27 + 9 * square)
}

export class Dice {
  #seed: number

  constructor(seed: number) {
    this.#seed = seed | 0 || 1
  }

  unit() {
    let seed = this.#seed
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    this.#seed = seed
    return (seed >>> 0) / 4294967296
  }

  noise() {
    return this.unit() * 2 - 1
  }

  fill(out: Float32Array, count: number) {
    let seed = this.#seed
    for (let i = 0; i < count; i++) {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      out[i] = seed * 4.656612873e-10
    }
    this.#seed = seed
  }
}

export class Fader {
  level = 0
  slope = 0

  aim(target: number, seconds: number, count: number, time = 0.035) {
    const next = settle(this.level, target, seconds, time)
    this.slope = (next - this.level) / count
    return this.level > 1e-5 || next > 1e-5
  }
}

export class Wander {
  #dice: Dice
  #pace: number
  #from = 0
  #to = 0
  #at = 1

  constructor(dice: Dice, hz: number) {
    this.#dice = dice
    this.#pace = hz
  }

  step(seconds: number) {
    this.#at += this.#pace * seconds
    if (this.#at >= 1) {
      this.#at %= 1
      this.#from = this.#to
      this.#to = this.#dice.noise()
    }
    const t = this.#at
    return this.#from + (this.#to - this.#from) * t * t * (3 - 2 * t)
  }
}

export class Filter {
  low = 0
  band = 0
  high = 0
  #rate: number
  #damp = 1
  #a = 0
  #b = 0
  #c = 0
  #one = 0
  #two = 0

  constructor(rate: number, hz: number, q = 0.7071) {
    this.#rate = rate
    this.tune(hz, q)
  }

  tune(hz: number, q: number) {
    const g = Math.tan(Math.PI * Math.min(hz / this.#rate, 0.45))
    this.#damp = 1 / q
    this.#a = 1 / (1 + g * (g + this.#damp))
    this.#b = g * this.#a
    this.#c = g * this.#b
  }

  step(input: number) {
    const x = input + QUIET
    const rest = x - this.#two
    const one = this.#a * this.#one + this.#b * rest
    const two = this.#two + this.#b * this.#one + this.#c * rest
    this.#one = 2 * one - this.#one
    this.#two = 2 * two - this.#two
    this.low = two
    this.band = one * this.#damp
    this.high = x - this.band - two
    return two
  }
}

export class Pipe {
  #line: Float32Array
  #at = 0
  #delay: number
  #mirror: number
  #soft: number
  #dull = 0

  constructor(rate: number, seconds: number, mirror: number, hz: number) {
    this.#delay = seconds * rate
    this.#line = new Float32Array(Math.ceil(this.#delay) + 2)
    this.#mirror = mirror
    this.#soft = 1 - Math.exp((-TAU * hz) / rate)
  }

  step(input: number) {
    const line = this.#line
    let read = this.#at - this.#delay
    if (read < 0) read += line.length
    const from = read | 0
    const next = from + 1 === line.length ? 0 : from + 1
    this.#dull += (line[from] + (line[next] - line[from]) * (read - from) - this.#dull) * this.#soft
    const out = input + QUIET - this.#mirror * this.#dull
    line[this.#at] = out
    this.#at = this.#at + 1 === line.length ? 0 : this.#at + 1
    return out
  }
}
