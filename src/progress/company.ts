import type { Ledger } from './ledger.ts'

export interface Creature {
  kind: string
  x: number
  z: number
}

interface Spot {
  x: number
  z: number
}

const NEAR = 9
const CALM = 1.2
const HAIL = 10
const TICK = 0.4

export class Company {
  #ledger: Ledger
  #creatures: Creature[]
  #people: () => readonly Spot[]
  #clock = 0

  constructor(ledger: Ledger, creatures: Creature[], people: () => readonly Spot[]) {
    this.#ledger = ledger
    this.#creatures = creatures
    this.#people = people
  }

  update(dt: number, x: number, z: number, speed: number) {
    this.#clock += dt
    if (this.#clock < TICK) return
    this.#clock = 0
    for (const creature of this.#creatures) {
      if (Math.hypot(creature.x - x, creature.z - z) > NEAR) continue
      this.#ledger.mark('animals', creature.kind)
      if (creature.kind === 'capybara' && speed < CALM) this.#ledger.reach('capybara', 1)
    }
  }

  honk(x: number, z: number) {
    this.#people().forEach((person, i) => {
      if (Math.hypot(person.x - x, person.z - z) < HAIL) this.#ledger.mark('greet', String(i))
    })
  }
}
