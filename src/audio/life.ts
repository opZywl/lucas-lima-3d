import type { Mere } from '../core/layout.ts'
import type { BiomeId } from '../types.ts'
import { magic, type MagicName } from './magic.ts'
import type { Place } from './place.ts'
import type { ClipName } from './shelf.ts'
import type { PlayOptions, Point } from './voices.ts'

type Span = [number, number]

interface Habit {
  clip: ClipName
  biome: BiomeId | null
  wait: Span
  far: Span
  high: Span
  volume: Span
  spread: number
}

interface Call {
  name: MagicName
  wait: Span
  far: Span
  high: Span
  volume: Span
  ashore?: boolean
  kind?: string
}

const HABITS: Habit[] = [
  { clip: 'gull', biome: 'praia', wait: [7, 19], far: [18, 60], high: [8, 20], volume: [0.35, 0.8], spread: 0.16 },
  { clip: 'bird', biome: 'serra', wait: [3.5, 10], far: [10, 40], high: [3, 12], volume: [0.3, 0.75], spread: 0.14 },
  { clip: 'ember', biome: 'natal', wait: [2.5, 9], far: [6, 18], high: [0, 1], volume: [0.12, 0.35], spread: 0.3 },
  { clip: 'drip', biome: null, wait: [1.4, 4.5], far: [3, 14], high: [0, 2], volume: [0.25, 0.7], spread: 0.3 }
]
const NIGHT: Call[] = [
  { name: 'hoot', wait: [15, 36], far: [24, 75], high: [7, 15], volume: [0.5, 0.95] },
  { name: 'hootFar', wait: [32, 80], far: [140, 260], high: [18, 45], volume: [0.6, 1] },
  { name: 'frog', wait: [2.4, 8], far: [4, 46], high: [0.1, 0.3], volume: [0.4, 0.9], ashore: true },
  { name: 'bubbles', wait: [1.7, 3.4], far: [0, 32], high: [0.2, 0.5], volume: [0.6, 1], kind: 'cauldron' },
  { name: 'houseSnore', wait: [5, 5.6], far: [0, 60], high: [0, 0], volume: [0.85, 1], kind: 'snore' }
]
const HELD = 14
const JOLT: Span = [0, 36]
const FLAT: Span = [0, 0]
const AWAKE = 9

const pick = ([low, high]: Span) => low + (high - low) * Math.random()

export class Life {
  #left = HABITS.map(({ wait }) => pick(wait))
  #dark = NIGHT.map(({ wait }) => pick(wait))
  #spot: Point = { x: 0, y: 0, z: 0 }
  #awake = 0
  #mere: Mere | undefined
  #places: Place[]

  constructor(mere?: Mere, places: Place[] = []) {
    this.#mere = mere
    this.#places = places
  }

  update(weights: Record<BiomeId, number>, tunnel: number, shut: number, woods: number, ear: Point, dt: number, play: (name: ClipName, options: PlayOptions) => unknown) {
    for (let i = 0; i < HABITS.length; i++) {
      const habit = HABITS[i]
      const presence = habit.biome ? weights[habit.biome] * (1 - shut) : tunnel
      if (presence < 0.3) continue
      this.#left[i] -= dt
      if (this.#left[i] > 0) continue
      this.#left[i] = pick(habit.wait)
      this.#around(ear, habit.far, habit.high)
      play(habit.clip, { position: this.#spot, volume: pick(habit.volume) * presence, rate: 1 + (Math.random() - 0.5) * habit.spread, near: 14 })
    }
    this.#dusk(weights.mistico * (1 - shut), dt * (1 - 0.6 * woods), ear)
  }

  startle(ear: Point) {
    if (!this.#beside(ear, 'snore', JOLT, FLAT)) return
    if (this.#awake <= 0) magic.play('houseHuff', { position: this.#spot })
    this.#awake = AWAKE
  }

  #dusk(presence: number, dt: number, ear: Point) {
    this.#awake -= dt
    if (presence < 0.5 || Math.min(magic.since('howl'), magic.since('howlFar')) < HELD) return
    for (let i = 0; i < NIGHT.length; i++) {
      this.#dark[i] -= dt
      if (this.#dark[i] > 0) continue
      const { name, wait, far, high, volume, ashore, kind } = NIGHT[i]
      if (kind === 'snore' && this.#awake > 0) continue
      this.#dark[i] = pick(wait)
      if (kind ? !this.#beside(ear, kind, far, high) : ashore ? !this.#bank(ear, far, high) : !this.#around(ear, far, high)) continue
      magic.play(name, { position: this.#spot, volume: pick(volume) * presence, rate: 0.94 + Math.random() * 0.12 })
    }
  }

  #around(ear: Point, far: Span, high: Span) {
    const turn = Math.random() * Math.PI * 2
    const away = pick(far)
    this.#spot.x = ear.x + Math.cos(turn) * away
    this.#spot.y = ear.y + pick(high)
    this.#spot.z = ear.z + Math.sin(turn) * away
    return true
  }

  #beside(ear: Point, wanted: string, [near, far]: Span, high: Span) {
    let gap = far
    for (const { at, kind } of this.#places) {
      if (kind !== wanted) continue
      const away = Math.hypot(at[0] - ear.x, at[1] - ear.y, at[2] - ear.z)
      if (away < near || away >= gap) continue
      gap = away
      this.#spot.x = at[0]
      this.#spot.y = at[1] + pick(high)
      this.#spot.z = at[2]
    }
    return gap < far
  }

  #bank(ear: Point, [near, far]: Span, high: Span) {
    if (!this.#mere) return false
    const { shore, level } = this.#mere
    let seen = 0
    for (const [x, z] of shore) {
      const away = Math.hypot(x - ear.x, z - ear.z)
      if (away < near || away > far || Math.random() * ++seen > 1) continue
      this.#spot.x = x
      this.#spot.y = level + pick(high)
      this.#spot.z = z
    }
    return seen > 0
  }
}
