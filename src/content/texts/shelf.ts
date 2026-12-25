export class Shelf {
  readonly width: number
  readonly height: number
  #x = 0
  #y = 0
  #row = 0

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
  }

  get used() {
    return this.#y + this.#row
  }

  take(width: number, height: number): [number, number] | null {
    if (width > this.width) return null
    if (this.#x + width > this.width) {
      this.#x = 0
      this.#y += this.#row
      this.#row = 0
    }
    if (this.#y + height > this.height) return null
    const spot: [number, number] = [this.#x, this.#y]
    this.#x += width
    this.#row = Math.max(this.#row, height)
    return spot
  }
}
