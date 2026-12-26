import { GIRTH, type Kind } from './rules.ts'

export interface Offset {
  side: number
  up: number
  ahead: number
  turn: number
}

export type Form = 'single' | 'row' | 'stairs' | 'pile' | 'heap' | 'wall'

const HOP = Math.sqrt(3) / 2

const wobble = (k: number, amount: number) => (((k * 0.618034 + 0.31) % 1) - 0.5) * 2 * amount

const layer = (rows: number, lift: number, step: number, up: number): Offset[] => {
  const out: Offset[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c <= r; c++) out.push({ side: (c - r / 2) * step, up, ahead: (r - ((rows - 1) * 2) / 3) * step * HOP + lift, turn: wobble(out.length + rows, 1.5) })
  return out
}

export const shape = (form: Form, kind: Kind, count: number, gap = 0): Offset[] => {
  const { radius, rest } = GIRTH[kind]
  const wide = radius * 2 + 0.03
  const tall = rest * 2
  if (form === 'single') return [{ side: 0, up: 0, ahead: 0, turn: 0 }]
  if (form === 'row') return Array.from({ length: count }, (_, k) => ({ side: 0, up: 0, ahead: (k - (count - 1) / 2) * (wide + gap), turn: wobble(k, 0.5) }))
  if (form === 'stairs') {
    const out: Offset[] = []
    for (let level = 0; level < count; level++) for (let k = 0; k < count - level; k++) out.push({ side: 0, up: level * tall, ahead: (k - (count - level - 1) / 2) * (wide + 0.08), turn: wobble(level * 7 + k, 0.05) })
    return out
  }
  if (form === 'wall') {
    const levels = Math.max(1, Math.round(gap) || 2)
    const out: Offset[] = []
    for (let level = 0; level < levels; level++) for (let k = 0; k < count; k++) out.push({ side: 0, up: level * tall, ahead: (k - (count - 1) / 2) * (wide + 0.06), turn: wobble(level * 5 + k, 0.06) })
    return out
  }
  if (form === 'pile') {
    const out: Offset[] = []
    for (let level = 0; level < count; level++) {
      const n = count - level
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push({ side: (i - (n - 1) / 2) * (wide + 0.06), up: level * tall, ahead: (j - (n - 1) / 2) * (wide + 0.06), turn: wobble(level * 9 + i * 3 + j, 0.07) })
    }
    return out
  }
  const out: Offset[] = []
  for (let level = 0; level < count; level++) out.push(...layer(count - level, 0, wide, level * wide * Math.sqrt(2 / 3)))
  return out
}
