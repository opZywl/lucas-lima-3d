export interface Ramp {
  at: ArrayLike<number>
  yaw: number
}

const BEFORE = 30
const AFTER = 48
const HALF = 2.8
const SPREAD = 0.06

export const runways = (ramps: Iterable<Ramp>, zones: Iterable<ArrayLike<number>> = []) => {
  const lanes = Array.from(ramps, ({ at, yaw }) => ({ x: at[0], z: at[2], ahead: -Math.sin(yaw), across: -Math.cos(yaw) }))
  const circles = Float64Array.from([...zones].flatMap((zone) => [zone[0], zone[1], zone[2]]))
  return (x: number, z: number, margin = 0) => {
    for (let i = 0; i < circles.length; i += 3) {
      const dx = x - circles[i]
      const dz = z - circles[i + 1]
      const reach = circles[i + 2] + margin
      if (dx * dx + dz * dz < reach * reach) return true
    }
    for (const lane of lanes) {
      const dx = x - lane.x
      const dz = z - lane.z
      const along = dx * lane.ahead + dz * lane.across
      if (along < -BEFORE || along > AFTER) continue
      if (Math.abs(dz * lane.ahead - dx * lane.across) < HALF + margin + Math.max(0, along) * SPREAD) return true
    }
    return false
  }
}

const FIELDS = 6

export const clearLanes = (placements: { [name: string]: Float32Array | undefined }, species: Record<string, { kind: string }>, inside: (x: number, z: number, margin?: number) => boolean) => {
  let felled = 0
  for (const [name, rows] of Object.entries(placements)) {
    if (!rows || species[name]?.kind !== 'tree') continue
    let kept = 0
    for (let at = 0; at < rows.length; at += FIELDS) {
      if (inside(rows[at], rows[at + 2], 0.3)) continue
      if (kept !== at) rows.copyWithin(kept, at, at + FIELDS)
      kept += FIELDS
    }
    felled += (rows.length - kept) / FIELDS
    if (kept < rows.length) placements[name] = rows.subarray(0, kept)
  }
  return felled
}
