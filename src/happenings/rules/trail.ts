import type { Spot3 } from '../reach.ts'

export type Settle = (x: number, z: number, from: { x: number; z: number }, tries: number) => number

export function trail(start: { x: number; z: number }, home: Spot3, count: number, gap: number, settle: Settle, random: () => number): Spot3[] {
  const away = Math.hypot(start.x - home.x, start.z - home.z)
  let heading = Math.atan2(start.x - home.x, start.z - home.z) + (random() - 0.5) * 1.6
  const wanted = Math.min(64, Math.max(34, away))
  const points: Spot3[] = []
  let { x, z } = start
  for (let i = 0; i < count - 1; i++) {
    const rest = count - 1 - i
    const far = Math.hypot(x - home.x, z - home.z)
    let found: Spot3 | null = null
    for (let tries = 0; tries < 26 && !found; tries++) {
      const loose = 0.5 + tries * 0.11
      const back = Math.atan2(home.x - x, home.z - z)
      const homing = far > rest * gap * 0.8 || far > wanted
      const angle = (homing ? back : heading) + (random() * 2 - 1) * (homing ? 0.45 + tries * 0.08 : loose)
      const reach = gap * (0.8 + random() * 0.45)
      const px = x + Math.sin(angle) * reach
      const pz = z + Math.cos(angle) * reach
      if (points.some((p) => Math.hypot(p.x - px, p.z - pz) < gap * 0.6)) continue
      const y = settle(px, pz, points[points.length - 1] ?? start, tries)
      if (Number.isNaN(y)) continue
      found = { x: px, y, z: pz }
      heading = angle + (random() - 0.5) * 1.5
    }
    if (!found) continue
    points.push(found)
    x = found.x
    z = found.z
  }
  points.push(home)
  return points
}
