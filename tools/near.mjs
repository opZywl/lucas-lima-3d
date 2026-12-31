import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { filesOf, ringOf, ringOfCell } from '../src/biomes/near.ts'

const ARMS = { caminhos: [['-1_0', '0_-1', '0_1', '1_0'], ['-2_0', '0_-2', '0_2', '2_0']] }
const FOLDER = path.resolve(import.meta.dirname, '../public/assets/biomes')

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

export const ringsOf = ({ instances, movers, bodies = {}, near }) => {
  const always = new Set([...movers.flatMap(({ protos }) => protos), ...Object.keys(bodies)])
  return (name) => {
    const [kind, key] = name.split('/')
    if (kind === 'static') return new Set([ringOfCell(near, key)])
    const rings = new Set((instances[key] ?? []).map(([x, , z]) => ringOf(near, x, z)))
    return always.has(key) || !rings.size ? rings.add(near.length) : rings
  }
}

const cut = async (bytes, keep) => {
  const doc = (await io.readBinary(bytes)).setLogger(new Logger(Logger.Verbosity.WARN))
  for (const node of doc.getRoot().listNodes()) {
    if (keep(node.getName())) continue
    node.getMesh()?.dispose()
    node.dispose()
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
  return io.writeBinary(doc)
}

export async function divide(id, folder = FOLDER) {
  const near = ARMS[id]
  if (!near) return
  const sheet = path.join(folder, `${id}.json`)
  const data = JSON.parse(fs.readFileSync(sheet, 'utf8'))
  if (data.near) return console.log(`[perto] ${id} ja esta dividido`)
  const whole = new Uint8Array(fs.readFileSync(path.join(folder, `${id}.glb`)))
  const rings = ringsOf({ ...data, near })
  const pieces = []
  for (const [i, file] of filesOf(id, near).entries()) pieces.push([file, await cut(whole, (name) => rings(name).has(i))])
  for (const [file, bytes] of pieces) fs.writeFileSync(path.join(folder, `${file}.glb`), bytes)
  fs.writeFileSync(sheet, JSON.stringify({ ...data, near }))
  console.log(`[perto] ${id} ${Math.round(whole.length / 1024)} KB -> ${pieces.map(([file, { length }]) => `${file} ${Math.round(length / 1024)} KB`).join(', ')}`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) for (const id of process.argv.slice(2)) await divide(id)
