import { clamp } from '../ease.ts'
import type { Text } from '../../types.ts'

export const SHOW = 11
const RANGE = 58

export const heat = (gap: number) => clamp(1 - (gap - 4) / RANGE)
export const interval = (warmth: number) => 1.25 - 1.12 * warmth ** 1.35
export const pitch = (warmth: number) => 0.8 + warmth * 0.95

const WORDS: readonly (readonly [number, Text])[] = [
  [0.88, { en: 'HERE', pt: 'AQUI' }],
  [0.68, { en: 'HOT', pt: 'QUENTE' }],
  [0.42, { en: 'WARM', pt: 'MORNO' }],
  [0, { en: 'COLD', pt: 'FRIO' }]
]

export const word = (warmth: number) => WORDS.find(([from]) => warmth >= from)![1]

export class Sonar {
  #left = 0

  step(dt: number, warmth: number) {
    this.#left -= dt
    const wait = interval(warmth)
    if (this.#left > wait) this.#left = wait
    if (this.#left > 0) return false
    this.#left = wait
    return true
  }
}
