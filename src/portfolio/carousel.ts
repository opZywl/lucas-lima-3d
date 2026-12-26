const STAY = 14

export class Carousel {
  slots = 0
  total = 0
  held = false
  #clock = 0
  #turn = 0

  at(slot: number) {
    if (slot >= this.slots || this.total <= this.slots) return slot
    const index = slot + (this.#turn % Math.ceil(this.total / this.slots)) * this.slots
    return index < this.total ? index : slot
  }

  step(dt: number) {
    if (!this.slots || this.total <= this.slots || this.held) return false
    this.#clock += dt
    if (this.#clock < STAY) return false
    this.#clock = 0
    this.#turn++
    return true
  }
}

export const carousel = new Carousel()
