import type { Vec } from '../physics/math.ts'
import { DECK } from './timetable.ts'

export type Shot = readonly [s: number, angle: number, lift: number, far: number, lead: number, fov: number]

export const SHOTS: readonly Shot[] = [
  [10, 52, 0.56, 14, 1, 52],
  [24, 36, 0.36, 12.5, 1, 52],
  [46, 14, 0.32, 12.5, 1, 54],
  [68, 12, 0.32, 13, 1, 54],
  [106, 62, 0.06, 22, 3, 48],
  [130, 46, 0.14, 16, 2, 51],
  [156, 16, 0.32, 12, 1, 55],
  [272, 18, 0.32, 12, 1, 55],
  [296, 74, 0.18, 16, 0, 52],
  [322, 120, 0.1, 22, -2, 50],
  [354, 94, 0.09, 21, 0, 50],
  [390, 58, 0.22, 15, 1, 52],
  [428, 36, 0.44, 13.5, 1, 54],
  [454, 36, 0.58, 13, 1, 54],
  [474, 62, 0.74, 13, 1, 54],
  [493, 108, 0.72, 13, 0, 53],
  [510, 149, 0.48, 13, 0, 53],
  [527, 174, 0.3, 12.5, -1, 53],
  [549, 201, 0.27, 12, -1, 53],
  [560, 190, 0.27, 11.7, -1, 53],
  [570, 188, 0.27, 11.2, -1, 55],
  [582, 190, 0.26, 10.5, -1, 57],
  [642, 196, 0.28, 12, -2, 55],
  [664, 174, 0.32, 13, -2, 53],
  [686, 140, 0.6, 14, 0, 52],
  [699, 106, 0.72, 14, 1, 52]
]
export const STEADY: Shot = [0, -7, 0.44, 9.8, 3, 55]

const SLIM = 0.62
const MORE = 1 / SLIM - 1

export const tallness = (aspect: number) => (1 / Math.min(1, Math.max(SLIM, aspect)) - 1) / MORE

export const widen = (far: number, angle: number, aspect: number) => far * (1 + tallness(aspect) * MORE * (0.3 + 0.7 * Math.abs(Math.sin((angle * Math.PI) / 180))))

const read = (i: number, k: number, long: number) => {
  const turn = Math.floor(i / SHOTS.length)
  return SHOTS[i - turn * SHOTS.length][k] + (k === 0 ? turn * long : 0)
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
