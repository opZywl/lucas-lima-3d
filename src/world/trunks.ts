import type { Physics, StaticSpec } from '../physics/world'
import { SPECIES, type Species } from '../vegetation/species'

const CELL = 24
const REACH = 2
const STRIDE = 6
const TALL = 3.2

export class Trunks {
  #physics: Physics
  #cells = new Map<number, StaticSpec[]>()
  #solid = new Map<number, number[]>()
  #at = NaN

  constructor(physics: Physics, plants: Partial<Record<Species, Float32Array>>) {
    this.#physics = physics
    for (const [name, rows] of Object.entries(plants) as [Species, Float32Array][]) {
      const { trunkRadius, kind } = SPECIES[name]
      if (kind !== 'tree' || !trunkRadius) continue
      for (let i = 0; i < rows.length; i += STRIDE) {
        const scale = rows[i + 4]
        const key = this.#key(rows[i], rows[i + 2])
        const list = this.#cells.get(key) ?? []
        this.#cells.set(key, list)
        list.push({ shape: 'cylinder', at: [rows[i], rows[i + 1] + TALL / 2 - 0.4, rows[i + 2]], radius: Math.max(0.09, trunkRadius * scale * 0.92), height: TALL, surface: 'wood', slender: true })
      }
    }
  }

  #key(x: number, z: number) {
    return (Math.floor(x / CELL) + 128) * 256 + Math.floor(z / CELL) + 128
  }

  update(x: number, z: number) {
    const at = this.#key(x, z)
    if (at === this.#at) return
    this.#at = at
    const wanted = new Set<number>()
    for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) wanted.add(at + i * 256 + j)
    for (const [key, handles] of this.#solid) {
      if (wanted.has(key)) continue
      this.#physics.removeStatics(handles)
      this.#solid.delete(key)
    }
    for (const key of wanted) {
      const list = this.#cells.get(key)
      if (list && !this.#solid.has(key)) this.#solid.set(key, this.#physics.addStatics(list))
    }
  }
}
