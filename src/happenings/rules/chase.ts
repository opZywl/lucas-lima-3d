import { clamp, damp } from '../ease.ts'

const LOW = 5.2
const HIGH = 14.5
const TOUCH = 3.4

export class Chase {
  at: number
  speed = 0
  turned = 0
  readonly goal: number
  #age = 0

  constructor(at: number, goal: number) {
    this.at = at
    this.goal = goal
  }

  gap(car: number) {
    return car - this.at
  }

  step(dt: number, car: number, off: number): 'caught' | 'safe' | null {
    this.#age += dt
    const gap = this.gap(car)
    const eager = clamp(this.#age / 24)
    const wanted = gap > 0 ? clamp(LOW + eager * 1.6 + (gap - 9) * 0.34, LOW, HIGH) : 9
    this.speed = damp(this.speed, wanted, 1.5, dt)
    const run = this.speed * dt
    this.at += run
    this.turned += run
    if (car >= this.goal) return 'safe'
    if (Math.abs(this.gap(car)) < TOUCH && Math.abs(off) < TOUCH) return 'caught'
    return null
  }

  get share() {
    return clamp(this.at / this.goal)
  }
}
