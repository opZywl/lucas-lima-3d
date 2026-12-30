import lair from '../../shared/lair.json' with { type: 'json' }
import { footprint, outward } from './plan.ts'

type Kinds = Record<string, { kind: string; height: number }>

const FIELDS = 6
const BARE = 2.5
const BRIM = 28
const PAD = 13
const TRACK = 3.6
const BEFORE = 4
const CHIN = 79
const JAW = 24
const SPOT = { west: 50, east: 460, north: -450, south: -128 }
const SLOPE = { near: 8, wide: 12.5, under: 2.2, over: 2.5 }
const GLADE = { long: 92, wide: 13, open: 0.06 }

const { meadow, lift, slide } = lair
const SLIDE = slide.points
const LIP = SLIDE[SLIDE.length - 1]
const [outX, outZ] = (() => {
  const [x, , z] = SLIDE[SLIDE.length - 3]
  const long = Math.hypot(LIP[0] - x, LIP[2] - z)
  return [(LIP[0] - x) / long, (LIP[2] - z) / long]
})()
const AROUND = [0, 2].flatMap((k) => [Math.min(...SLIDE.map((p) => p[k])) - SLOPE.wide, Math.max(...SLIDE.map((p) => p[k])) + SLOPE.wide])
const [aimX, aimZ] = outward(0, 50)
const GLADES = [
  [meadow.at[0], meadow.at[2], BRIM],
  [lift.foot[0], lift.foot[2], PAD]
]
const STEPS = lair.paths.flatMap((path) => path.slice(1).map(([x, z], i) => [path[i][0], path[i][1], x - path[i][0], z - path[i][1]]))
const GAZES = lair.gazes.map(([x, y, z]) => {
  const long = Math.sqrt((aimX - x) ** 2 + (aimZ - z) ** 2)
  return [x, y, z, (aimX - x) / long, (aimZ - z) / long, long]
})

function open(x: number, z: number) {
  for (const [cx, cz, r] of GLADES) if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true
  for (const [ax, az, dx, dz] of STEPS) {
    const px = x - ax
    const pz = z - az
    const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz)))
    if ((px - dx * t) ** 2 + (pz - dz * t) ** 2 < TRACK * TRACK) return true
  }
  return false
}

function hides(x: number, top: number, z: number) {
  for (const [ex, ey, ez, dx, dz, long] of GAZES) {
    const px = x - ex
    const pz = z - ez
    const along = px * dx + pz * dz
    if (along < BEFORE || along > long) continue
    const share = along / long
    if (Math.abs(px * dz - pz * dx) < JAW * share + 1.5 && top > ey + (CHIN - ey) * share) return true
  }
  return false
}

function rides(x: number, top: number, z: number) {
  const dx = x - LIP[0]
  const dz = z - LIP[2]
  const along = dx * outX + dz * outZ
  if (along > -4 && along < GLADE.long && Math.abs(dz * outX - dx * outZ) < GLADE.wide + along * GLADE.open) return true
  if (x < AROUND[0] || x > AROUND[1] || z < AROUND[2] || z > AROUND[3]) return false
  let near = Infinity
  let high = 0
  for (const [px, py, pz] of SLIDE) {
    const far = (px - x) ** 2 + (pz - z) ** 2
    if (far >= near) continue
    near = far
    high = py
  }
  return (near < SLOPE.near ** 2 && top > high - SLOPE.under) || (near < SLOPE.wide ** 2 && top > high + SLOPE.over)
}

export function clearPeak(placements: { [name: string]: Float32Array | undefined }, species: Kinds) {
  let felled = 0
  for (const [name, rows] of Object.entries(placements)) {
    const kin = species[name]
    if (!rows || !kin) continue
    const tree = kin.kind === 'tree'
    let kept = 0
    for (let at = 0; at < rows.length; at += FIELDS) {
      const x = rows[at]
      const z = rows[at + 2]
      if (x > SPOT.west && x < SPOT.east && z > SPOT.north && z < SPOT.south) {
        if (footprint(x, z, BARE) || (tree && (open(x, z) || hides(x, rows[at + 1] + kin.height * rows[at + 4], z) || rides(x, rows[at + 1] + kin.height * rows[at + 4], z)))) continue
      }
      if (kept !== at) for (let k = 0; k < FIELDS; k++) rows[kept + k] = rows[at + k]
      kept += FIELDS
    }
    felled += (rows.length - kept) / FIELDS
    if (kept < rows.length) placements[name] = rows.subarray(0, kept)
  }
  return felled
}
