import type { Vec } from '../physics/math.ts'
import { DECK } from './timetable.ts'

export type Shot = readonly [s: number, angle: number, lift: number, far: number, lead: number, fov: number]

export const SHOTS: readonly Shot[] = [
  [10, 54, 0.45, 13.5, 1, 52],
  [22, 38, 0.32, 12.5, 1, 52],
  [46, 14, 0.32, 12.5, 1, 54],
  [68, 12, 0.32, 13, 1, 54],
  [106, 62, 0.06, 22, 3, 48],
  [130, 46, 0.14, 16, 2, 51],
  [156, 16, 0.32, 12, 1, 55],
  [272, 18, 0.32, 12, 1, 55],
  [296, 74, 0.18, 16, 0, 52],
  [322, 120, 0.1, 22, -2, 50],
  [354, 94, 0.09, 21, 0, 50],
  [390, 52, 0.16, 14.5, 1, 52],
  [430, 30, 0.28, 12.5, 1, 54],
  [476, 31, 0.26, 13, 1, 54],
  [506, 8, 0.32, 12.5, 1, 55],
  [534, -16, 0.32, 12, 1, 54],
  [549, -42, 0.24, 11, 1, 52],
  [563, -100, 0.2, 10, 0, 53],
  [577, -152, 0.24, 10, -1, 57],
  [642, -162, 0.28, 12, -2, 55],
  [664, -186, 0.24, 13, -2, 53],
  [686, -218, 0.33, 14, 0, 52],
  [698, -242, 0.36, 14, 1, 52]
]
export const STEADY: Shot = [0, 24, 0.36, 9.8, 3, 55]

const LAP = -360

const read = (i: number, k: number, long: number) => {
  const turn = Math.floor(i / SHOTS.length)
  return SHOTS[i - turn * SHOTS.length][k] + (k === 0 ? turn * long : k === 1 ? turn * LAP : 0)
}

export function shotAt(s: number, long: number, out: number[]) {
  let i = 0
  while (i < SHOTS.length && SHOTS[i][0] <= s) i++
  const from = read(i - 1, 0, long)
  const span = read(i, 0, long) - from
  const before = span / (read(i, 0, long) - read(i - 2, 0, long))
  const after = span / (read(i + 1, 0, long) - from)
  const t = (s - from) / span
  const t2 = t * t
  const t3 = t2 * t
  for (let k = 1; k < 6; k++) {
    const b = read(i - 1, k, long)
    const c = read(i, k, long)
    out[k] = (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * (c - read(i - 2, k, long)) * before + (3 * t2 - 2 * t3) * c + (t3 - t2) * (read(i + 1, k, long) - b) * after
  }
  return out
}

export function swing(x: number, y: number, z: number, yaw: number, angle: number, lift: number, far: number, lead: number, eye: Vec, look: Vec) {
  const turn = yaw + angle
  const flat = Math.cos(lift) * far
  look.x = x - Math.sin(yaw) * lead
  look.y = y + DECK + 0.85 + far * 0.15
  look.z = z - Math.cos(yaw) * lead
  eye.x = look.x + Math.sin(turn) * flat
  eye.y = look.y + Math.sin(lift) * far
  eye.z = look.z + Math.cos(turn) * flat
}
