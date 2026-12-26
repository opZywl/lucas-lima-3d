import type { BiomeData } from '../biomes/data.ts'
import type { Ground } from '../types.ts'
import { Solids } from './mind/solids.ts'

type Rest = () => Promise<void> | null
type Place = [number, number, number]

const BATCH = 24

export interface Surroundings {
  solids: Solids
  fires: Place[]
}

export async function survey(ground: Ground, packs: readonly BiomeData[], girth: (species: string) => number, rest: Rest = () => null): Promise<Surroundings> {
  const solids = new Solids(ground)
  const fires: Place[] = []
  for (const { colliders, points, plants } of packs) {
    for (let i = 0; i < colliders.length; i += BATCH) {
      solids.add(colliders.slice(i, i + BATCH))
      await rest()
    }
    for (const point of points) if (point.name === 'fire') fires.push(point.at as Place)
    for (const [species, rows] of Object.entries(plants)) {
      const radius = girth(species)
      if (radius) for (const [x, y, z, , scale] of rows) solids.trunk(x, y, z, Math.max(0.12, radius * scale))
      await rest()
    }
  }
  return { solids, fires }
}
