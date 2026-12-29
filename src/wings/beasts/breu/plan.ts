import { clamp } from '../../math.ts'
import { burrow } from './acts/drift.ts'
import { beam, gallop, prank, sit, sniff, snow, stroll, sulk, sun, wait } from './acts/ground.ts'
import { hide } from './acts/hide.ts'
import { home } from './acts/home.ts'
import { peep, roof } from './acts/perch.ts'
import { escort, pass, skim, stunt, tempest } from './acts/sky.ts'
import { LAMP, boast, lantern } from './acts/spark.ts'
import { debut, strike } from './acts/strike.ts'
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
}

export interface Now {
  still: number
  afloat: boolean
  night: number
  beach: number
  village: number
  storm: number
}

const land = (value: number) => (_: Self, { afloat }: Now) => (afloat ? 0 : value)

export const IDEAS: readonly Idea[] = [
  { name: 'debut', run: (me) => debut(me, true), keen: () => 0 },
  { name: 'strike', run: strike, keen: (me, { afloat }) => (afloat || me.pace > 27 ? 0 : 5) },
  { name: 'peep', run: peep, keen: land(3.4) },
  { name: 'roof', run: roof, keen: land(3.2) },
  { name: 'sit', run: sit, keen: (me, { afloat }) => (afloat || me.pace > 26 ? 0 : 1.5) },
  { name: 'wait', run: wait, keen: (me, { afloat }) => (afloat || me.pace < 3 || me.pace > 28 ? 0 : 1.3) },
  { name: 'gallop', run: gallop, keen: (me, { afloat }) => (afloat || me.pace < 5 || me.pace > 25 ? 0 : 2.2) },
  { name: 'hide', run: hide, keen: (me, { afloat }) => (me.pace < 5 || me.pace > 26 ? 0 : afloat ? 2.4 : 2.2) },
  { name: 'sniff', run: sniff, keen: (_, { afloat, still }) => (afloat || still < 2.4 ? 0 : 5) },
  { name: 'beam', run: beam, keen: (_, { afloat, still, night }) => (afloat || still < 1 || night < 0.35 ? 0 : 5) },
  { name: 'stroll', run: stroll, keen: land(1.2) },
  { name: 'sun', run: sun, keen: (_, { afloat, beach }) => (afloat ? 0 : beach * 3) },
  { name: 'snow', run: snow, keen: (_, { afloat, village }) => (afloat ? 0 : village * 6) },
  { name: 'burrow', run: burrow, keen: (me, { afloat, village }) => (afloat || me.pace < 5 || me.pace > 26 ? 0 : village * 3.6) },
  { name: 'prank', run: prank, keen: land(2.6) },
  { name: 'sulk', run: sulk, keen: (me, { afloat }) => (afloat ? 0 : me.mood > 0 ? 14 : 0.2) },
  { name: 'pass', run: (me) => pass(me), keen: (_, { afloat }) => (afloat ? 1.2 : 1) },
  { name: 'stunt', run: stunt, keen: () => 0.9 },
  { name: 'boast', run: boast, keen: () => 1.4 },
  { name: 'skim', run: skim, keen: (_, { afloat }) => (afloat ? 2.2 : 1.5) },
  { name: 'escort', run: escort, keen: (_, { afloat }) => (afloat ? 2.6 : 0) },
  { name: 'storm', run: tempest, keen: (_, { storm }) => (storm > 0.45 ? 8 : 0) },
  { name: 'lantern', run: lantern, keen: ({ car }) => (Math.hypot(car.position.x - LAMP.x, car.position.z - LAMP.z) < 340 ? 1.8 : 0) },
  { name: 'home', run: (me) => home(me), keen: (me, { afloat }) => (me.throne && me.court < (afloat ? AFLOAT : ASHORE) ? 6 : 0) }
]

export class Plan {
  last = ''
  readonly done = new Map<string, number>()
  readonly now: Now = { still: 0, afloat: false, night: 0, beach: 0, village: 0, storm: 0 }
  #tried = new Set<string>()
  #rounds = 0

  look(me: Self, dt: number) {
    const { now } = this
    const { car, realm } = me
    const { weights, night } = realm.ctx.climate
    now.still = me.pace < 0.8 && !car.airborne ? now.still + dt : 0
    now.afloat = !!car.afloat
    now.night = night
    now.beach = night > 0.4 ? 0 : (weights.praia ?? 0)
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
