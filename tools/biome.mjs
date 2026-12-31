import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'))
if (!names.length) {
  console.error('uso: node tools/biome.mjs <nome> [outro]')
  process.exit(2)
}
const out = path.join(root, 'public/assets/biomes')
fs.mkdirSync(out, { recursive: true })
for (const name of names) {
  const source = path.join(root, 'blender/out/biomes', name)
  const done = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(root, 'tools/pack.mjs'), `${source}.glb`, path.join(out, `${name}.glb`), '--keep-names', '--level', 'high', '--tiles'], { stdio: 'inherit' })
  if (done.status) process.exit(done.status)
  const data = JSON.parse(fs.readFileSync(`${source}.json`, 'utf8'))
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(data))
  console.log(`[bioma] ${name}.json ${Math.round(fs.statSync(`${source}.json`).size / 1024)} KB`)
}
const index = path.join(out, 'index.json')
const known = fs.readdirSync(out).filter((file) => file.endsWith('.json') && file !== 'index.json').map((file) => file.slice(0, -5)).sort()
const order = fs.existsSync(index) ? JSON.parse(fs.readFileSync(index, 'utf8')).filter((id) => known.includes(id)) : []
fs.writeFileSync(index, JSON.stringify([...order, ...known.filter((id) => !order.includes(id))]))
const cut = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(root, 'tools/near.mjs'), ...names], { stdio: 'inherit' })
if (cut.status) process.exit(cut.status)
execFileSync('python', [path.join(root, 'tools/lightmap.py'), ...names], { stdio: 'inherit' })
