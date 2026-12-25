import { between, clamp, Dice, mix, settle, Wander } from './parts.ts'

const IDLE = 780
const REDLINE = 6500

export class Temper {
  rpm = IDLE
  load = 0
  throttle = 0
  boost = 0
  gear = 1
  power = 0

  revs = IDLE
  pace = 0
  alive = 0
  work = 0
  open = 0
  calm = 0
  heat = 0
  crackle = 0
  cut = 0
  spool = 0
  puff = 0
  vented = false

  #embers = 0
  #aim = IDLE
  #held = 0
  #armed = false
  #gear = 1
  #flare = 0
  #lit = false
  #hunt: Wander
  #burst: Wander

  constructor(dice: Dice) {
    this.#hunt = new Wander(dice, 1.7)
    this.#burst = new Wander(dice, 5.5)
  }

  update(seconds: number) {
    this.#ignite(seconds)
    const wobble = this.#hunt.step(seconds) * mix(17, 5, between(this.revs, 900, 2600))
    this.#aim = settle(this.#aim, this.rpm + this.#flare * 1250, seconds, 0.014)
    this.revs = settle(this.revs, this.#aim + wobble, seconds, 0.014)
    this.pace = clamp(this.revs / REDLINE, 0, 1.15)
    this.alive = settle(this.alive, this.power, seconds, this.power > this.alive ? 0.07 : 0.14)
    this.#shift()
    this.work = settle(this.work, this.load * (1 - 0.5 * this.cut), seconds, 0.02)
    this.open = settle(this.open, Math.max(this.load, this.throttle * 0.6) * (1 - 0.5 * this.cut), seconds, 0.028)
    this.#held = settle(this.#held, this.load, seconds, 0.16)
    this.cut = settle(this.cut, 0, seconds, 0.06)
    const resting = this.throttle < 0.02 && this.revs < 1200
    this.calm = settle(this.calm, resting ? 1 : 0, seconds, resting ? 3 : 0.12)
    const coasting = between(this.revs, 1900, 3200) * (1 - between(this.work, 0.02, 0.12))
    this.#warm(seconds)
    this.heat = this.#embers * coasting
    this.crackle = this.heat * (0.03 + 0.3 * Math.max(0, this.#burst.step(seconds)) ** 2)
    this.#blow(seconds)
  }

  #ignite(seconds: number) {
    if (this.power > 0.5 && !this.#lit) {
      this.#lit = true
      this.#flare = 1
    } else if (this.power < 0.5) this.#lit = false
    this.#flare = settle(this.#flare, 0, seconds, 0.38)
  }

  #shift() {
    if (this.gear === this.#gear) return
    this.#gear = this.gear
    this.cut = Math.max(this.cut, between(this.revs, 1500, 3500))
  }

  #warm(seconds: number) {
    const burning = this.load > 0.35
    this.#embers = settle(this.#embers, burning ? 1 : 0, seconds, burning ? 0.6 : 1.1)
  }

  #blow(seconds: number) {
    const pressure = Math.pow(between(this.revs, 1300, 5600), 0.7) * mix(0.14, 1, this.load) * (1 + this.boost * 0.12)
    this.spool = settle(this.spool, pressure, seconds, pressure > this.spool ? 0.42 : 0.7)
    this.vented = false
    if (this.load > 0.4) this.#armed = true
    if (this.#armed && this.load < 0.14 && this.#held > 0.24) {
      this.#armed = false
      this.vented = true
      this.puff = Math.max(this.puff, between(this.spool, 0.3, 0.95) * (this.cut > 0.2 ? 0.55 : 1))
    }
    this.puff = settle(this.puff, 0, seconds, 0.13)
  }
}
