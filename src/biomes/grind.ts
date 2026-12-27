import type { Rest } from '../core/rest'
import { slice, type Slice, type Spot } from './slice.ts'

export interface Cloth {
  positions: Int16Array | Float32Array
  normals: Int8Array
  marks: Float32Array
  paints: Uint8Array
  codes: Uint8Array
  index: Uint32Array
}

export interface Bolt {
  start: number
  end: number
  unit: number
  middle: Spot
  low: Spot
  high: Spot
}

export interface Order {
  id: number
  cloth: Cloth
  step: number
  bolts: Bolt[]
}

export interface Ground {
  cloth: Cloth
  cuts: Slice[][]
}

export const bales = (cloth: Cloth) => Object.values(cloth).map(({ buffer }) => buffer as ArrayBuffer)

export async function grind(cloth: Cloth, step: number, bolts: Bolt[], rest: Rest): Promise<Ground> {
  const cuts: Slice[][] = []
  for (const { start, end, unit, middle, low, high } of bolts) cuts.push(await slice({ index: cloth.index, start, end, points: cloth.positions, step, unit, middle, low, high }, rest))
  return { cloth, cuts }
}
