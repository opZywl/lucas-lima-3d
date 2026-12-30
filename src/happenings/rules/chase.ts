import { clamp, damp, smooth } from '../ease.ts'

const LOW = 5.2
const HIGH = 14.5
const TOUCH = 3.4
const REST = 0.8
const RISE = 7

export class Chase {
  at: number
  speed = 0
  turned = 0
  readonly goal: number
  #age = 0

  constructor(at: number, goal: number, hold = 0) {
    this.at = at
    this.goal = goal
    this.#age = -hold
  }

  gap(car: number) {
    return car - this.at
  }

  get awake() {
    return clamp((this.#age - REST) / 0.4)
  }

  get sway() {
    return (1 - this.awake) * Math.sin(this.#age * 11) * 0.34
  }

  step(dt: number, car: number, off: number): 'caught' | 'safe' | null {
    this.#age += dt
    const gap = this.gap(car)
    const eager = clamp(this.#age / 24)
    const wanted = gap > 0 ? clamp(LOW + eager * 1.6 + (gap - 9) * 0.34, LOW, HIGH) : 9
    const gather = this.awake * (0.42 + 0.58 * smooth((this.#age - REST) / RISE))
    this.speed = damp(this.speed, wanted * gather, 1.5, dt)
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
