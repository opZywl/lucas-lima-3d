import type { Ground } from '../types.ts'
import type { BodyState } from './body.ts'
import { clamp, vec } from './math.ts'
import { PACE } from './pace.ts'

export type Waves = (x: number, z: number, time: number) => number
export type Flow = (x: number, z: number, out: { x: number; z: number }) => void

const DENSITY = 1000
const GRAVITY = 9.81

export const gentleWaves: Waves = (x, z, time) =>
  Math.sin(x * 0.42 + z * 0.13 + time * 1.15) * 0.05 + Math.sin(z * 0.61 - x * 0.21 + time * 1.5) * 0.035 + Math.sin((x - z) * 1.05 + time * 2.1) * 0.015

export interface Hull {
  points: Float32Array
  reach: number
  volume: number
  mass: number
  drag: number
}

export class Water {
  waves: Waves = gentleWaves
  flow: Flow | null = null
  time = 0
  #ground: Ground
  #point = vec()
  #velocity = vec()
  #stream = { x: 0, z: 0 }

  constructor(ground: Ground) {
    this.#ground = ground
  }

  still(x: number, z: number) {
    return this.#ground.water(x, z)
  }

  height(x: number, z: number) {
    const level = this.#ground.water(x, z)
    return level > -1e6 ? level + this.waves(x, z, this.time) : -Infinity
  }

  float(state: BodyState, hull: Hull) {
    const { points, reach, volume, mass, drag } = hull
    const count = points.length / 3
    const lift = (DENSITY * GRAVITY * volume) / count
    const share = mass / count
    const point = this.#point
    const velocity = this.#velocity
    let wet = 0
    for (let i = 0; i < count; i++) {
      state.toWorld(points[i * 3], points[i * 3 + 1], points[i * 3 + 2], point)
      const level = this.height(point.x, point.z)
      const depth = clamp((level - point.y + reach) / (2 * reach), 0, 1)
      if (depth <= 0) continue
      wet += depth
      state.velocityAt(point, velocity)
      if (this.flow) {
        this.#stream.x = this.#stream.z = 0
        this.flow(point.x, point.z, this.#stream)
        velocity.x -= this.#stream.x / PACE
        velocity.z -= this.#stream.z / PACE
      }
      const pace = Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y + velocity.z * velocity.z)
      const damp = Math.min(share * depth * drag * (0.7 + pace * 0.55), share * 40)
      state.pushAt(-velocity.x * damp, lift * depth - velocity.y * damp * 1.6, -velocity.z * damp, point)
    }
    return wet / count
  }
}
