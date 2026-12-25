import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const table = JSON.parse(fs.readFileSync(path.join(root, 'shared/materials.json'), 'utf8'))
const specs = table.materials ?? table

function texturesOf(file) {
  const bytes = fs.readFileSync(file)
  const { nodes = [] } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'))
  const names = new Set(nodes.map((node) => node.extras?.name ?? node.name ?? '').filter((name) => /^(static|proto)\//.test(name)).map((name) => name.split('/')[2]))
  const sets = new Set([...names].map((name) => specs[name]?.tex).filter(Boolean))
  return [...sets].sort().flatMap((id) => ['c', 'n', 'a'].map((part) => `tex/${id}_${part}.ktx2`))
}

const names = process.argv.slice(2).filter((a) => !a.startsWith('--'))
if (!names.length) {
  console.error('uso: node tools/biome.mjs <nome> [outro]')
  process.exit(2)
}
const out = path.join(root, 'public/assets/biomes')
fs.mkdirSync(out, { recursive: true })
for (const name of names) {
  const source = path.join(root, 'blender/out/biomes', name)
  const done = spawnSync(process.execPath, [path.join(root, 'tools/pack.mjs'), `${source}.glb`, path.join(out, `${name}.glb`), '--keep-names'], { stdio: 'inherit' })
  if (done.status) process.exit(done.status)
  const data = JSON.parse(fs.readFileSync(`${source}.json`, 'utf8'))
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ ...data, textures: texturesOf(path.join(out, `${name}.glb`)) }))
  console.log(`[bioma] ${name}.json ${Math.round(fs.statSync(`${source}.json`).size / 1024)} KB`)
}
const known = fs.readdirSync(out).filter((file) => file.endsWith('.json') && !['index.json', 'teste.json', 'amostra.json'].includes(file)).map((file) => file.slice(0, -5))
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(known.sort()))
execFileSync('python', [path.join(root, 'tools/lightmap.py'), ...names], { stdio: 'inherit' })
