export class Pile {
  read = 0
  #count = 0
  #left: number[] = []
  #last = -1
  #dice: () => number

  constructor(dice = Math.random) {
    this.#dice = dice
  }

  take(count: number) {
    if (count < 1) return -1
    if (count !== this.#count || !this.#left.length) this.#shuffle(count)
    const index = this.#left.pop()!
    this.#last = index
    this.read++
    return index
  }

  #shuffle(count: number) {
    this.#count = count
    const all = Array.from({ length: count }, (_, i) => i)
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(this.#dice() * (i + 1))
      ;[all[i], all[j]] = [all[j], all[i]]
    }
    if (count > 1 && all[count - 1] === this.#last) [all[0], all[count - 1]] = [all[count - 1], all[0]]
    this.#left = all
  }
}
