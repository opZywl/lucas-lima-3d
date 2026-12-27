import * as THREE from 'three/webgpu'
import type { Materials } from '../core/materials'
import { Batch, type Seat } from './batch'
import type { Rest } from '../core/rest'
import { fuse, type Chunk } from './fuse'

export interface Slab {
  geometry: THREE.BufferGeometry
  name: string
  matrix?: THREE.Matrix4 | null
  baked?: boolean
  wide?: boolean
}

interface Coat {
  molds: Chunk[][]
  seats: Seat[]
  keys: Map<string, number>
}

export class Corral {
  readonly #materials: Materials
  readonly #place: string
  readonly #coats = new Map<string, Coat>()
  readonly #bound: { coat: string; first: number; done: (batch: Batch, first: number) => void }[] = []

  constructor(materials: Materials, place = '') {
    this.#materials = materials
    this.#place = place
  }

  cast(key: string, slabs: Slab[]): string[] {
    const materials = this.#materials
    const met = new Set<string>()
    const fresh = new Map<string, Chunk[]>()
    for (const { geometry, name, matrix = null, baked = false, wide = false } of slabs) {
      const coat = materials.special(name) ? name : ''
      met.add(coat)
      const { keys } = this.#open(coat)
      if (keys.has(key)) continue
      const mold = fresh.get(coat) ?? []
      mold.push({ geometry, matrix, row: materials.row(name, this.#place), span: materials.span(name), baked, wide, crisp: !!coat })
      fresh.set(coat, mold)
    }
    for (const [coat, mold] of fresh) {
      const { molds, keys } = this.#open(coat)
      keys.set(key, molds.push(mold) - 1)
    }
    return [...met]
  }

  seat(key: string, coats: string[], seats: Omit<Seat, 'shape'>[], done?: (batch: Batch, first: number) => void) {
    for (const coat of coats) {
      const { keys, seats: list } = this.#open(coat)
      const shape = keys.get(key)!
      if (done) this.#bound.push({ coat, first: list.length, done })
      for (const seat of seats) list.push({ ...seat, shape })
    }
  }

  #open(name: string) {
    let coat = this.#coats.get(name)
    if (!coat) this.#coats.set(name, (coat = { molds: [], seats: [], keys: new Map() }))
    return coat
  }

  async close(name: string, { fine, snowy = false, rest }: { fine: boolean; snowy?: boolean; rest?: Rest }): Promise<Batch[]> {
    const batches: Batch[] = []
    for (const [coat, { molds, seats }] of this.#coats) {
      if (!seats.length) continue
      const material = coat ? this.#materials.get(coat) : this.#materials.matter.material(snowy)
      const { spans, ...fused } = await fuse(molds, fine, rest)
      const firsts: number[] = []
      const whole: Seat[] = []
      for (const seat of seats) {
        firsts.push(whole.length)
        for (let shape = spans[seat.shape]; shape < spans[seat.shape + 1]; shape++) whole.push({ ...seat, shape })
      }
      const batch = new Batch(`${name} ${coat || 'matter'}`, fused, whole, material)
      if (material.transparent) batch.castShadow = false
      batches.push(batch)
      for (const { coat: own, first, done } of this.#bound) if (own === coat) done(batch, firsts[first])
    }
    this.#coats.clear()
    this.#bound.length = 0
    return batches
  }
}
