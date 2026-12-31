import type { Biome } from '../biomes/biome'
import type { BiomeData, PointData } from '../biomes/data'
import type { Engine } from '../core/engine'
import { rest } from '../core/rest'
import { sidesOf } from '../physics/sides'
import type { StaticSpec } from '../physics/shapes'
import { bodiesOf, loadSolids, type SolidPack } from '../physics/solids'
import type { Physics } from '../physics/world'

export type Guest = (biome: Biome) => void | Promise<void>

const NEAR_ONLY = 520
const AROUND = 70
const BESIDE = 150
const FAR = [Infinity, 0, Infinity]
const WIDE = 500
const ASIDE = 180
const HANDFUL = 8

export class Regions {
  readonly data = new Map<string, BiomeData>()
  readonly #guests: Guest[] = []
  readonly #open: Biome[] = []
  readonly #solid = new Map<string, Promise<number[]>[]>()
  readonly #packs: Record<string, SolidPack>
  readonly ready = new Set<string>()
  arriving: Promise<unknown> | null = null
  #engine: Engine
  #physics: Physics
  #jobs = new Map<string, Promise<Biome | null>>()
  #clock = 0

  static async create(engine: Engine, physics: Physics) {
    const { assets } = engine.ctx
    const ids = await assets.json<string[]>('biomes/index.json').catch(() => [] as string[])
    const [solids, packs] = await Promise.all([loadSolids(), Promise.all(ids.map((id) => assets.json<BiomeData>(`biomes/${id}.json`)))])
    const regions = new Regions(engine, physics, solids)
    for (const data of packs) regions.data.set(data.id, data)
    return regions
  }

  private constructor(engine: Engine, physics: Physics, packs: Record<string, SolidPack>) {
    this.#engine = engine
    this.#physics = physics
    this.#packs = packs
  }

  around(x: number, z: number) {
    return [...this.data.values()].filter(({ center, half }) => Math.max(Math.abs(x - center[0]), Math.abs(z - center[2])) < half + AROUND).map(({ id }) => id)
  }

  beside(x: number, z: number) {
    return this.around(x, z).filter((id) => this.data.get(id)!.colliders.some(({ at = FAR }) => Math.hypot(at[0] - x, at[2] - z) < BESIDE))
  }

  async settle(x: number, z: number) {
    const { focus } = this.#physics
    focus.x = x
    focus.z = z
    this.#physics.attend()
    for (const handles of await Promise.all(this.around(x, z).flatMap((id) => this.#pile(id)))) this.#physics.reveal(handles)
  }

  #pile(id: string) {
    const known = this.#solid.get(id)
    if (known) return known
    const data = this.data.get(id)!
    const piles: Promise<number[]>[] = []
    for (const list of sidesOf(bodiesOf(data, this.#packs), data.near)) piles.push(Promise.resolve(piles.at(-1)).then(() => this.#heap(list)))
    this.#solid.set(id, piles)
    return piles
  }

  async #heap(list: StaticSpec[]) {
    const handles: number[] = []
    for (let i = 0; i < list.length; i += HANDFUL) {
      const some = this.#physics.addStatics(list.slice(i, i + HANDFUL))
      this.#physics.veil(some)
      handles.push(...some)
      const pause = rest()
      if (pause) await pause
    }
    return handles
  }

  points(name?: string): (PointData & { region: string })[] {
    return [...this.data.values()].flatMap((data) => data.points.filter((point) => !name || point.name === name).map((point) => ({ ...point, region: data.id })))
  }

  load(id: string, rank?: number, shown?: (left: number, handles: readonly number[]) => boolean): Promise<Biome | null> {
    if (!this.data.has(id)) return Promise.resolve(null)
    let job = this.#jobs.get(id)
    if (!job) {
      job = this.#enter(id, rank, shown).catch((error) => {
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

  async #enter(id: string, rank?: number, shown = (_left: number, _handles: readonly number[]) => false) {
    const piles = this.#pile(id)
    const solid: Promise<void>[] = []
    const biome = await this.#engine.addBiome(id, rank, (left) => {
      const pile = piles[piles.length - 1 - left]
      solid.push(pile.then((handles) => this.#physics.reveal(handles, !shown(left, handles))))
    })
    await Promise.all(solid)
    this.#open.push(biome)
    for (const guest of [...this.#guests]) await guest(biome)
    this.ready.add(id)
    return biome
  }

  update(dt: number, x: number, z: number, reach = Infinity) {
    this.#clock -= dt
    if (this.arriving || this.#clock > 0) return
    this.#clock = 0.8
    let best: string | null = null
    let gap = Math.min(reach, this.#engine.quality.mobile || this.#engine.quality.tier === 'low' ? NEAR_ONLY : Infinity)
    for (const [id, data] of this.data) {
      if (this.#jobs.has(id)) continue
      const distance = data.half > WIDE ? ASIDE : Math.max(0, Math.max(Math.abs(x - data.center[0]), Math.abs(z - data.center[2])) - data.half)
      if (distance < gap) {
        gap = distance
        best = id
      }
    }
    if (!best) return
    this.arriving = this.load(best).then(() => (this.arriving = null))
  }
}
