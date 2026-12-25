import { CHUNK, clamp, Dice, settle, Wander, wave } from './parts.ts'

const LAP = 2.5

export class Stretch {
  rate: number
  dice = new Dice(90210)
  white = new Float32Array(CHUNK)
  other = new Float32Array(CHUNK)
  sway = new Float32Array(CHUNK)
  count = CHUNK
  seconds = 0
  pace = 0
  travel = 0
  rough = 1
  rolling = 0
  #turn = 0
  #roughen = new Wander(this.dice, 23)
  #swell = new Wander(this.dice, 3.1)

  constructor(rate: number) {
    this.rate = rate
  }

  advance(speed: number, wash: number, count: number) {
    this.count = count
    this.seconds = count / this.rate
    this.pace = settle(this.pace, speed, this.seconds, 0.03)
    this.travel = this.pace / this.rate
    this.rolling = Math.pow(clamp(this.pace / 30, 0, 1.5), 1.45)
    this.rough = 1 + this.#roughen.step(this.seconds) * 0.24
    this.dice.fill(this.white, count)
    this.dice.fill(this.other, count)
    const swell = 1 + wash * 0.45 * this.#swell.step(this.seconds)
    const spin = this.travel / LAP
    for (let i = 0; i < count; i++) {
      this.#turn += spin
      this.sway[i] = swell + wash * 0.2 * wave(this.#turn)
    }
    this.#turn %= 1
  }
}
