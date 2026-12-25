const ease = (k: number) => k * k * (3 - 2 * k)

export class Tempo {
  scale = 1
  #depth = 1
  #age = 0
  #enter = 0
  #hold = 0
  #leave = 0

  slow(depth = 0.25, hold = 1.1, enter = 0.12, leave = 0.4) {
    if (this.#hold && this.#age < this.#enter + this.#hold && depth > this.#depth) return
    this.#depth = depth
    this.#hold = hold
    this.#enter = enter
    this.#leave = leave
    this.#age = 0
  }

  clear() {
    this.#hold = 0
    this.scale = 1
  }

  step(dt: number) {
    if (!this.#hold) return dt
    this.#age += dt
    const into = Math.min(1, this.#age / this.#enter)
    const out = Math.min(1, Math.max(0, (this.#age - this.#enter - this.#hold) / this.#leave))
    this.scale = 1 + (this.#depth - 1) * ease(into) * (1 - ease(out))
    if (out >= 1) this.clear()
    return dt * this.scale
  }
}

export const tempo = new Tempo()
