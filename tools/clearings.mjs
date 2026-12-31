import { readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const EAST = ['mistico', 'vesper', 'trilhos', 'arcano']
const read = (name) => JSON.parse(readFileSync(new URL(name, root), 'utf8'))
const circles = EAST.flatMap((region) => read(`public/assets/biomes/${region}.json`).clear ?? [])
const free = (x, z) => circles.every(([cx, cz, reach]) => Math.hypot(x - cx, z - cz) >= reach)

const swept = (table, zAt) => {
  const gone = {}
  const left = Object.fromEntries(
    Object.entries(table).map(([name, rows]) => {
      const kept = rows.filter((row) => free(row[0], row[zAt]))
      if (kept.length < rows.length) gone[name] = rows.length - kept.length
      return [name, kept]
    })
  )
  return { left, gone }
}

const pack = read('public/assets/biomes/caminhos.json')
const planted = swept(pack.plants, 2)
const source = swept(read('blender/caminhos_green.json'), 1)
console.log('pacote', planted.gone, 'fonte', source.gone)
if (!process.argv.includes('--dry')) {
  writeFileSync(new URL('public/assets/biomes/caminhos.json', root), JSON.stringify({ ...pack, plants: planted.left }))
  writeFileSync(new URL('blender/caminhos_green.json', root), JSON.stringify(source.left))
}
