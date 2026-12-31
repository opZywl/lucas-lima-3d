import './dragoes.hook.mjs'
import fs from 'node:fs'
import sharp from 'sharp'
const { layout, readHeights, REGIONS } = await import('./fisica.island.ts')
const { bodiesOf } = await import('../src/physics/solids.ts')
const { forest } = await import('../src/gloam/forest.ts')

export const read = (name) => fs.readFileSync(new URL(`../public/assets/${name}`, import.meta.url))
export const assets = {
  json: async (name) => JSON.parse(read(name)),
  binary: async (name) => {
    const raw = read(name)
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
  }
}
export const ground = readHeights()
const made = JSON.parse(fs.readFileSync(new URL('../src/physics/solids.json', import.meta.url)))
export const packs = REGIONS.map((id) => JSON.parse(read(`biomes/${id}.json`)))
export const blocks = packs.flatMap((data) => bodiesOf(data, made))
export const arcano = packs.find(({ id }) => id === 'arcano')
const { species } = JSON.parse(fs.readFileSync(new URL('../shared/vegetation.json', import.meta.url)))
export const posts = []
const stand = (name, x, z, scale) => {
  const { kind, trunkRadius } = species[name] ?? {}
  if (kind === 'tree' && trunkRadius) posts.push([x, z, Math.max(0.12, trunkRadius * scale)])
}
const info = JSON.parse(read('terrain/plants.json'))
const bin = read('terrain/plants.bin')
let row = 0
for (const [name, count] of info.species) for (let i = 0; i < count; i++, row += 8) stand(name, (bin.readUInt16LE(row) / 65535 - 0.5) * info.size, (bin.readUInt16LE(row + 2) / 65535 - 0.5) * info.size, bin.readUInt8(row + 5) / 128)
for (const { plants = {} } of packs) for (const [name, list] of Object.entries(plants)) for (const [x, , z, , scale] of list.flat().length === list.length ? Array.from({ length: list.length / 6 }, (_, i) => list.slice(i * 6, i * 6 + 6)) : list) stand(name, x, z, scale)
export const woods = () => forest(layout, ground, arcano, blocks, posts)

if (process.argv[1]?.replaceAll('\\', '/').endsWith('dev/mata.mapa.mjs')) {
  const t = performance.now()
  const own = await woods()
  console.log('mata em', Math.round(performance.now() - t), 'ms')
  const { wild, trails, leaps, rocks, road } = own
  const K = 8
  const [x0, z0, x1, z1] = own.box
  const w = (x1 - x0) * K
  const h = (z1 - z0) * K
  const data = Buffer.alloc(w * h * 3)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) / K
      const z = z0 + (j + 0.5) / K
      const c = wild.clear[Math.floor(z - z0) * wild.nx + Math.floor(x - x0)]
      const r = wild.room(x, z)
      const o = (j * w + i) * 3
      const dark = (ground(x, z) - 24) / 34
      const tone = r <= 0 ? [30, 22, 18] : c < 0 ? [120, 70, 90] : r < 0.75 ? [90, 80, 60] : [60 + dark * 90, 110 + dark * 90, 90 + dark * 90]
      for (let k = 0; k < 3; k++) data[o + k] = Math.max(0, Math.min(255, tone[k]))
    }
  const X = (x) => ((x - x0) * K).toFixed(1)
  const Z = (z) => ((z - z0) * K).toFixed(1)
  const line = (list, tone, wide) => `<polyline fill="none" stroke="${tone}" stroke-width="${wide}" points="${list.map(([x, z]) => `${X(x)},${Z(z)}`).join(' ')}"/>`
  const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]])
  const svg = [
    line(layout.woods.concat([layout.woods[0]]), '#ffffff', 2),
    line(road.points.map(({ x, z }) => [x, z]), 'rgba(230,200,140,.55)', 4.6 * K),
    ...trails.map((trail) => line(pairs(trail.points), trail.side < 0 ? '#ff5fa0' : '#5fd0ff', 4)),
    ...leaps.map(({ left, right }) => line([[left.x, left.z], [right.x, right.z]], '#ffe14a', 5)),
    ...own.steps.map(({ x, z, side }) => `<circle cx="${X(x)}" cy="${Z(z)}" r="4" fill="${side > 0 ? '#0af' : '#f39'}"/>`),
    ...rocks.map(({ x, z, yaw }) => `<circle cx="${X(x)}" cy="${Z(z)}" r="16" fill="none" stroke="#b8f0ff" stroke-width="4"/>${line([[x, z], [x - Math.sin(yaw) * 5, z - Math.cos(yaw) * 5]], '#b8f0ff', 4)}`),
    ...own.marks.map(({ x, z }) => `<circle cx="${X(x)}" cy="${Z(z)}" r="6" fill="#fff"/>`)
  ].join('')
  const out = process.argv[2] ?? 'notes/mata/ver/mapa.png'
  await sharp(data, { raw: { width: w, height: h, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${svg}</svg>`) }]).png().toFile(out)
  console.log(out, posts.length, 'troncos', leaps.length, 'saltos', trails.map(({ side, from, to, length }) => `${side} ${from}-${to} ${Math.round(length)} m`), leaps.map(({ s }) => s).join(' '))
}
