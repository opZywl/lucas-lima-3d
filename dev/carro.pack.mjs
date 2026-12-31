import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { reorder } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { read } from './carro.slim.mjs'

const UNIT = 1 / 8192
const root = fileURLToPath(new URL('..', import.meta.url))
const toy = path.join(root, 'blender/out/toy')
const output = path.join(root, 'public/assets/car/toy.glb')
const { parts, inks, places } = JSON.parse(fs.readFileSync(path.join(toy, 'parts.json'), 'utf8'))

const crateOf = ({ name, bone, ink }) => {
  if (ink === 'glass') return 'glass'
  if (['wheel', 'coil', 'axle'].includes(bone)) return 'wheel'
  if (name.startsWith('cargo_')) return name.split('_')[1]
  return 'body'
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const document = new Document()
const buffer = document.createBuffer()
const scene = document.createScene('car')
document.createExtension(KHRMeshQuantization).setRequired(true)
document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
scene.setExtras({ parts: parts.map(({ name, ink, bone }) => [name, inks.indexOf(ink), bone]), inks, places })

const count = {}
for (const level of ['slim', 'far']) {
  const crates = new Map()
  parts.forEach((part, id) => {
    const file = path.join(toy, level, `${part.name}.bin`)
    if (!fs.existsSync(file)) return
    const crate = `${level === 'far' ? 'far' : 'near'}_${crateOf(part)}`
    if (!crates.has(crate)) crates.set(crate, [])
    crates.get(crate).push([id, read(file)])
  })
  for (const [name, list] of crates) {
    const vertices = list.reduce((sum, [, mesh]) => sum + mesh.position.length / 3, 0)
    const corners = list.reduce((sum, [, mesh]) => sum + mesh.index.length, 0)
    const position = new Int16Array(vertices * 3)
    const normal = new Int8Array(vertices * 3)
    const mark = new Uint8Array(vertices * 2)
    const index = vertices > 65535 ? new Uint32Array(corners) : new Uint16Array(corners)
    let v = 0
    let c = 0
    for (const [id, mesh] of list) {
      const total = mesh.position.length / 3
      for (let i = 0; i < total * 3; i++) {
        position[v * 3 + i] = Math.round(mesh.position[i] / UNIT)
        normal[v * 3 + i] = Math.round(mesh.normal[i] * 127)
      }
      for (let i = 0; i < total; i++) mark.set([id, Math.round(Math.min(1, Math.max(0, mesh.ao[i])) * 255)], (v + i) * 2)
      for (let i = 0; i < mesh.index.length; i++) index[c + i] = mesh.index[i] + v
      v += total
      c += mesh.index.length
    }
    const accessor = (type, array, normalized = false) => document.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer)
    const primitive = document.createPrimitive().setIndices(accessor('SCALAR', index)).setAttribute('POSITION', accessor('VEC3', position)).setAttribute('NORMAL', accessor('VEC3', normal, true)).setAttribute('_MARK', accessor('VEC2', mark))
    scene.addChild(document.createNode(name).setScale([UNIT, UNIT, UNIT]).setMesh(document.createMesh(name).addPrimitive(primitive)))
    count[name] = corners / 3
  }
}
await document.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }))
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
fs.mkdirSync(path.dirname(output), { recursive: true })
await io.write(output, document)
const whole = (level, cargo) => {
  const { [`${level}_body`]: body, [`${level}_glass`]: glass = 0, [`${level}_${cargo}`]: load } = count
  return body + glass + load
}
console.log(JSON.stringify(count))
const cargos = [...new Set(parts.map(crateOf).filter((crate) => !['glass', 'wheel', 'body'].includes(crate)))]
console.log(`arquivo ${(fs.statSync(output).size / 1024).toFixed(0)} KB; sem rodas, com carga: perto ${Math.max(...cargos.map((id) => whole('near', id)))} longe ${Math.max(...cargos.map((id) => whole('far', id)))}`)
