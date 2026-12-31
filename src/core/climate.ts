import { MathUtils, Vector3 } from 'three/webgpu'
import type { BiomeId, Climate as ClimateState, Frame } from '../types'
import { BIOMES } from '../types'
import type { Events } from './events'
import { readPixels, sampleChannel, type Pixels } from './pixels'
import { uNight, uWeights, uWet, uWind } from './uniforms'

const MOOD: Record<BiomeId, { night: number; wind: number; wet: number }> = {
  lucas: { night: 1, wind: 0.6, wet: 0 },
  natal: { night: 0.85, wind: 0.8, wet: 0 },
  praia: { night: 0, wind: 1.5, wet: 0 },
  serra: { night: 0.08, wind: 0.8, wet: 0 },
  mistico: { night: 0.92, wind: 0.6, wet: 0 }
}

const hub = (lucas: number): Record<BiomeId, number> => ({ lucas, natal: 0, praia: 0, serra: 0, mistico: 0 })

export function strongestTwo(weights: Record<BiomeId, number>) {
  let first = 0
  let second = 0
  let third = 0
  for (const id of BIOMES) {
    const value = weights[id]
    if (value > first) [first, second, third] = [value, first, second]
    else if (value > second) [second, third] = [value, second]
    else if (value > third) third = value
  }
  const cut = Math.min(third, second * 0.999)
  let total = 0
  for (const id of BIOMES) {
    weights[id] = Math.max(0, weights[id] - cut)
    total += weights[id]
  }
  for (const id of BIOMES) weights[id] /= total || 1
  return weights
}

export class Climate implements ClimateState {
  weights = hub(1)
  biome: BiomeId = 'lucas'
  night = 1
  wet = 0
  wind = new Vector3(0.8, 0, 0.35)
  squall = 0
  #target = hub(1)
  #raw = hub(1)
  #map: Pixels
  #size: number
  #events: Events

  static async create(size: number, events: Events) {
    return new Climate(await readPixels('terrain/climate.webp'), size, events)
  }

  constructor(map: Pixels, size: number, events: Events) {
    this.#map = map
    this.#size = size
    this.#events = events
  }

  sample(x: number, z: number, out: Record<BiomeId, number>) {
    const u = x / this.#size + 0.5
    const v = z / this.#size + 0.5
    out.natal = sampleChannel(this.#map, u, v, 0)
    out.praia = sampleChannel(this.#map, u, v, 1)
    out.serra = sampleChannel(this.#map, u, v, 2)
    out.mistico = 1 - sampleChannel(this.#map, u, v, 3)
    out.lucas = Math.max(0, 1 - out.natal - out.praia - out.serra - out.mistico)
    return strongestTwo(out)
  }

  lean(x: number, z: number, dice: number): BiomeId {
    const shares = this.sample(x, z, hub(0))
    let left = dice
    for (const id of BIOMES) if ((left -= shares[id]) <= 0) return id
    return this.biome
  }

  settle(x: number, z: number) {
    this.sample(x, z, this.#target)
    Object.assign(this.#raw, this.#target)
    this.#publish(0)
    this.#announce(true)
  }

  update(frame: Frame, x: number, z: number) {
    this.sample(x, z, this.#target)
    const pull = 1 - Math.exp(-frame.dt * 1.7)
    for (const id of BIOMES) this.#raw[id] = MathUtils.lerp(this.#raw[id], this.#target[id], pull)
    this.#publish(frame.time)
    this.#announce(false)
  }

  #publish(time: number) {
    Object.assign(this.weights, this.#raw)
    strongestTwo(this.weights)
    let night = 0
    let wind = 0
    let wet = 0
    for (const id of BIOMES) {
      night += MOOD[id].night * this.weights[id]
      wind += MOOD[id].wind * this.weights[id]
      wet += MOOD[id].wet * this.weights[id]
    }
    this.night = night
    this.wet = wet
    const gust = (1 + Math.sin(time * 0.43) * 0.22 + Math.sin(time * 1.31 + 2) * 0.12) * (1 + this.squall)
    const turn = 0.42 + Math.sin(time * 0.07) * 0.25
    this.wind.set(Math.cos(turn) * wind * gust, 0, Math.sin(turn) * wind * gust)
    uNight.value = night
    uWet.value = wet
    uWind.value.copy(this.wind)
    uWeights.value.set(this.weights.lucas, this.weights.natal, this.weights.praia, this.weights.serra)
  }

  #announce(force: boolean) {
    let next = this.biome
    for (const id of BIOMES) if (this.weights[id] > this.weights[next] + 0.12) next = id
    if (next !== this.biome || force) {
      this.biome = next
      this.#events.emit('biome', { id: next })
    }
  }
}
