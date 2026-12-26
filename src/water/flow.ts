import type { Layout } from '../core/layout'

const CELL = 8
const SPREAD = 14

export type Current = (x: number, z: number, out: { x: number; z: number }) => void

const traced = new WeakMap<Layout['river'], Map<number, { index: number; distance: number }>>()
const key = (i: number, j: number) => (i + 512) * 2048 + j + 512

const trace = (river: Layout['river']) => {
  const known = traced.get(river)
  if (known) return known
  const nearest = new Map<number, { index: number; distance: number }>()
  for (let index = 0; index < river.length - 1; index++) {
    const [x, , z, reach] = river[index]
    const wide = reach + SPREAD
    for (let i = Math.floor((x - wide) / CELL); i <= Math.floor((x + wide) / CELL); i++) {
      for (let j = Math.floor((z - wide) / CELL); j <= Math.floor((z + wide) / CELL); j++) {
        const distance = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - z)
        const before = nearest.get(key(i, j))
        if (!before || distance < before.distance) nearest.set(key(i, j), { index, distance })
      }
    }
  }
  traced.set(river, nearest)
  return nearest
}

export function riverLevel({ river }: Pick<Layout, 'river'>) {
  const nearest = trace(river)
  const gap = (at: number, x: number, z: number) => (river[at][0] - x) ** 2 + (river[at][2] - z) ** 2
  return (x: number, z: number) => {
    let at = nearest.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))?.index ?? -1
    if (at < 0) return -Infinity
    let best = gap(at, x, z)
    for (let way = 1; way > -2; way -= 2) {
      while (at + way >= 0 && at + way < river.length) {
        const next = gap(at + way, x, z)
        if (next >= best) break
        best = next
        at += way
      }
    }
    let level = river[at][1]
    best = Infinity
    for (let i = Math.max(0, at - 1); i <= Math.min(at, river.length - 2); i++) {
      const from = river[i]
      const to = river[i + 1]
      const dx = to[0] - from[0]
      const dz = to[2] - from[2]
      const t = Math.min(1, Math.max(0, ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz || 1)))
      const away = Math.hypot(from[0] + dx * t - x, from[2] + dz * t - z)
      if (away >= best) continue
      best = away
      level = from[1] + (to[1] - from[1]) * t
    }
    return level
  }
}

export function riverCurrent({ river }: Pick<Layout, 'river'>): Current {
  const nearest = trace(river)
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
