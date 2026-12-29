import { CELL, HALF, LOW_CELL, LOW_HALF, LOW_WIDE, WIDE, type Field } from '../wings/beasts/field.ts'

export interface Bulk {
  heights: { x: number; z: number; step: number; count: number; list: number[] }
  air: { x: number; z: number; cell: number; runs: [i: number, j: number, from: number, to: number][] }
}

const SHUT = 255
let peak: Bulk['heights'] | null = null

export function raise({ heights }: Bulk) {
  const { list, count } = heights
  for (let i = 0; i < list.length; i++) if (i % count) list[i] += list[i - 1]
  peak = heights
}

export function peakHeight(x: number, z: number) {
  if (!peak) return 0
  const { step, count, list } = peak
  const u = (x - peak.x) / step
  const v = (z - peak.z) / step
  if (!(u >= 0 && v >= 0 && u < count - 1 && v < count - 1)) return 0
  const i = Math.floor(u)
  const j = Math.floor(v)
  const at = j * count + i
  const a = u - i
  const b = v - j
  return ((list[at] * (1 - a) + list[at + 1] * a) * (1 - b) + (list[at + count] * (1 - a) + list[at + count + 1] * a) * b) / 2
}

export function stamp(field: Pick<Field, 'low' | 'high' | 'roof'>, { air }: Bulk) {
  const across = CELL / LOW_CELL
  for (const [i, j, from, to] of air.runs) {
    const x = air.x + i * air.cell
    const z = air.z + j * air.cell
    const at = ((z + HALF) / CELL) * WIDE + (x + HALF) / CELL
    for (let k = from; k <= to; k++) {
      if (k < 32) field.low[at] |= 1 << k
      else field.high[at] |= 1 << (k - 32)
    }
    const first = ((z + LOW_HALF) / LOW_CELL) * LOW_WIDE + (x + LOW_HALF) / LOW_CELL
    for (let b = 0; b < across; b++) for (let a = 0; a < across; a++) field.roof[first + b * LOW_WIDE + a] = SHUT
  }
}
