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
const SPOT = { west: 50, east: 384, north: -450, south: -214 }

const { meadow, lift } = lair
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
        if (footprint(x, z, BARE) || (tree && (open(x, z) || hides(x, rows[at + 1] + kin.height * rows[at + 4], z)))) continue
      }
      if (kept !== at) for (let k = 0; k < FIELDS; k++) rows[kept + k] = rows[at + k]
      kept += FIELDS
    }
    felled += (rows.length - kept) / FIELDS
    if (kept < rows.length) placements[name] = rows.subarray(0, kept)
  }
  return felled
}
