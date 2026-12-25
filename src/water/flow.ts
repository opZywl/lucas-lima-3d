import type { Layout } from '../core/layout'

const CELL = 8
const SPREAD = 14

export type Current = (x: number, z: number, out: { x: number; z: number }) => void

export function riverCurrent(layout: Layout): Current {
  const { river } = layout
  const nearest = new Map<number, { index: number; distance: number }>()
  const key = (i: number, j: number) => (i + 512) * 2048 + j + 512
  for (let index = 0; index < river.length - 1; index++) {
    const [x, , z, reach] = river[index]
    const wide = reach + SPREAD
    for (let i = Math.floor((x - wide) / CELL); i <= Math.floor((x + wide) / CELL); i++) {
      for (let j = Math.floor((z - wide) / CELL); j <= Math.floor((z + wide) / CELL); j++) {
        const distance = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z)
        const known = nearest.get(key(i, j))
        if (!known || distance < known.distance) nearest.set(key(i, j), { index, distance })
      }
    }
  }
  return (x, z, out) => {
    const found = nearest.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))
    if (!found) return
    const from = river[found.index]
    const to = river[found.index + 1]
    const dx = to[0] - from[0]
    const dz = to[2] - from[2]
    const length = Math.hypot(dx, dz) || 1
    const aside = Math.abs((x - from[0]) * dz - (z - from[2]) * dx) / length
    const middle = Math.max(0, 1 - (aside / (from[3] + 1.5)) ** 2)
    const speed = (1.5 + Math.min(5, ((from[1] - to[1]) / length) * 24)) * middle
    out.x = (dx / length) * speed
    out.z = (dz / length) * speed
  }
}
