import type { BiomeData, BodyData, ColliderData, LooseData } from '../biomes/data.ts'
import { FLOOR, seatsOf } from '../blast/name.ts'
import type { Ground } from '../types.ts'
import { Solids, type Slab } from './mind/solids.ts'
import type { Flat, Point } from './types.ts'

type Rest = () => Promise<void> | null
type Girth = (species: string) => Flat | null
type Plants = Record<string, { kind: string; height: number; crownRadius: number; trunkRadius: number }>

const BATCH = 8
const WIDTHS: Record<string, number> = { L: 2.09, U: 2.52, C: 2.54, A: 2.76, S: 2.48, I: 0.66, M: 3.42 }
const TALL = 1.6
const HEAP = { radius: 0.62, height: 1.3 }
const THICK = 0.6
const HEDGE = 0.8

export interface Heap {
  x: number
  y: number
  z: number
  rough: boolean
  slabs: Slab[]
}

export interface Surroundings {
  solids: Solids
  fires: Point[]
  heaps: Heap[]
}

export const blocksOf = ({ parts }: BodyData, { at, yaw, scale }: LooseData): ColliderData[] => {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const turned = (x: number, y: number, z: number): Point => [(x * cos + z * sin) * scale, y * scale, (z * cos - x * sin) * scale]
  const s = Math.sin(yaw / 2)
  const c = Math.cos(yaw / 2)
  return parts.map(({ shape, at: [px, py, pz] = [0, 0, 0], quat: [x, y, z, w] = [0, 0, 0, 1], half, radius, height, points }) => {
    const [dx, dy, dz] = turned(px, py, pz)
    return {
      shape,
      surface: 'wood',
      at: [at[0] + dx, at[1] + dy, at[2] + dz],
      quat: [c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y],
      half: half?.map((v) => v * scale) as Point | undefined,
      radius: radius && radius * scale,
      height: height && height * scale,
      points: points && Array.from({ length: points.length / 3 }, (_, i) => turned(points[i * 3], points[i * 3 + 1], points[i * 3 + 2])).flat()
    }
  })
}

export const girthOf = (table: Plants): Girth => (name) => {
  const kind = table[name]
  if (kind?.kind === 'tree') return [kind.trunkRadius, 3]
  return kind?.kind === 'bush' ? [kind.crownRadius * THICK, kind.height * HEDGE] : null
}

const letters = (): ColliderData[] =>
  seatsOf((char) => WIDTHS[char] ?? 2.4).map(({ x, z, yaw, wide }) => ({ shape: 'box', surface: 'wood', at: [x, FLOOR + TALL, z], quat: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], half: [wide / 2, TALL, 0.5] }))

export async function survey(ground: Ground, packs: readonly BiomeData[], girth: Girth, rest: Rest = () => null, bombs: readonly Flat[] = []): Promise<Surroundings> {
  const solids = new Solids(ground)
  const heaps: Heap[] = []
  const pile = ([x, y, z]: Point, blocks: ColliderData[], rough: boolean) => heaps.push({ x, y, z, rough, slabs: solids.heap(blocks) })
  if (packs.some(({ id }) => id === 'lucas')) for (const letter of letters()) pile(letter.at as Point, [letter], true)
  for (const [x, z] of bombs) {
    const at: Point = [x, ground.height(x, z) + HEAP.height / 2, z]
    pile(at, [{ shape: 'cylinder', surface: 'wood', at, ...HEAP }], true)
  }
  const fires: Point[] = []
  for (const { colliders, points, plants, loose = [], bodies = {} } of packs) {
    for (let i = 0; i < colliders.length; i += BATCH) {
      solids.add(colliders.slice(i, i + BATCH))
      await rest()
    }
    for (const [i, row] of loose.entries()) {
      if (bodies[row.proto]) pile(row.at as Point, blocksOf(bodies[row.proto], row), false)
      if (i % BATCH === 0) await rest()
    }
    await rest()
    for (const point of points) if (point.name === 'fire') fires.push(point.at as Point)
    for (const [species, rows] of Object.entries(plants)) {
      const form = girth(species)
      if (form) for (const [x, y, z, , scale] of rows) solids.trunk(x, y, z, Math.max(0.12, form[0] * scale), form[1] * scale)
      await rest()
    }
  }
  return { solids, fires, heaps }
}
