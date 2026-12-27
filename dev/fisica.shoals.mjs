import { triangles } from './fisica.glb.mjs'
import { createCarver } from './fisica.prisms.mjs'

const CELL = 0.35
const DEPTH = 0.9
const LOW = -0.4
const HIGH = 1.4
const FOOT = -1.6
const LID = 12
const SLACK = [0.5, 0.8]
const GRAND = 14
const LEAST = 0.3

const { keyOf, middle, cluster, prisms } = createCarver({ cell: CELL })

export const findShoals = ({ ground, regions, soft, surfaceOf, known, roof }) => {
  const cells = new Map()
  const tags = []
  for (const { id, instances, bodies = {}, movers = [] } of regions) {
    const loose = new Set([...Object.keys(bodies), ...movers.flatMap(({ protos }) => protos ?? [])])
    const takes = (kind, name, material) => (soft(material) || (kind === 'proto' && loose.has(name)) ? null : tags.push({ region: id, name: kind === 'proto' ? name : 'static', material, surface: surfaceOf(material) }) - 1)
    triangles(id, instances, takes, (t, tag) => {
      const level = ground.water(t[0], t[2])
      if (!(level > -1e3)) return
      if (Math.max(t[1], t[4], t[7]) - level < LOW || Math.min(t[1], t[4], t[7]) - level > LID) return
      const ux = t[3] - t[0], uy = t[4] - t[1], uz = t[5] - t[2]
      const vx = t[6] - t[0], vy = t[7] - t[1], vz = t[8] - t[2]
      const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz))
      const n = Math.min(600, Math.max(1, Math.ceil(long / 0.28)))
      for (let j = 0; j <= n; j++)
        for (let k = 0; k <= n - j; k++) {
          const over = t[1] + (uy * j + vy * k) / n - level
          if (over < LOW || over > LID) continue
          const x = t[0] + (ux * j + vx * k) / n
          const z = t[2] + (uz * j + vz * k) / n
          const key = keyOf(x, z)
          let cell = cells.get(key)
          if (!cell) {
            if (level - ground.height(x, z) < DEPTH) continue
            cells.set(key, (cell = { tag, level, low: Infinity, high: -Infinity }))
          }
          if (over < cell.low) (cell.low = over), (cell.tag = tag)
          cell.high = Math.max(cell.high, over)
        }
    })
  }
  const bare = [...cells].filter(([key, { low, level }]) => low <= HIGH && !known(...middle(key), level)).map(([key]) => key)
  const found = []
  for (const group of cluster(bare)) {
    for (const { inside, outline, wide } of prisms(group, (size) => SLACK[size > GRAND ? 1 : 0])) {
      const here = inside.map((key) => cells.get(key))
      if (!here.length || outline.length < 3 || wide < LEAST) continue
      const votes = new Map()
      for (const { tag } of here) votes.set(tag, (votes.get(tag) ?? 0) + 1)
      const { region, name, material, surface } = tags[[...votes].sort((a, b) => b[1] - a[1])[0][0]]
      const level = here[0].level
      const low = here.reduce((least, cell) => Math.min(least, cell.low), Infinity)
      const high = inside.reduce((least, key) => Math.min(least, roof(...middle(key), level) - level), here.reduce((most, cell) => Math.max(most, cell.high), -Infinity))
      const unit = (v) => Math.round(v * 10)
      const [[x, z], ...rest] = outline
      const bottom = unit(level + (low > 0.3 ? low - 0.05 : FOOT))
      found.push({ region, name, material, surface, level, row: [surface + 3, bottom, Math.max(bottom + 2, unit(level + high)), unit(x), unit(z), ...rest.flatMap(([px, pz]) => [unit(px) - unit(x), unit(pz) - unit(z)])] })
    }
  }
  return { cells, bare, found }
}
