import { clamp } from '../../math.ts'
import { home } from './acts/home.ts'
import { landing, launch, vista } from './acts/lair.ts'
import { block, loom, peak } from './acts/land.ts'
import { escort, far, pass, race, sweep, tempest } from './acts/sky.ts'
import { meadow, snatch } from './acts/snatch.ts'
import { FLIGHTS, soar } from './acts/soar.ts'
import { LAMP, lantern } from './acts/spark.ts'
import { debut } from './acts/strike.ts'
import type { Script, Self } from './self.ts'

const AFLOAT = 265
const ASHORE = 130
const REST = 420
const TRIES = 12
const FRESH = 120
const PATIENT = 9

export interface Idea {
  readonly name: string
  readonly run: (me: Self) => Script
  readonly keen: (me: Self, now: Now) => number
  readonly patience?: number
}

export interface Now {
  still: number
  afloat: boolean
  night: number
  village: number
  storm: number
}

const land = (value: number, most = 30) => (me: Self, { afloat }: Now) => (afloat || me.pace > most ? 0 : value)

export const IDEAS: readonly Idea[] = [
  { name: 'debut', run: (me) => debut(me, true), keen: () => 0 },
  ...FLIGHTS.map((name) => ({ name, run: (me: Self) => soar(me, name, Math.floor(me.age * 9), 1.2), keen: () => 0 })),
  { name: 'block', run: block, keen: land(5, 28), patience: 6 },
  { name: 'loom', run: loom, keen: land(4.5, 24), patience: 6 },
  { name: 'peak', run: peak, keen: land(4, 26), patience: 5 },
  { name: 'strafe', run: (me) => sweep(me, true), keen: () => 4.5, patience: 4 },
  { name: 'sweep', run: (me) => sweep(me), keen: (_, { afloat }) => (afloat ? 3 : 2.2), patience: 3 },
  { name: 'pass', run: pass, keen: () => 2.4, patience: 1.5 },
  { name: 'race', run: race, keen: (me) => (me.pace > 8 ? 2.8 : 0), patience: 1.5 },
  { name: 'far', run: far, keen: (_, { afloat, village, night }) => (afloat ? 1.2 : 1.2 + 2 * village * night), patience: 2 },
  { name: 'escort', run: escort, keen: (_, { afloat }) => (afloat ? 2.8 : 0), patience: 2 },
  { name: 'storm', run: tempest, keen: (_, { storm }) => (storm > 0.45 ? 8 : 0), patience: 2 },
  { name: 'lantern', run: lantern, keen: ({ car }) => (Math.hypot(car.position.x - LAMP.x, car.position.z - LAMP.z) < 340 ? 2 : 0) },
  { name: 'launch', run: launch, keen: (me) => (vista(me) ? 11 : 0) },
  { name: 'landing', run: landing, keen: (me) => (vista(me, 6) ? 8 : 0) },
  { name: 'snatch', run: snatch, keen: (me) => (meadow(me) ? 9 : 0), patience: 4 },
  { name: 'home', run: home, keen: (me, { afloat }) => (me.throne && me.court < (afloat ? AFLOAT : ASHORE) ? 6 : 0) }
]

export class Plan {
  last = ''
  readonly done = new Map<string, number>()
  readonly now: Now = { still: 0, afloat: false, night: 0, village: 0, storm: 0 }
  #tried = new Set<string>()
  #rounds = 0

  look(me: Self, dt: number) {
    const { now } = this
    const { car, realm } = me
    const { weights, night } = realm.ctx.climate
    now.still = me.pace < 0.8 && !car.airborne ? now.still + dt : 0
    now.afloat = !!car.afloat
    now.night = night
    now.village = weights.natal ?? 0
    now.storm = realm.storm
  }

  pick(me: Self) {
    let sum = 0
    const worth = IDEAS.map((idea) => {
      const { name } = idea
      if (name === this.last || this.#tried.has(name)) return 0
      const since = me.age - (this.done.get(name) ?? -REST)
      if (since < FRESH && this.#rounds < PATIENT && name !== 'home') return 0
      const value = idea.keen(me, this.now) * clamp(since / REST, 0.06, 1)
      sum += value
      return value
    })
    if (sum <= 0) {
      this.#tried.clear()
      this.#rounds++
      return null
    }
    let left = me.random() * sum
    for (let i = 0; i < IDEAS.length; i++) {
      left -= worth[i]
      if (left > 0 || !worth[i]) continue
      this.#tried.add(IDEAS[i].name)
      return IDEAS[i]
    }
    return null
  }

  get stuck() {
    return this.#rounds >= TRIES
  }

  begun(me: Self, name: string) {
    this.last = name
    this.done.set(name, me.age)
    this.#tried.clear()
    this.#rounds = 0
  }
}
