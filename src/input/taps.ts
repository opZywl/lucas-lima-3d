export interface Press<T> {
  node: T
  x: number
  y: number
  at: number
}

const SLIP = 12
const BRIEF = 700

export class Taps<T> {
  #down = new Map<number, Press<T>>()
  #steers: (x: number, y: number) => boolean

  constructor(steers: (x: number, y: number) => boolean) {
    this.#steers = steers
  }

  press(finger: number, node: T, x: number, y: number, at: number) {
    this.#down.set(finger, { node, x, y, at })
  }

  slide(finger: number, x: number, y: number): Press<T> | null {
    const press = this.#down.get(finger)
    if (!press || Math.hypot(x - press.x, y - press.y) <= SLIP) return null
    this.#down.delete(finger)
    return this.#steers(press.x, press.y) ? press : null
  }

  lift(finger: number, at: number): T | null {
    const press = this.#down.get(finger)
    this.#down.delete(finger)
    return press && (at - press.at < BRIEF || !this.#steers(press.x, press.y)) ? press.node : null
  }

  drop(finger: number) {
    this.#down.delete(finger)
  }
}
