import { span } from './dice.ts'
import type { Home } from './homes.ts'
import type { Person, Town } from './person.ts'
import { begin } from './stays.ts'

export interface View {
  sees(x: number, y: number, z: number, margin: number): boolean
}

const TICK = 0.16
const FAR = 105
const LIMIT = 190
const SLACK = 14
const JUMP = 60

export class Stream {
  readonly #homes: Home[]
  readonly #town: Town
  readonly #dress: (person: Person, home: Home) => void
  #clock = 0
  #x = NaN
  #z = NaN
  #fresh = true

  constructor(homes: Home[], town: Town, dress: (person: Person, home: Home) => void) {
    this.#homes = homes
    this.#town = town
    this.#dress = dress
  }

  #locate(home: Home) {
    if (!home.route) return
    const { route } = home
    route.sample(route.pendulum(home.start + home.dir * home.cruise * this.#town.time))
    home.x = route.px
    home.z = route.pz
    home.y = this.#town.ground.height(home.x, home.z)
  }

  #hidden(x: number, y: number, z: number, view: View) {
    return span(x - this.#x, z - this.#z) > FAR || !view.sees(x, y + 0.9, z, 2.5)
  }

  update(dt: number, x: number, z: number, view: View) {
    this.#clock -= dt
    const jump = !(span(x - this.#x, z - this.#z) < JUMP)
    this.#x = x
    this.#z = z
    if (this.#clock > 0 && !jump) return
    this.#clock = TICK
    const rush = jump && !this.#fresh
    const first = this.#fresh
    this.#fresh = false
    for (const home of this.#homes) {
      const { person, scene } = home
      if (person) home.rank = span(person.actor.x - x, person.actor.z - z)
      else {
        this.#locate(home)
        home.rank = scene ? span(scene.x - x, scene.z - z) : span(home.x - x, home.z - z)
      }
    }
    const most = jump ? this.#town.people.length : 2
    for (let n = 0; n < most; n++) if (!this.#swap(view, jump, rush, first, n)) break
  }

  #swap(view: View, jump: boolean, rush: boolean, first: boolean, turn: number) {
    let best: Home | null = null
    for (const home of this.#homes) {
      if (home.person || home.rank > LIMIT || (best && home.rank >= best.rank)) continue
      if (jump || this.#hidden(home.x, home.y, home.z, view)) best = home
    }
    if (!best) return false
    let person: Person | null = null
    let worst: Home | null = null
    for (const p of this.#town.people) {
      if (!p.home) {
        person = p
        worst = null
        break
      }
      const { rank } = p.home
      if ((worst && rank <= worst.rank) || rank < best.rank + SLACK || p.mode === 'fly' || p.mode === 'leap') continue
      if (rush || this.#hidden(p.actor.x, p.actor.y, p.actor.z, view)) {
        worst = p.home
        person = p
      }
    }
    if (!person) return false
    if (worst) worst.person = null
    person.home = best
    best.person = person
    person.born = first ? -0.05 * turn : jump || best.rank <= FAR ? 1 : 0
    this.#dress(person, best)
    begin(this.#town, person)
    return true
  }
}
