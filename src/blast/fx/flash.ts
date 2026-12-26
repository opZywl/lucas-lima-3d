import type { Vector3 } from 'three/webgpu'
import type { WorldMaps } from '../../terrain/maps'

const LASTS = 0.55
const REACH = 26
const GAIN = 150

export class Flash {
  #light: WorldMaps['flash']
  #age = LASTS
  #power = 0

  constructor(maps: WorldMaps) {
    this.#light = maps.flash
  }

  fire(at: Vector3, power = 1) {
    const left = this.#power * (1 - this.#age / LASTS) ** 2
    if (this.#age < LASTS && left > power) return
    this.#light.place.value.set(at.x, at.y + 1.4, at.z, REACH)
    this.#age = 0
    this.#power = power
  }

  update(dt: number) {
    if (this.#age >= LASTS) return
    this.#age += dt
    const k = Math.max(0, 1 - this.#age / LASTS)
    const gain = GAIN * this.#power * k * k
    const cool = 1 - k
    this.#light.color.value.setRGB(gain, gain * (0.72 - cool * 0.34), gain * (0.34 - cool * 0.26))
  }
}
