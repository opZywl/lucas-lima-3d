import type { BiomeId, Text } from '../types'
import type { Ledger } from './ledger.ts'

export interface PlaceData {
  id: string
  biome: BiomeId
  x: number
  z: number
  r: number
  seen?: boolean
  name: Text
  line: Text
  hint: Text
}

export interface PlaceState extends PlaceData {
  found: boolean
}

export type Compass = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

const WINDS: Compass[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
const SIGHT = Math.cos(0.34)
const GAZE = 1.1
const STEP = 0.15

export const heading = (dx: number, dz: number): Compass => WINDS[Math.round(((Math.atan2(dx, -dz) / (Math.PI * 2) + 1) % 1) * 8) % 8]

export class PlaceBook {
  onFound: (place: PlaceData, found: number) => void = () => {}
  onArrive: (place: PlaceData) => void = () => {}
  onFollow: (place: PlaceData | null) => void = () => {}
  readonly list: readonly PlaceData[]
  #ledger: Ledger
  #target: PlaceData | null = null
  #clock = 0
  #gaze = 0
  #gazing: PlaceData | null = null

  constructor(list: readonly PlaceData[], ledger: Ledger) {
    this.list = list
    this.#ledger = ledger
  }

  get target() {
    return this.#target
  }

  get found() {
    return this.list.reduce((sum, place) => sum + (this.known(place.id) ? 1 : 0), 0)
  }

  known(id: string) {
    return this.#ledger.has('places', id)
  }

  get(id: string) {
    return this.list.find((place) => place.id === id) ?? null
  }

  of(biome: BiomeId): PlaceState[] {
    return this.list.filter((place) => place.biome === biome).map((place) => ({ ...place, found: this.known(place.id) }))
  }

  count(biome: BiomeId) {
    const own = this.list.filter((place) => place.biome === biome)
    return { found: own.filter((place) => this.known(place.id)).length, total: own.length }
  }

  follow(id: string | null) {
    const place = id ? this.get(id) : null
    if (place === this.#target) return
    this.#target = place
    this.onFollow(place)
  }

  nearest(x: number, z: number, unknown = true) {
    let best: PlaceData | null = null
    let gap = Infinity
    for (const place of this.list) {
      if (unknown && this.known(place.id)) continue
      const distance = Math.hypot(place.x - x, place.z - z)
      if (distance < gap) {
        gap = distance
        best = place
      }
    }
    return best
  }

  mark(place: PlaceData) {
    if (!this.#ledger.mark('places', place.id)) return
    this.#ledger.reach(`places:${place.biome}`, this.count(place.biome).found)
    this.#ledger.reach(`at:${place.id}`, 1)
    this.onFound(place, this.found)
  }

  update(dt: number, x: number, z: number, lookX: number, lookZ: number) {
    this.#clock += dt
    if (this.#clock < STEP) return
    const passed = this.#clock
    this.#clock = 0
    let gazing: PlaceData | null = null
    for (const place of this.list) {
      const dx = place.x - x
      const dz = place.z - z
      const gap = Math.hypot(dx, dz)
      if (gap > place.r) continue
      if (place.seen) {
        if ((dx * lookX + dz * lookZ) / Math.max(gap, 0.01) > SIGHT) gazing = place
        continue
      }
      this.#reach(place)
    }
    this.#gaze = gazing && gazing === this.#gazing ? this.#gaze + passed : 0
    this.#gazing = gazing
    if (gazing && this.#gaze > GAZE) this.#reach(gazing)
  }

  #reach(place: PlaceData) {
    this.mark(place)
    if (place !== this.#target) return
    this.#target = null
    this.onArrive(place)
    this.onFollow(null)
  }
}
