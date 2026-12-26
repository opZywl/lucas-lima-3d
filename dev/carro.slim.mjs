import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { MeshoptSimplifier } from 'meshoptimizer'
import { BUDGET, FAR } from './carro.budget.mjs'

const root = fileURLToPath(new URL('../blender/out/toy/', import.meta.url))
const EASE = 3
const BENT = {
  whip: { axis: 1, from: 1.47, long: 0.37 },
  flag: { axis: 2, from: 1.46, long: 0.175 },
  cargo_lucas_pennant: { axis: 2, from: 0.32, long: 0.25 },
  cargo_lucas_mark: { axis: 2, from: 0.32, long: 0.25 }
}

export const read = (file) => {
  const raw = fs.readFileSync(file)
  const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)
  const [vertices, triangles] = new Uint32Array(data, 0, 2)
  let at = 8
  const take = (Type, count) => {
    const part = new Type(data, at, count)
    at += count * 4
    return part
  }
  return { position: take(Float32Array, vertices * 3), normal: take(Float32Array, vertices * 3), ao: take(Float32Array, vertices), index: take(Uint32Array, triangles * 3) }
}

const write = (file, { position, normal, ao, index }) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const head = new Uint32Array([position.length / 3, index.length / 3])
  fs.writeFileSync(file, Buffer.concat([head, position, normal, ao, index].map((part) => Buffer.from(part.buffer, part.byteOffset, part.byteLength))))
}

const compact = (mesh, index) => {
  const map = new Int32Array(mesh.position.length / 3).fill(-1)
  const order = []
  const next = Uint32Array.from(index, (i) => (map[i] < 0 ? ((map[i] = order.length), order.push(i), map[i]) : map[i]))
  const pick = (source, size) => Float32Array.from({ length: order.length * size }, (_, k) => source[order[Math.floor(k / size)] * size + (k % size)])
  return { position: pick(mesh.position, 3), normal: pick(mesh.normal, 3), ao: pick(mesh.ao, 1), index: next }
}

const slim = (mesh, count, error, weights = [0.045, 0.02], bend) => {
  const total = mesh.position.length / 3
  const data = new Float32Array(total * 5)
  for (let i = 0; i < total; i++) {
    data.set(mesh.normal.subarray(i * 3, i * 3 + 3), i * 5)
    data[i * 5 + 3] = mesh.ao[i]
    data[i * 5 + 4] = bend ? ((mesh.position[i * 3 + bend.axis] - bend.from) / bend.long) ** 2 : 0
  }
  const [w, a] = weights
  const [index, reached] = MeshoptSimplifier.simplifyWithAttributes(mesh.index, mesh.position, 3, data, 5, [w, w, w, a, bend ? 0.1 : 0], null, count * 3, error, ['ErrorAbsolute', 'Prune'])
  return [compact(mesh, index), reached]
}

async function run() {
  await MeshoptSimplifier.ready
  const list = (folder) => (fs.existsSync(path.join(root, folder)) ? fs.readdirSync(path.join(root, folder)).map((file) => file.replace('.bin', '')) : [])
  const clean = new Set(list('neat'))
  const rough = new Set(list('raw'))
  const names = [...new Set([...rough, ...clean])].sort()
  const only = process.argv[2]?.split(',')
  let near = 0
  let far = 0
  const rows = []
  for (const name of names) {
    if (only && !only.some((key) => name.startsWith(key))) continue
    const neat = clean.has(name) && read(path.join(root, 'neat', `${name}.bin`))
    const mesh = rough.has(name) ? read(path.join(root, 'raw', `${name}.bin`)) : neat
    const base = name.replace(/_[lr]$/, '')
    const [count, error = 0.006] = neat ? [neat.index.length / 3] : (BUDGET[name] ?? BUDGET[base] ?? [Math.max(60, Math.round(mesh.index.length / 60)), 0.006])
    const [lean] = neat ? [neat] : slim(mesh, count, error * EASE, undefined, BENT[name])
    write(path.join(root, 'slim', `${name}.bin`), lean)
    near += lean.index.length / 3
    const few = FAR[name] ?? FAR[base] ?? Math.max(8, Math.round(count * 0.14))
    if (few) {
      const [low] = slim(mesh, few, 0.2, [0.05, 0.02], BENT[name])
      write(path.join(root, 'far', `${name}.bin`), low)
      far += low.index.length / 3
    } else fs.rmSync(path.join(root, 'far', `${name}.bin`), { force: true })
    rows.push(`${name} ${mesh.index.length / 3}>${lean.index.length / 3}${lean.index.length / 3 > count * 1.05 ? `(${count})` : ''}`)
  }
  console.log(rows.join('  '))
  console.log('perto', near, 'longe', far)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run()
