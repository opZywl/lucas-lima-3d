import type { BiomeData } from '../biomes/data.ts'
import type { Surface } from '../types.ts'
import type { StaticSpec } from './shapes.ts'

export interface SolidPack {
  stamp: number
  cut?: number[]
  rows: number[][]
}

const SURFACES: Surface[] = ['stone', 'wood', 'metal']
const BOX = 8

const unpackBlock = ([kind, bottom, top, x, z, ...steps]: number[]): StaticSpec => {
  const points: number[] = []
  for (let i = -2; i < steps.length; i += 2) for (const y of [bottom, top]) points.push((x + (steps[i] ?? 0)) / 10, y / 10, (z + (steps[i + 1] ?? 0)) / 10)
  return { shape: 'hull', surface: SURFACES[kind - SURFACES.length], points: Float32Array.from(points) }
}

export const unpackSolid = (row: number[]): StaticSpec => {
  if (row[0] >= SURFACES.length) return unpackBlock(row)
  const surface = SURFACES[row[0]]
  if (row.length === BOX) return { shape: 'box', surface, at: [row[1] / 100, row[2] / 100, row[3] / 100], yaw: (row[4] * Math.PI) / 180, half: [row[5] / 100, row[6] / 100, row[7] / 100] }
  const points = new Float32Array(row.length - 1)
  for (let i = 0; i < points.length; i++) points[i] = (row[i + 1] + (i < 3 ? 0 : row[(i % 3) + 1])) / 100
  return { shape: 'hull', surface, points }
}

const mix = (seed: number, value: unknown): number => {
  if (typeof value === 'number') return (Math.imul(seed, 31) + Math.round(value * 100)) | 0
  if (typeof value === 'string') {
    for (let i = 0; i < value.length; i++) seed = (Math.imul(seed, 31) + value.charCodeAt(i)) | 0
    return seed
  }
  if (Array.isArray(value)) return value.reduce(mix, mix(seed, value.length))
  if (!value || typeof value !== 'object') return Math.imul(seed, 31) + (value ? 1 : 0)
  return Object.entries(value).reduce((sum, [key, item]) => mix(mix(sum, key), item), seed)
}

export const stampOf = ({ instances, colliders, movers, loose, points, light }: BiomeData) => mix(7, [instances, colliders, movers, loose, points, light])

const packOf = (data: BiomeData, packs: Record<string, SolidPack>) => {
  const pack = packs[data.id]
  if (!pack || pack.stamp === stampOf(data)) return pack
  console.warn(`solids of ${data.id} are older than the region: node --experimental-strip-types dev/fisica.solids.mjs ${data.id} --write`)
}

export const bodiesOf = (data: BiomeData, packs: Record<string, SolidPack>): StaticSpec[] => {
  const { cut = [], rows = [] } = packOf(data, packs) ?? {}
  return [...data.colliders.filter((_, i) => !cut.includes(i)), ...rows.map(unpackSolid)]
}

export const loadSolids = async () => ((await import('./solids.json')) as unknown as { default: Record<string, SolidPack> }).default
