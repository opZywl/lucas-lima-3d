import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { compactPrimitive, dedup, prune, weldPrimitive } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'

const root = fileURLToPath(new URL('..', import.meta.url))
const input = path.join(root, 'blender/out/car.glb')
const lean = path.join(root, 'blender/out/car_lean.glb')
const output = path.join(root, 'public/assets/car/car.glb')

const LAMPS = [-1, 1].map((side) => [
  [side * 0.585 - 0.127, 0.75, -1.965],
  [side * 0.585 + 0.127, 1.01, -1.82]
])
const FOGS = [-1, 1].map((side) => [
  [side * 0.7 - 0.04, 0.545, -2.02],
  [side * 0.7 + 0.04, 0.625, -1.94]
])
const BADGE = [
  [-0.085, 0.79, -1.95],
  [0.085, 0.965, -1.86]
]
const WORDMARK = [
  [-0.64, 0.7, 1.815],
  [-0.1, 0.985, 1.9]
]

const PLAN = {
  body_paint: { count: 10500, error: 0.0004 },
  body_trim: { count: 23600, error: 0.004, keep: [...LAMPS, ...FOGS, BADGE, WORDMARK] },
  body_cabin: { count: 5650, error: 0.004 },
  suspension_trim: { count: 2350, error: 0.006 },
  calliper: { count: 390, error: 0.03 },
  steering_wheel_cabin: { count: 1160, error: 0.0012 },
  antenna_trim: { count: 190, error: 0.02 },
  wiper: { count: 330, error: 0.0012 },
  light_tail_mesh: { count: 640, error: 0.004 },
  light_blink: { count: 330, error: 0.004 },
  cargo_natal_cargo: { count: 3300, error: 0.006 },
  cargo_natal_bulb: { count: 900, error: 0.01 },
  cargo_praia_cargo: { count: 3400, error: 0.006 },
  cargo_serra_cargo: { count: 5400, error: 0.006 },
  lod1_black: { count: 1300, error: 0.03, loose: true },
  lod1_white: { count: 330, error: 0.02, loose: true },
  lod1_marks: { count: 520, error: 0.0008, loose: true },
  lod1_cabin: { count: 560, error: 0.08, loose: true },
  lod1_under: { count: 170, error: 0.1, loose: true },
  lod1_trim: { count: 1860, error: 0.05, loose: true, keep: [[[-0.62, 0.46, 1.86], [0.07, 0.66, 2.1]]] },
  lod1_glass: { count: 280, error: 0.03, loose: true }
}

const planOf = (name) => PLAN[name] ?? Object.entries(PLAN).find(([key]) => name.startsWith(key))?.[1]

const channels = (primitive, loose) => {
  const parts = [
    ['NORMAL', 3, loose ? 0.03 : 0.045],
    ['COLOR_0', 4, loose ? 0.015 : 0.01],
    ['_FINISH', 3, 0.05],
    ['TEXCOORD_0', 2, loose ? 0 : 0.6]
  ].filter(([name, , weight]) => weight && primitive.getAttribute(name))
  const total = primitive.getAttribute('POSITION').getCount()
  const stride = parts.reduce((sum, [, size]) => sum + size, 0)
  const data = new Float32Array(total * stride)
  const weights = []
  let offset = 0
  for (const [name, size, weight] of parts) {
    const attribute = primitive.getAttribute(name)
    const element = []
    for (let i = 0; i < total; i++) {
      attribute.getElement(i, element)
      for (let k = 0; k < size; k++) data[i * stride + offset + k] = element[k]
    }
    for (let k = 0; k < size; k++) weights.push(weight)
    offset += size
  }
  return { data, stride, weights }
}

const locked = (points, boxes) => {
  if (!boxes) return null
  const inside = (i) => boxes.some(([low, high]) => low.every((value, k) => points[i * 3 + k] >= value && points[i * 3 + k] <= high[k]))
  return Uint8Array.from({ length: points.length / 3 }, (_, i) => (inside(i) ? 1 : 0))
}

const count3 = (indices, fixed) => {
  let sum = 0
  for (let i = 0; i < indices.length; i += 3) sum += fixed[indices[i]] && fixed[indices[i + 1]] && fixed[indices[i + 2]]
  return sum
}

await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const document = await io.read(input)
const rows = []
for (const mesh of document.getRoot().listMeshes()) {
  const plan = planOf(mesh.getName())
  if (!plan) continue
  for (const primitive of mesh.listPrimitives()) {
    weldPrimitive(primitive)
    const position = primitive.getAttribute('POSITION')
    const points = Float32Array.from(position.getArray())
    const indices = Uint32Array.from(primitive.getIndices().getArray())
    const { data, stride, weights } = channels(primitive, plan.loose)
    const flags = plan.loose ? ['Prune', 'Permissive'] : ['PreserveFolds']
    const fixed = locked(points, plan.keep)
    const [next, error] = MeshoptSimplifier.simplifyWithAttributes(indices, points, 3, data, stride, weights, fixed, plan.count * 3, plan.error, flags)
    primitive.setIndices(document.createAccessor().setType('SCALAR').setArray(next).setBuffer(document.getRoot().listBuffers()[0]))
    compactPrimitive(primitive)
    rows.push(`${mesh.getName()} ${indices.length / 3} -> ${next.length / 3} (erro ${error.toFixed(5)} de ${plan.error})${fixed ? ` presos ${count3(indices, fixed)}` : ''}`)
  }
}
await document.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }))
await io.write(lean, document)

const count = (test) => {
  let sum = 0
  for (const node of document.getRoot().listNodes()) {
    if (!node.getMesh() || !test(node.getMesh().getName(), node.getParentNode()?.getName() ?? '')) continue
    for (const primitive of node.getMesh().listPrimitives()) sum += primitive.getIndices().getCount() / 3
  }
  return sum
}
console.log(rows.join('\n'))
console.log('carro lod0', count((mesh, parent) => !/^(cargo_|lod1_|contact)/.test(mesh)), 'natal', count((m) => m.startsWith('cargo_natal')), 'praia', count((m) => m.startsWith('cargo_praia')), 'serra', count((m) => m.startsWith('cargo_serra')))
console.log('carro lod1', count((m) => m.startsWith('lod1_')) + 4 * count((m) => m === 'lod1_wheel'))
fs.mkdirSync(path.dirname(output), { recursive: true })
execFileSync(process.execPath, [path.join(root, 'tools/pack.mjs'), lean, output, '--quality', '180', '--keep-normal-uastc'], { stdio: 'inherit', cwd: root })
