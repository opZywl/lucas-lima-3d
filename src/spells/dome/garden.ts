import { clamp, elastic, smooth } from '../../happenings/ease.ts'
import type { Spot3 } from '../../happenings/reach.ts'

const GOLDEN = 2.39996
const PATCH = 0.62
const STANDS = [15, 7] as const
const GROWN = 0.95
const WILT = 0.6
const LIVES = [2.6, 3.4] as const
const BURST = 0.18
const RISE = 0.95
const DRAG = 1.7

export type Floor = (x: number, z: number) => number | null

export class Flower {
  readonly at: Spot3 = { x: 0, y: -900, z: 0 }
  yaw = 0
  size = 1
  kind = 0
  dye = 0
  wait = 0
  age = 0
  span = 0

  get live() {
    return this.age < this.span
  }

  get grown() {
    const { age, wait, span } = this
    if (!this.live || age < wait) return 0
    return this.size * elastic((age - wait) / GROWN) * smooth((span - age) / WILT)
  }
}

export class Bubble {
  readonly at: Spot3 = { x: 0, y: -900, z: 0 }
  readonly go: Spot3 = { x: 0, y: 0, z: 0 }
  size = 0
  phase = 0
  wait = 0
  age = 0
  span = 0

  get live() {
    return this.age < this.span + BURST
  }

  get burst() {
    return clamp((this.age - this.span) / BURST)
  }

  pop() {
    this.span = Math.min(this.span, this.age)
  }
}

export class Garden {
  readonly flowers: Flower[]
  readonly bubbles: Bubble[]
  busy = false
  #flower = 0
  #bubble = 0
  readonly #random: () => number

  constructor(flowers: number, bubbles: number, random: () => number = Math.random) {
    this.flowers = Array.from({ length: flowers }, () => new Flower())
    this.bubbles = Array.from({ length: bubbles }, () => new Bubble())
    this.#random = random
  }

  plant({ x, z }: Spot3, count: number, floor: Floor, eye: Spot3) {
    const random = this.#random
    const first = random() * Math.PI * 2
    for (let n = 0; n < count; n++) {
      const far = PATCH * Math.sqrt(n * 1.6 + 0.6)
      const px = x + Math.sin(first + n * GOLDEN) * far
      const pz = z + Math.cos(first + n * GOLDEN) * far
      const y = floor(px, pz)
      if (y === null) continue
      const flower = this.flowers[this.#flower++ % this.flowers.length]
      Object.assign(flower.at, { x: px, y, z: pz })
      flower.yaw = Math.atan2(eye.x - px, eye.z - pz) + (random() - 0.5) * 1.3
      flower.size = 1.15 - (n / count) * 0.4 + random() * 0.2
      flower.kind = random() < 0.5 ? 0 : 1
      flower.dye = Math.floor(random() * 5)
      flower.wait = 0.06 + n * 0.035
      flower.age = 0
      flower.span = STANDS[0] + random() * STANDS[1]
      this.busy = true
    }
  }

  blow({ x, y, z }: Spot3, count: number, push: number) {
    const random = this.#random
    for (let n = 0; n < count; n++) {
      const bubble = this.bubbles[this.#bubble++ % this.bubbles.length]
      const turn = n * GOLDEN + random()
      const out = push * (0.35 + random() * 0.65)
      Object.assign(bubble.at, { x, y, z })
      bubble.go.x = Math.sin(turn) * out
      bubble.go.y = push * (0.3 + random() * 0.6)
      bubble.go.z = Math.cos(turn) * out
      bubble.size = 0.16 + random() ** 2 * 0.42
      bubble.phase = random()
      bubble.wait = n * 0.012
      bubble.age = 0
      bubble.span = LIVES[0] + random() * LIVES[1]
      this.busy = true
    }
  }

  step(dt: number, gone: (bubble: Bubble) => boolean) {
    if (!this.busy) return
    let any = false
    for (const flower of this.flowers) {
      if (!flower.live) continue
      flower.age += dt
      any = true
    }
    const calm = Math.exp(-DRAG * dt)
    for (const bubble of this.bubbles) {
      if (!bubble.live) continue
      any = true
      bubble.age += dt
      if (bubble.age < bubble.wait) continue
      const { at, go, phase, age } = bubble
      go.x *= calm
      go.z *= calm
      go.y = RISE + (go.y - RISE) * calm
      at.x += (go.x + Math.sin(age * 1.9 + phase * 9) * 0.35) * dt
      at.y += go.y * dt
      at.z += (go.z + Math.cos(age * 1.6 + phase * 7) * 0.35) * dt
      if (age < bubble.span && gone(bubble)) bubble.pop()
    }
    this.busy = any
  }
}
