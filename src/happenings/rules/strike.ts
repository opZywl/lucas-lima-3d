import type { Spot3 } from '../reach.ts'

export type StrikeNews = 'hit' | 'over' | null

export class Strike {
  live = false
  age = 0
  wait = 2.6
  #struck = false
  readonly at: Spot3 = { x: 0, y: 0, z: 0 }

  start(x: number, y: number, z: number, wait: number) {
    this.at.x = x
    this.at.y = y
    this.at.z = z
    this.wait = wait
    this.age = 0
    this.live = true
    this.#struck = false
  }

  get fill() {
    return Math.min(1, this.age / this.wait)
  }

  get since() {
    return this.age - this.wait
  }

  step(dt: number): StrikeNews {
    if (!this.live) return null
    this.age += dt
    if (!this.#struck && this.age >= this.wait) {
      this.#struck = true
      return 'hit'
    }
    if (this.#struck && this.since > 0.5) {
      this.live = false
      return 'over'
    }
    return null
  }

  stop() {
    this.live = false
  }
}

export function zigzag(count: number, spread: number, random: () => number): [number, number, number][] {
  const points: [number, number, number][] = []
  let side = random() < 0.5 ? -1 : 1
  for (let i = 0; i <= count; i++) {
    const k = i / count
    const free = Math.sin(k * Math.PI) ** 0.6
    const wide = i === 0 || i === count ? 0 : (0.55 + random() * 0.45) * spread * free * side
    points.push([wide, k, i === 0 || i === count ? 0 : (random() - 0.5) * spread * free])
    side = -side
  }
  return points
}
