import { readFileSync, writeFileSync } from 'node:fs'
import { createIsland } from './fisica.island.ts'

const root = new URL('../', import.meta.url)
const N = 1025
const HALF = 512

export const readTrees = () => {
  const info = JSON.parse(readFileSync(new URL('public/assets/terrain/plants.json', root)).toString())
  const { species } = JSON.parse(readFileSync(new URL('shared/vegetation.json', root)).toString())
  const raw = readFileSync(new URL('public/assets/terrain/plants.bin', root))
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const trees = []
  let at = 0
  for (const [name, count] of info.species) {
    const kind = species[name]
    for (let i = 0; i < count; i++, at += 8) {
      if (kind?.kind !== 'tree') continue
      const scale = view.getUint8(at + 5) / 128
      trees.push({ x: (view.getUint16(at, true) / 65535 - 0.5) * info.size, z: (view.getUint16(at + 2, true) / 65535 - 0.5) * info.size, tall: kind.height * scale, wide: kind.crownRadius * scale, trunk: kind.trunkRadius * scale })
    }
  }
  for (const id of JSON.parse(readFileSync(new URL('public/assets/biomes/index.json', root)).toString())) {
    const data = JSON.parse(readFileSync(new URL(`public/assets/biomes/${id}.json`, root)).toString())
    for (const [name, list] of Object.entries(data.plants ?? {})) {
      const kind = species[name]
      if (kind?.kind !== 'tree') continue
      const rows = typeof list[0] === 'number' ? Array.from({ length: list.length / 6 }, (_, i) => list.slice(i * 6, i * 6 + 6)) : list
      for (const [x, , z, , scale = 1] of rows) trees.push({ x, z, tall: kind.height * scale, wide: kind.crownRadius * scale, trunk: kind.trunkRadius * scale })
    }
  }
  return trees
}

export const buildCeiling = async (island, { trees = true, least = 200 } = {}) => {
  const { physics, ground } = island
  physics.world.forEachCollider((collider) => collider.setEnabled(true))
  physics.world.timestep = 1e-6
  physics.world.step()
  const top = new Float32Array(N * N)
  const ray = new physics.R.Ray({ x: 0, y: 260, z: 0 }, { x: 0, y: -1, z: 0 })
  let solid = 0
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = i - HALF
      const z = j - HALF
      let y = ground.height(x, z)
      if (Math.hypot(x, z) > least) {
        ray.origin.x = x + 0.01
        ray.origin.z = z + 0.01
        const hit = physics.world.castRay(ray, 300, true, undefined, (0x0100 << 16) | 0x0202)
        if (hit) {
          const up = 260 - hit.timeOfImpact
          if (up > y + 0.05) {
            y = up
            solid++
          }
        }
      }
      top[j * N + i] = y
    }
  const bare = top.slice()
  if (trees)
    for (const { x, z, tall, wide } of readTrees()) {
      const high = ground.height(x, z) + tall
      const reach = Math.max(1.5, wide)
      for (let j = Math.max(0, Math.floor(z + HALF - reach)); j <= Math.min(N - 1, z + HALF + reach); j++)
        for (let i = Math.max(0, Math.floor(x + HALF - reach)); i <= Math.min(N - 1, x + HALF + reach); i++) {
          if (Math.hypot(i - HALF - x, j - HALF - z) > reach + 0.7) continue
          top[j * N + i] = Math.max(top[j * N + i], high)
        }
    }
  return { top, bare, solid }
}

if (process.argv[1]?.endsWith('balao.ceiling.mjs')) {
  const start = performance.now()
  const island = await createIsland()
  const { top, bare, solid } = await buildCeiling(island)
  writeFileSync(new URL('notes/balao/top.f32', root), new Uint8Array(top.buffer))
  writeFileSync(new URL('notes/balao/bare.f32', root), new Uint8Array(bare.buffer))
  console.log('celulas com solido', solid, 'em', ((performance.now() - start) / 1000).toFixed(1), 's', Math.round(process.memoryUsage().rss / 1e6), 'MB')
}
