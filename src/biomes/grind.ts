import type { Rest } from '../core/rest'
import { coarse, type Coarse } from './coarse.ts'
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
  first: number
  last: number
  unit: number
  middle: Spot
  low: Spot
  high: Spot
  crisp: boolean
}

export interface Order {
  id: number
  cloth: Cloth
  step: number
  bolts: Bolt[]
}

export interface Cut extends Slice {
  far?: { start: number; count: number }
}

export interface Ground {
  cloth: Cloth
  cuts: Cut[][]
}

const GAIN = 0.6
const BITE = 4096

export const bales = (cloth: Cloth) => Object.values(cloth).map(({ buffer }) => buffer as ArrayBuffer)

const grow = <T extends Cloth[keyof Cloth]>(array: T, size: number): T => {
  const bigger = new (array.constructor as new (size: number) => T)(size)
  bigger.set(array)
  return bigger
}

export async function grind({ positions, normals, marks, paints, codes, index }: Cloth, step: number, bolts: Bolt[], rest: Rest): Promise<Ground> {
  const cuts: Cut[][] = []
  const hazes: { own: Cut[]; haze: Coarse }[] = []
  for (const { start, end, first, last, unit, middle, low, high, crisp } of bolts) {
    const own: Cut[] = await slice({ index, start, end, points: positions, step, unit, middle, low, high }, rest)
    const haze = crisp ? null : await coarse({ index, slices: own, first, last, points: positions, step, unit, middle, normals, codes }, rest)
    if (haze && haze.index.length < (end - start) * GAIN) hazes.push({ own, haze })
    cuts.push(own)
  }
  let vertex = codes.length / 4
  let corner = index.length
  const vertices = hazes.reduce((sum, { haze }) => sum + haze.spots.length, vertex)
  if (vertices > vertex) {
    positions = grow(positions, vertices * step)
    normals = grow(normals, vertices * 4)
    marks = grow(marks, vertices * 2)
    paints = grow(paints, vertices * 4)
    codes = grow(codes, vertices * 4)
    index = grow(index, hazes.reduce((sum, { haze }) => sum + haze.index.length, corner))
  }
  for (const { own, haze } of hazes) {
    const base = vertex
    for (let i = 0; i < haze.spots.length; i++, vertex++) {
      const spot = haze.spots[i] * step
      const look = haze.looks[i]
      for (let k = 0; k < step; k++) positions[vertex * step + k] = positions[spot + k]
      for (let k = 0; k < 4; k++) {
        normals[vertex * 4 + k] = normals[look * 4 + k]
        paints[vertex * 4 + k] = paints[look * 4 + k]
        codes[vertex * 4 + k] = codes[look * 4 + k]
      }
      marks[vertex * 2] = marks[look * 2]
      marks[vertex * 2 + 1] = marks[look * 2 + 1]
      if (i % BITE) continue
      const pause = rest()
      if (pause) await pause
    }
    let start = corner
    for (const at of haze.index) index[corner++] = at < 0 ? ~at : base + at
    haze.counts.forEach((count, i) => {
      own[i].far = { start, count }
      start += count
    })
  }
  return { cloth: { positions, normals, marks, paints, codes, index }, cuts }
}
