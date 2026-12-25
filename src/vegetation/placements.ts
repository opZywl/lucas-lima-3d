import type { Ctx } from '../core/context'
import { isSpecies, type Species } from './species'

export type Placements = Partial<Record<Species, Float32Array>>

interface Scatter {
  size: number
  species: [string, number][]
}

const RECORD = 8
const FIELDS = 6

export async function loadPlacements(ctx: Ctx, path = 'terrain/plants', keep: (species: Species, x: number, z: number, index: number) => boolean = () => true): Promise<Placements> {
  const [info, buffer] = await Promise.all([ctx.assets.json<Scatter>(`${path}.json`), ctx.assets.binary(`${path}.bin`)])
  const view = new DataView(buffer)
  const out: Placements = {}
  let at = 0
  for (const [name, count] of info.species) {
    if (!isSpecies(name)) {
      at += count * RECORD
      continue
    }
    const rows = new Float32Array(count * FIELDS)
    let kept = 0
    for (let i = 0; i < count; i++, at += RECORD) {
      const x = (view.getUint16(at, true) / 65535 - 0.5) * info.size
      const z = (view.getUint16(at + 2, true) / 65535 - 0.5) * info.size
      if (!keep(name, x, z, i)) continue
      const to = kept++ * FIELDS
      rows[to] = x
      rows[to + 1] = ctx.ground.height(x, z)
      rows[to + 2] = z
      rows[to + 3] = (view.getUint8(at + 4) / 256) * Math.PI * 2
      rows[to + 4] = view.getUint8(at + 5) / 128
      rows[to + 5] = view.getUint8(at + 6) / 128
    }
    if (kept) out[name] = rows.subarray(0, kept * FIELDS)
  }
  return out
}

export function mergePlacements(...sources: Record<string, ArrayLike<number> | number[][]>[]): Placements {
  const rows = new Map<Species, number[]>()
  for (const source of sources) {
    for (const [name, list] of Object.entries(source)) {
      if (!isSpecies(name)) continue
      const target = rows.get(name) ?? []
      rows.set(name, target)
      for (let i = 0; i < list.length; i++) {
        const item = list[i]
        if (typeof item === 'number') target.push(item)
        else for (let k = 0; k < FIELDS; k++) target.push(item[k])
      }
    }
  }
  return Object.fromEntries([...rows].map(([name, list]) => [name, new Float32Array(list)])) as Placements
}
