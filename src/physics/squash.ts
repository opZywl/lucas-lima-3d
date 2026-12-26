import { clamp, vec } from './math.ts'

const PULL = 420
const DRAG = 11
const MOST = 0.24

class Jelly {
  value = 0
  speed = 0

  step(dt: number) {
    const parts = Math.max(1, Math.ceil(dt / 0.008))
    const h = dt / parts
    for (let i = 0; i < parts; i++) {
      this.speed -= (this.value * PULL + this.speed * DRAG) * h
      this.value += this.speed * h
    }
    this.value = clamp(this.value, -MOST, MOST)
  }

  reset() {
    this.value = this.speed = 0
  }
}

export class Squash {
  readonly shape = vec(1, 1, 1)
  #down = new Jelly()
  #along = new Jelly()
  #across = new Jelly()

  press(down: number, along = 0, across = 0) {
    this.#down.speed += down
    this.#along.speed += along
    this.#across.speed += across
  }

  step(dt: number) {
    const { shape } = this
    this.#down.step(dt)
    this.#along.step(dt)
    this.#across.step(dt)
    const down = this.#down.value
    const along = this.#along.value
    const across = this.#across.value
    shape.x = 1 + (down + along) * 0.5 - across
    shape.y = 1 - down + (along + across) * 0.5
    shape.z = 1 + (down + across) * 0.5 - along
  }

  reset() {
    this.#down.reset()
    this.#along.reset()
    this.#across.reset()
    this.shape.x = this.shape.y = this.shape.z = 1
  }
}
