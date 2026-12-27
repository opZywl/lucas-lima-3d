import './santuario.hook.mjs'
import { readFileSync } from 'node:fs'
const { createIsland } = await import('./fisica.island.ts')
const { ground } = await createIsland({ regions: [], solids: false })
const layout = JSON.parse(readFileSync(new URL('../shared/layout.json', import.meta.url)))
const [cx, cz] = [-606, -40]
for (const [name, road] of Object.entries(layout.roads)) {
  const seen = []
  for (const [x, , z] of road.points) {
    const y = ground.height(x, z) + 3
    const far = Math.hypot(x - cx, z - cz)
    if (far > 760) continue
    let clear = 0
    for (const top of [20, 60, 100]) {
      let ok = true
      for (let t = 0.02; t < 0.96 && ok; t += 0.01) if (ground.height(x + (cx - x) * t, z + (cz - z) * t) > y + (top - y) * t - 1) ok = false
      if (ok) clear++
    }
    if (clear >= 1) seen.push([clear, Math.round(x), Math.round(y - 3), Math.round(z), Math.round(far), Math.round((Math.atan2(-(cx - x), -(cz - z)) * 180) / Math.PI)])
  }
  seen.sort((a, b) => b[0] - a[0] || a[4] - b[4])
  console.log(name, seen.length, 'de', road.points.length, JSON.stringify(seen.slice(0, 5)))
}
process.exit(0)
