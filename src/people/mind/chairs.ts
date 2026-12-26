import { span } from './dice.ts'
import type { Home } from './homes.ts'
import type { Town } from './person.ts'
import { perform, SCRIPTS } from './scripts.ts'
import { resume } from './stays.ts'
import type { Things } from './things.ts'

const DRIFT = 0.3
const LEVEL = 0.93
const REACH = 1

export class Chairs {
  readonly #things: Things
  readonly #homes: Home[]
  readonly #handles: Int32Array
  #known = -1
  #next = 0

  constructor(homes: readonly Home[], things: Things) {
    this.#things = things
    this.#homes = homes.filter(({ chair }) => chair)
    this.#handles = new Int32Array(this.#homes.length).fill(-1)
  }

  #match() {
    const { ids, pose, count } = this.#things
    this.#known = count
    for (const [k, { chair }] of this.#homes.entries()) {
      if (this.#handles[k] >= 0) continue
      const { body, at } = chair!
      let gap = REACH
      for (let i = 0; i < count; i++) {
        const d = span(pose[i * 7] - at[0], pose[i * 7 + 2] - at[2])
        if (d >= gap || !ids[i].startsWith(body)) continue
        gap = d
        this.#handles[k] = i
      }
    }
  }

  #moved(k: number) {
    const i = this.#handles[k] * 7
    if (i < 0) return true
    const { pose } = this.#things
    const { at } = this.#homes[k].chair!
    const lean = 1 - 2 * (pose[i + 3] * pose[i + 3] + pose[i + 5] * pose[i + 5])
    return span(pose[i] - at[0], pose[i + 2] - at[2]) > DRIFT || Math.abs(pose[i + 1] - at[1]) > DRIFT || lean < LEVEL
  }

  update(town: Town, all = false) {
    if (this.#things.count !== this.#known) this.#match()
    const { length } = this.#homes
    for (let n = all ? length : Math.min(2, length); n > 0; n--) {
      this.#next = (this.#next + 1) % length
      this.#check(town, this.#next)
    }
  }

  #check(town: Town, k: number) {
    const home = this.#homes[k]
    const lost = this.#moved(k)
    if (lost === home.lost) return
    home.lost = lost
    const { person: p } = home
    if (!p || (p.mode !== 'spot' && p.mode !== 'perch' && p.mode !== 'back')) return
    if (!lost || p.mode === 'back') resume(town, p)
    else perform(town, p, SCRIPTS.robbed)
  }
}
