import type { Vector3, Vector4 } from 'three/webgpu'
import type { Pool } from '../../weather/pool'

const LASTS = 0.55
const REACH = 26
const GAIN = 190

export class Flash {
  #places: Vector4[] | null
  #shades: Vector4[] | null
  #age = LASTS
  #power = 0
  #slot = -1
  #x = 0
  #y = 0
  #z = 0

  constructor(pool: Pool) {
    this.#places = pool.count ? (pool.places.array ?? null) : null
    this.#shades = pool.count ? (pool.shades.array ?? null) : null
  }

  fire(at: Vector3, power = 1) {
    if (!this.#places || !this.#shades) return
    const left = this.#power * (1 - this.#age / LASTS) ** 2
    if (this.#age < LASTS && left > power) return
    this.#x = at.x
    this.#y = at.y + 1.4
    this.#z = at.z
    if (this.#age >= LASTS) this.#slot = this.#weakest()
    this.#age = 0
    this.#power = power
  }

  #weakest() {
    let slot = 0
    let least = Infinity
    for (let i = 0; i < this.#places!.length; i++) {
      const place = this.#places![i]
      const shade = this.#shades![i]
      const gap = (place.x - this.#x) ** 2 + (place.y - this.#y) ** 2 + (place.z - this.#z) ** 2
      const worth = (shade.x + shade.y + shade.z) / (gap + 20)
      if (worth >= least) continue
      least = worth
      slot = i
    }
    return slot
  }

  update(dt: number) {
    if (this.#age >= LASTS || !this.#places || !this.#shades) return
    this.#age += dt
    const k = Math.max(0, 1 - this.#age / LASTS)
    const gain = GAIN * this.#power * k * k
    const cool = 1 - k
    this.#places[this.#slot].set(this.#x, this.#y, this.#z, REACH)
    this.#shades[this.#slot].set(gain, gain * (0.72 - cool * 0.34), gain * (0.34 - cool * 0.26), 1)
  }
}
