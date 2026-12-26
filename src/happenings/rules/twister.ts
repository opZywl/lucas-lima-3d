import { clamp, smooth } from '../ease.ts'

export const GRAB = 3.6
export const FAR = 19
const HELD = 1.75
const REST = 3.2

export const pull = (gap: number) => smooth((FAR - gap) / (FAR - 2))
export const sideways = (gap: number) => clamp((9 - gap) / 9) * (Math.PI / 4)
export const girth = (k: number) => 0.7 + 7.2 * clamp(k) ** 1.55
export const bendX = (k: number, time: number) => Math.sin(k * 4.2 - time * 1.5) * k * 3.1
export const bendZ = (k: number, time: number) => Math.cos(k * 3.4 - time * 1.2) * k * 3.1

export type Grip = 'free' | 'held' | 'rest'

export class Twister {
  grip: Grip = 'free'
  age = 0

  step(dt: number, gap: number): 'caught' | 'thrown' | null {
    this.age += dt
    if (this.grip === 'free' && gap < GRAB) {
      this.grip = 'held'
      this.age = 0
      return 'caught'
    }
    if (this.grip === 'held' && this.age >= HELD) {
      this.grip = 'rest'
      this.age = 0
      return 'thrown'
    }
    if (this.grip === 'rest' && this.age >= REST) {
      this.grip = 'free'
      this.age = 0
    }
    return null
  }

  get lift() {
    return this.grip === 'held' ? smooth(this.age / HELD) : 0
  }
}

export class Stroll {
  at: number
  way = 1
  readonly length: number
  #calm = 0

  constructor(length: number, at: number) {
    this.length = length
    this.at = at
  }

  step(dt: number, pace: number, goal: number | null) {
    this.#calm -= dt
    if (goal !== null && Math.abs(goal - this.at) > 10 && this.#calm <= 0) {
      const wanted = goal > this.at ? 1 : -1
      if (wanted !== this.way) {
        this.way = wanted
        this.#calm = 3
      }
    }
    this.at += this.way * pace * dt
    if (this.at > this.length) {
      this.at = this.length
      this.way = -1
      this.#calm = 5
    }
    if (this.at < 0) {
      this.at = 0
      this.way = 1
      this.#calm = 5
    }
    return this.at
  }
}
