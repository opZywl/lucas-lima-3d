import type { Layout } from '../core/layout'
import type { Placements } from './placements'
import type { Species, SpeciesInfo } from './species'

const FIELDS = 6
const ROOM = 0.6
const TALL = 6.5
const ABOVE = 3
const FARTHEST = 4
const TRIES = 3
const TRUNK: [string, number][] = [
  ['fir', 0.06],
  ['araucaria', 0.55],
  ['leafy', 0.3],
  ['ipe', 0.35],
  ['birch', 0.25],
  ['palm', 0.6]
]

type Stretch = [ax: number, ay: number, az: number, ex: number, ez: number, half: number]

const CELL = 32

export function clearVerge(placements: Placements, species: Record<string, Pick<SpeciesInfo, 'kind' | 'box' | 'height'>>, { roads, size }: Pick<Layout, 'roads' | 'size'>, height: (x: number, z: number) => number) {
  const side = Math.ceil(size / CELL)
  const cells = new Map<number, Stretch[]>()
  const cellOf = (v: number) => Math.min(side - 1, Math.max(0, Math.floor((v + size / 2) / CELL)))
  for (const road of Object.values(roads)) {
    if (road.surface !== 'asphalt') continue
    for (let i = 1; i < road.points.length; i++) {
      const [ax, ay, az] = road.points[i - 1]
      const [bx, , bz] = road.points[i]
      const stretch: Stretch = [ax, ay, az, bx - ax, bz - az, road.width / 2]
      for (let j = cellOf(Math.min(az, bz) - CELL / 2); j <= cellOf(Math.max(az, bz) + CELL / 2); j++) {
        for (let k = cellOf(Math.min(ax, bx) - CELL / 2); k <= cellOf(Math.max(ax, bx) + CELL / 2); k++) {
          const at = j * side + k
          const list = cells.get(at)
          if (list) list.push(stretch)
          else cells.set(at, [stretch])
        }
      }
    }
  }
  const step = { push: 0, x: 0, z: 0 }
  const probe = (x: number, z: number, reach: number) => {
    step.push = 0
    const ground = height(x, z)
    for (const [ax, ay, az, ex, ez, half] of cells.get(cellOf(z) * side + cellOf(x)) ?? []) {
      if (Math.abs(ground - ay) > ABOVE) continue
      const t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
      const dx = x - ax - ex * t
      const dz = z - az - ez * t
      const gap = Math.hypot(dx, dz)
      const push = half + ROOM + reach - gap
      if (push <= step.push) continue
      const long = Math.hypot(ex, ez) || 1
      Object.assign(step, gap > 0.05 ? { push, x: dx / gap, z: dz / gap } : { push, x: -ez / long, z: ex / long })
    }
    return step.push > 0.01
  }
  let moved = 0
  let felled = 0
  for (const [name, rows] of Object.entries(placements) as [Species, Float32Array][]) {
    const { kind, box, height: tall } = species[name]
    if (kind !== 'tree') continue
    const wide = Math.max(...box.flatMap(([x, , z]) => [Math.abs(x), Math.abs(z)]))
    const bare = (TRUNK.find(([prefix]) => name.startsWith(prefix))?.[1] ?? 0.2) * tall
    let kept = 0
    for (let at = 0; at < rows.length; at += FIELDS) {
      const scale = rows[at + 4]
      let x = rows[at]
      let z = rows[at + 2]
      let stands = true
      if (bare * scale < TALL && probe(x, z, wide * scale)) {
        for (let i = 0; i < TRIES && step.push > 0.01; i++) {
          x += step.x * step.push
          z += step.z * step.push
          probe(x, z, wide * scale)
        }
        stands = step.push <= 0.01 && Math.hypot(x - rows[at], z - rows[at + 2]) <= FARTHEST
        if (stands) moved++
        else felled++
      }
      if (!stands) continue
      const y = x === rows[at] && z === rows[at + 2] ? rows[at + 1] : height(x, z)
      rows.copyWithin(kept, at, at + FIELDS)
      rows[kept] = x
      rows[kept + 1] = y
      rows[kept + 2] = z
      kept += FIELDS
    }
    if (kept < rows.length) placements[name] = rows.subarray(0, kept)
  }
  return { moved, felled }
}
