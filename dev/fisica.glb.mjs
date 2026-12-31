import { readFileSync } from 'node:fs'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { filesOf } from '../src/biomes/near.ts'

const root = new URL('../', import.meta.url)
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const LIMIT = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5126: 1 }
const HERE = [[0, 0, 0, 0, 1]]

await MeshoptDecoder.ready

export const read = (path) => readFileSync(new URL(path, root))
export const regionOf = (region) => JSON.parse(read(`public/assets/biomes/${region}.json`).toString())

export const piecesOf = (region) => filesOf(region, regionOf(region).near).map((name) => read(`public/assets/biomes/${name}.glb`))

export const open = (file) => {
  const size = file.readUInt32LE(12)
  const gltf = JSON.parse(file.subarray(20, 20 + size).toString())
  const bin = file.subarray(28 + size)
  const views = new Map()
  const view = (index) => {
    if (views.has(index)) return views.get(index)
    const { byteOffset = 0, byteLength, byteStride, extensions } = gltf.bufferViews[index]
    const packed = extensions?.EXT_meshopt_compression
    const out = packed ? { bytes: new Uint8Array(packed.count * packed.byteStride), stride: packed.byteStride } : { bytes: new Uint8Array(bin.subarray(byteOffset, byteOffset + byteLength)), stride: byteStride }
    if (packed) MeshoptDecoder.decodeGltfBuffer(out.bytes, packed.count, packed.byteStride, new Uint8Array(bin.subarray(packed.byteOffset ?? 0, (packed.byteOffset ?? 0) + packed.byteLength)), packed.mode, packed.filter)
    views.set(index, out)
    return out
  }
  const accessor = (index) => {
    const { bufferView, componentType, type, count, normalized, byteOffset = 0 } = gltf.accessors[index]
    const { bytes, stride } = view(bufferView)
    const Type = TYPES[componentType]
    const each = Type.BYTES_PER_ELEMENT
    const step = (stride ?? (type === 'SCALAR' ? 1 : 3) * each) / each
    const values = new Type(bytes.buffer, bytes.byteOffset + byteOffset, Math.floor((bytes.byteLength - byteOffset) / each))
    const unit = normalized ? LIMIT[componentType] : 1
    return { count, get: (i, k) => values[i * step + k] / unit }
  }
  return { gltf, accessor }
}

const sweep = ({ gltf, accessor, nodes }, instances, takes, each) => {
  const corners = new Float64Array(9)
  for (const node of nodes) {
    const [kind, name, material = ''] = node.name?.split('/') ?? []
    if (node.mesh === undefined || (kind !== 'static' && kind !== 'proto')) continue
    const stands = kind === 'proto' ? (instances[name] ?? []) : HERE
    if (!stands.length) continue
    const tag = takes(kind, name, material)
    if (tag === null) continue
    for (const primitive of gltf.meshes[node.mesh].primitives) {
      const position = accessor(primitive.attributes.POSITION)
      const index = accessor(primitive.indices)
      const points = new Float32Array(position.count * 3)
      for (let i = 0; i < position.count; i++) for (let k = 0; k < 3; k++) points[i * 3 + k] = position.get(i, k) * (node.scale?.[k] ?? 1) + (node.translation?.[k] ?? 0)
      for (const [x, y, z, yaw = 0, size = 1] of stands) {
        const c = Math.cos(yaw) * size
        const s = Math.sin(yaw) * size
        for (let i = 0; i < index.count; i += 3) {
          for (let k = 0; k < 3; k++) {
            const at = index.get(i + k, 0) * 3
            corners[k * 3] = x + points[at] * c + points[at + 2] * s
            corners[k * 3 + 1] = y + points[at + 1] * size
            corners[k * 3 + 2] = z - points[at] * s + points[at + 2] * c
          }
          each(corners, tag)
        }
      }
    }
  }
}

export const triangles = (region, instances, takes, each) => {
  const met = new Set()
  for (const { gltf, accessor } of piecesOf(region).map(open)) {
    const fresh = gltf.nodes.filter(({ name }) => !met.has(name) && met.add(name))
    sweep({ gltf, accessor, nodes: fresh }, instances, takes, each)
  }
}
