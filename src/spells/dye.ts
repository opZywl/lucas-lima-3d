import { Color } from 'three/webgpu'

export interface Brush {
  paint(main?: string, trim?: string, pattern?: string): void
}

export interface Coat {
  colors?: readonly string[]
  pattern?: string
}

const STEPS = 40
const RATE = 9
const TURN = 3.1

const step = new Color()
const WHEEL = Array.from({ length: STEPS }, (_, i) => `#${step.setHSL(i / STEPS, 0.95, 0.6).getHexString()}`)

export class Dye {
  live = false
  turn = 0
  #brush: Brush
  #worn: () => Coat | null
  #last = -1
  #next = 0

  constructor(brush: Brush, worn: () => Coat | null) {
    this.#brush = brush
    this.#worn = worn
  }

  open() {
    this.live = true
    this.#last = -1
    this.#next = 0
  }

  step(dt: number) {
    if (!this.live) return
    this.turn = (this.turn + dt / TURN) % 1
    this.#next -= dt
    if (this.#next > 0) return
    this.#next = 1 / RATE
    const at = Math.floor(this.turn * STEPS) % STEPS
    if (at === this.#last) return
    this.#last = at
    this.#brush.paint(WHEEL[at], WHEEL[(at + STEPS / 2) % STEPS], this.#worn()?.pattern)
  }

  close() {
    if (!this.live) return
    this.live = false
    const coat = this.#worn()
    this.#brush.paint(coat?.colors?.[0], coat?.colors?.[1], coat?.pattern)
  }
}
