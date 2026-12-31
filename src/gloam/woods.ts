import { rest } from '../core/rest.ts'
import { bodiesOf, loadSolids } from '../physics/solids.ts'
import { SPECIES } from '../vegetation/species.ts'
import type { World } from '../world/world.ts'
import type { Pack } from './den.ts'
import { BOX, forest, type Post } from './forest.ts'
import type { Ground } from './shove.ts'
import type { Block } from './wild.ts'

const STRIDE = 8

export async function woodsOf({ engine, plants, regions }: World, ground: Ground) {
  const [x0, z0, x1, z1] = BOX
  const posts: Post[] = []
  const { names = [], data = [] } = plants?.planted ?? {}
  for (let k = 0; k < names.length; k++) {
    const { kind, trunkRadius } = SPECIES[names[k]]
    if (kind !== 'tree' || !trunkRadius) continue
    const rows = data[k]
    for (let i = 0; i < rows.length; i += STRIDE) {
      const x = rows[i]
      const z = rows[i + 2]
      if (x > x0 && x < x1 && z > z0 && z < z1) posts.push([x, z, Math.max(0.12, trunkRadius * rows[i + 3])])
    }
    await rest()
  }
  const solids = await loadSolids()
  const blocks: Block[] = []
  for (const pack of regions.data.values()) {
    const { center, half } = pack
    if (Math.abs(center[0] - (x0 + x1) / 2) > half + (x1 - x0) / 2 || Math.abs(center[2] - (z0 + z1) / 2) > half + (z1 - z0) / 2) continue
    blocks.push(...(bodiesOf(pack, solids) as unknown as Block[]))
    await rest()
  }
  return forest(engine.layout as never, ground, regions.data.get('arcano') as unknown as Pack | undefined, blocks, posts)
}
