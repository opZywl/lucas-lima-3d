import type { Mood } from '../sky/moods'
import type { Sky, Weathering } from '../sky/sky'
import { damp } from './ease'

export class Spell {
  goal = 0
  rate = 1.1
  #sky: Sky
  #own: Weathering
  #cast = false

  constructor(sky: Sky, mood: Partial<Mood>) {
    this.#sky = sky
    this.#own = { mood, weight: 0 }
  }

  get weight() {
    return this.#own.weight
  }

  set weight(value: number) {
    this.#own.weight = value
  }

  get mood() {
    return this.#own.mood
  }

  step(dt: number) {
    const own = this.#own
    own.weight = damp(own.weight, this.goal, this.rate, dt)
    if (Math.abs(own.weight - this.goal) < 0.004) own.weight = this.goal
    const wanted = own.weight > 0
    if (wanted === this.#cast) return
    this.#cast = wanted
    const { spells } = this.#sky
    if (wanted) spells.push(own)
    else {
      const at = spells.indexOf(own)
      if (at >= 0) spells.splice(at, 1)
    }
  }

  drop() {
    this.goal = this.#own.weight = 0
    this.step(0)
  }
}
