export class Lids {
  #shut = 0
  #wait = 1
  #gap: number
  #random: () => number

  constructor(random: () => number, gap = 4.5) {
    this.#random = random
    this.#gap = gap
  }

  tick(dt: number, pace = 5) {
    this.#shut = Math.max(0, this.#shut - dt * pace)
    this.#wait -= dt
    if (this.#wait < 0) {
      this.#wait = 1.2 + this.#random() * this.#gap
      this.#shut = 1
    }
    return this.#shut > 0 ? Math.sin(this.#shut * Math.PI) ** 0.7 : 0
  }
}
