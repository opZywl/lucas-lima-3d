export type FallState = 'idle' | 'falling' | 'landed' | 'gone'

export interface Fall {
  state: FallState
  age: number
  wait: number
  stay: number
}

export const blankFall = (): Fall => ({ state: 'idle', age: 0, wait: 1.6, stay: 14 })

export type FallNews = 'landed' | 'faded' | null

export function stepFall(fall: Fall, dt: number): FallNews {
  if (fall.state === 'idle' || fall.state === 'gone') return null
  fall.age += dt
  if (fall.state === 'falling' && fall.age >= fall.wait) {
    fall.state = 'landed'
    fall.age = 0
    return 'landed'
  }
  if (fall.state === 'landed' && fall.age >= fall.stay) {
    fall.state = 'gone'
    return 'faded'
  }
  return null
}

export class Drizzle {
  #left: number
  #age = 0
  readonly from: number
  readonly to: number
  readonly over: number

  constructor(from: number, to: number, over: number, first = 0.3) {
    this.from = from
    this.to = to
    this.over = over
    this.#left = first
  }

  step(dt: number) {
    this.#age += dt
    this.#left -= dt
    if (this.#left > 0) return false
    const k = Math.min(1, this.#age / this.over)
    this.#left += this.from + (this.to - this.from) * k
    if (this.#left < 0) this.#left = 0
    return true
  }
}
