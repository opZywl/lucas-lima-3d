import type { BiomeId } from '../types.ts'
import type { ClipName } from './shelf.ts'
import type { PlayOptions, Point } from './voices.ts'

interface Habit {
  clip: ClipName
  biome: BiomeId | null
  wait: [number, number]
  far: [number, number]
  high: [number, number]
  volume: [number, number]
  spread: number
}

const HABITS: Habit[] = [
  { clip: 'gull', biome: 'praia', wait: [7, 19], far: [18, 60], high: [8, 20], volume: [0.35, 0.8], spread: 0.16 },
  { clip: 'bird', biome: 'serra', wait: [3.5, 10], far: [10, 40], high: [3, 12], volume: [0.3, 0.75], spread: 0.14 },
  { clip: 'ember', biome: 'natal', wait: [2.5, 9], far: [6, 18], high: [0, 1], volume: [0.12, 0.35], spread: 0.3 },
  { clip: 'drip', biome: null, wait: [1.4, 4.5], far: [3, 14], high: [0, 2], volume: [0.25, 0.7], spread: 0.3 }
]

const pick = ([low, high]: [number, number]) => low + (high - low) * Math.random()

export class Life {
  #left = HABITS.map(({ wait }) => pick(wait))
  #spot: Point = { x: 0, y: 0, z: 0 }

  update(weights: Record<BiomeId, number>, tunnel: number, ear: Point, dt: number, play: (name: ClipName, options: PlayOptions) => unknown) {
    for (let i = 0; i < HABITS.length; i++) {
      const habit = HABITS[i]
      const presence = habit.biome ? weights[habit.biome] * (1 - tunnel) : tunnel
      if (presence < 0.3) continue
      this.#left[i] -= dt
      if (this.#left[i] > 0) continue
      this.#left[i] = pick(habit.wait)
      const turn = Math.random() * Math.PI * 2
      const far = pick(habit.far)
      this.#spot.x = ear.x + Math.cos(turn) * far
      this.#spot.y = ear.y + pick(habit.high)
      this.#spot.z = ear.z + Math.sin(turn) * far
      play(habit.clip, { position: this.#spot, volume: pick(habit.volume) * presence, rate: 1 + (Math.random() - 0.5) * habit.spread, near: 14 })
    }
  }
}
