import { Crank } from './crank.ts'
import { CHUNK, clamp, Dice, Filter, mix, Pipe, soften, wave } from './parts.ts'
import { Temper } from './temper.ts'

export class EngineSynth extends Temper {
  #rate: number
  #dice: Dice
  #crank: Crank
  #white = new Float32Array(CHUNK)
  #loud = 0
  #throat = 0
  #lean = 0
  #tap = 0
  #whine = 0
  #flutter = 0
  #collector: Pipe
  #tail: Pipe
  #floor: Filter
  #rumble: Filter
  #bark: Filter
  #rasp: Filter
  #muffler: Filter
  #gas: Filter
  #plenum: Filter
  #trumpet: Filter
  #inhale: Filter
  #hush: Filter
  #valves: Filter
  #vent: Filter
  #sizzle: Filter

  constructor(rate: number) {
    const dice = new Dice(7321)
    super(dice)
    this.#rate = rate
    this.#dice = dice
    this.#crank = new Crank(rate, dice)
    this.#collector = new Pipe(rate, 0.0112, 0.34, 1100)
    this.#tail = new Pipe(rate, 0.0019, 0.38, 2600)
    this.#floor = new Filter(rate, 40, 0.7071)
    this.#rumble = new Filter(rate, 88, 0.9)
    this.#bark = new Filter(rate, 460, 1.3)
    this.#rasp = new Filter(rate, 1250, 0.9)
    this.#muffler = new Filter(rate, 400, 0.65)
    this.#gas = new Filter(rate, 1900, 0.45)
    this.#plenum = new Filter(rate, 176, 2)
    this.#trumpet = new Filter(rate, 395, 2.6)
    this.#inhale = new Filter(rate, 880, 1.4)
    this.#hush = new Filter(rate, 1700, 0.6)
    this.#valves = new Filter(rate, 3300, 2.4)
    this.#vent = new Filter(rate, 2600, 0.8)
    this.#sizzle = new Filter(rate, 5200, 0.8)
  }

  render(rear: Float32Array, front: Float32Array) {
    for (let at = 0; at < rear.length; at += CHUNK) {
      const count = Math.min(CHUNK, rear.length - at)
      this.update(count / this.#rate)
      this.#dice.fill(this.#white, count)
      this.#crank.turn(this, count)
      this.#exhaust(rear, at, count)
      this.#intake(front, at, count)
      this.#turbo(front, at, count)
    }
  }

  #exhaust(out: Float32Array, at: number, count: number) {
    const { flow } = this.#crank
    const white = this.#white
    const { work, pace, heat } = this
    const drive = mix(0.55, 1.1, work) * mix(0.9, 1.2, pace)
    const makeup = 1 / Math.sqrt(drive)
    const steam = mix(0.12, 0.3, work) + heat * 0.3
    const body = mix(0.5, 0.24, pace)
    const bark = mix(0.14, 0.6, work) * mix(0.55, 1, pace) + heat * 0.35
    const rasp = mix(0.03, 0.22, work * work) * mix(0.5, 1, pace) + heat * 0.18
    const breath = mix(0.07, 0.2, work) * mix(0.7, 1, pace) + heat * 0.16
    const loud = mix(1.12, 0.86, pace) * mix(0.8, 1, work) * mix(1, 0.66, this.calm) * this.alive
    const slope = (loud - this.#loud) / count
    this.#muffler.tune(mix(300, 2100, clamp(work * 0.72 + pace * 0.34 + heat * 0.25)), 0.65)
    let gain = this.#loud
    for (let i = 0; i < count; i++) {
      const noise = white[i]
      const stream = this.#tail.step(this.#collector.step(flow[i] * (1 + noise * steam)))
      this.#floor.step(stream)
      const bent = soften(this.#floor.high * drive) * makeup
      this.#lean += (bent - this.#lean) * 0.002
      const driven = bent - this.#lean
      this.#rumble.step(driven)
      this.#bark.step(driven)
      this.#rasp.step(driven)
      this.#gas.step(noise * (0.12 + Math.abs(driven)))
      gain += slope
      out[at + i] = (this.#muffler.step(driven + this.#bark.band * bark) + this.#rumble.band * body + this.#rasp.band * rasp + this.#gas.band * breath) * gain
    }
    this.#loud = loud
  }

  #intake(out: Float32Array, at: number, count: number) {
    const { phase, breath, ticked } = this.#crank
    const white = this.#white
    const wide = mix(0.045, 1, this.open * this.open) * mix(0.42, 1, this.pace) * mix(1, 0.6, this.calm) * this.alive
    const chatter = mix(0.02, 0.07, this.pace) * this.alive
    const slope = (wide - this.#throat) / count
    let gain = this.#throat
    let tap = this.#tap
    for (let i = 0; i < count; i++) {
      const noise = white[i]
      const suck = wave(phase[i] * 0.5)
      const draw = suck * suck * breath
      const gulp = draw * draw * (1 + noise * 0.4)
      this.#plenum.step(draw)
      this.#trumpet.step(gulp * draw)
      this.#inhale.step(noise * gulp)
      this.#hush.step(noise * draw)
      if (i === ticked) tap = 1
      tap *= 0.987
      this.#valves.step(noise * (tap + 0.12))
      gain += slope
      out[at + i] = (this.#plenum.band * 0.42 + this.#trumpet.band * 1.1 + this.#inhale.band * 0.5 + this.#hush.band * 0.2) * gain + this.#valves.band * chatter
    }
    this.#throat = wide
    this.#tap = tap
  }

  #turbo(out: Float32Array, at: number, count: number) {
    const { spool, puff } = this
    if (this.vented) this.#flutter = 0.1
    if (spool < 0.12 && puff < 0.002) return
    const white = this.#white
    const whistle = spool * spool * mix(0.12, 1, this.work) * (1 + this.boost * 0.7) * 0.03 * this.alive
    const release = 0.85 * this.alive
    const pitch = (1700 + 5900 * spool) / this.#rate
    const chop = mix(17, 34, puff) / this.#rate
    this.#vent.tune(mix(1300, 3600, puff), 0.8)
    for (let i = 0; i < count; i++) {
      const noise = white[i]
      this.#whine += pitch * (1 + noise * 0.02)
      this.#flutter += chop
      this.#vent.step(noise * puff * (0.35 + 0.65 * Math.max(0, wave(this.#flutter))))
      this.#sizzle.step(noise)
      out[at + i] += (wave(this.#whine) + 0.2 * wave(this.#whine * 2) + this.#sizzle.band * 0.6) * whistle + this.#vent.band * release
    }
    this.#whine %= 1
    this.#flutter %= 1
  }
}
