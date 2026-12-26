import { clamp, smooth } from '../ease.ts'
import type { Spot3 } from '../reach.ts'

export interface Drop {
  from: Spot3
  to: Spot3
  age: number
  wait: number
}

const FREE = 0.9
const SINK = 3.4

export const glideTime = (tall: number) => FREE + Math.max(0, tall - 4) / SINK

export function glide({ from, to, age, wait }: Drop, out: Spot3) {
  const k = clamp(age / wait)
  const flat = 1 - (1 - k) ** 1.8
  const tall = from.y - to.y
  const early = Math.min(4, tall)
  const y = age < FREE ? from.y - early * (age / FREE) ** 1.6 : from.y - early - (tall - early) * clamp((age - FREE) / Math.max(0.01, wait - FREE))
  out.x = from.x + (to.x - from.x) * flat
  out.z = from.z + (to.z - from.z) * flat
  out.y = y
  return k
}

export const chute = (age: number) => smooth((age - 0.45) / 0.45)

export function pass(x: number, z: number, angle: number, reach: number, side: number) {
  const dx = Math.sin(angle)
  const dz = Math.cos(angle)
  const ox = -dz * side
  const oz = dx * side
  return { from: { x: x - dx * reach + ox, z: z - dz * reach + oz }, to: { x: x + dx * reach + ox, z: z + dz * reach + oz }, dx, dz }
}

export const loaded = (index: number) => index % 4 === 3
