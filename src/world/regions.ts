import type { Biome } from '../biomes/biome'
import type { BiomeData, PointData } from '../biomes/data'
import type { Engine } from '../core/engine'
import { bodiesOf, loadSolids } from '../physics/solids'
import type { Physics } from '../physics/world'

export type Guest = (biome: Biome) => void | Promise<void>

const NEAR_ONLY = 520

export class Regions {
  readonly data = new Map<string, BiomeData>()
  readonly #guests: Guest[] = []
  readonly #open: Biome[] = []
  readonly #solid = new Map<string, number[]>()
  readonly ready = new Set<string>()
  #engine: Engine
  #physics: Physics
  #jobs = new Map<string, Promise<Biome | null>>()
  #busy = false
  #clock = 0

  static async create(engine: Engine, physics: Physics) {
    const regions = new Regions(engine, physics)
    const { assets } = engine.ctx
    const ids = await assets.json<string[]>('biomes/index.json').catch(() => [] as string[])
    const [solids, packs] = await Promise.all([loadSolids(), Promise.all(ids.map((id) => assets.json<BiomeData>(`biomes/${id}.json`)))])
    for (const data of packs) {
      regions.data.set(data.id, data)
      regions.#solid.set(data.id, physics.addStatics(bodiesOf(data, solids)))
    }
    return regions
  }

  private constructor(engine: Engine, physics: Physics) {
    this.#engine = engine
    this.#physics = physics
  }

  veil() {
    for (const [id, handles] of this.#solid) if (!this.#open.some((biome) => biome.id === id)) this.#physics.veil(handles)
  }

  points(name?: string): (PointData & { region: string })[] {
    return [...this.data.values()].flatMap((data) => data.points.filter((point) => !name || point.name === name).map((point) => ({ ...point, region: data.id })))
  }

  load(id: string, rank?: number): Promise<Biome | null> {
    if (!this.data.has(id)) return Promise.resolve(null)
    let job = this.#jobs.get(id)
    if (!job) {
      job = this.#enter(id, rank).catch((error) => {
        console.warn(`region ${id}`, error)
        this.#jobs.delete(id)
        return null
      })
      this.#jobs.set(id, job)
    }
    return job
  }

  async invite(guest: Guest) {
    const open = [...this.#open]
    this.#guests.push(guest)
    for (const biome of open) await guest(biome)
  }

  async #enter(id: string, rank?: number) {
    const biome = await this.#engine.addBiome(id, rank)
    this.#open.push(biome)
    this.#physics.reveal(this.#solid.get(id) ?? [])
    for (const guest of [...this.#guests]) await guest(biome)
    this.ready.add(id)
    return biome
  }

  update(dt: number, x: number, z: number) {
    this.#clock -= dt
    if (this.#busy || this.#clock > 0) return
    this.#clock = 0.8
    let best: string | null = null
    let gap = this.#engine.quality.mobile || this.#engine.quality.tier === 'low' ? NEAR_ONLY : Infinity
    for (const [id, data] of this.data) {
      if (this.#jobs.has(id)) continue
      const distance = Math.max(0, Math.max(Math.abs(x - data.center[0]), Math.abs(z - data.center[2])) - data.half)
      if (distance < gap) {
        gap = distance
        best = id
      }
    }
    if (!best) return
    this.#busy = true
    void this.load(best).then(() => (this.#busy = false))
  }
}
