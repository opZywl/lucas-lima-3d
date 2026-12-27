import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three/webgpu'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rest } from '../core/rest.ts'
import type { StaticSpec } from '../physics/shapes.ts'
import type { Plan } from './plan.ts'

type Run = [number, number]

interface MeshHead {
  kind: 'giant' | 'hall' | 'water'
  stride: number
  vertices: number
  indices: number
  ranges: Record<string, Run>
  bytes: [number, number]
}

interface Head {
  span: number
  meshes: Record<string, MeshHead>
  meta?: Plan
  solids?: Record<string, { table: [number, number, number, number, number][]; sizes: Run }>
}

export interface Cut {
  geometry: BufferGeometry
  ranges: Record<string, Run>
}

export interface Crate {
  meta: Plan
  meshes: Record<string, Cut>
  solids: Record<string, StaticSpec[]>
}

const SURFACES = ['stone', 'wood', 'metal'] as const
const LAYOUT = {
  giant: [
    ['position', Int16Array, 4, 0],
    ['normal', Int8Array, 4, 8],
    ['color', Uint8Array, 4, 12],
    ['glow', Uint8Array, 4, 16]
  ],
  hall: [
    ['position', Int16Array, 4, 0],
    ['normal', Int8Array, 4, 8],
    ['color', Uint8Array, 4, 12],
    ['glow', Uint8Array, 4, 16]
  ],
  water: [
    ['position', Int16Array, 4, 0],
    ['flow', Int16Array, 4, 8]
  ]
} as const

async function inflate(bytes: ArrayBuffer): Promise<Uint8Array> {
  const raw = new Uint8Array(bytes)
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const padded = (n: number) => n + ((4 - (n % 4)) % 4)
const breathe = async () => {
  const pause = rest()
  if (pause) await pause
}

async function shape(head: MeshHead, vertices: Uint8Array, indices: Uint8Array): Promise<BufferGeometry> {
  const { stride, kind } = head
  const packed = new Uint8Array(head.vertices * stride)
  MeshoptDecoder.decodeVertexBuffer(packed, head.vertices, stride, vertices)
  await breathe()
  const index = new Uint32Array(head.indices)
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), head.indices, 4, indices)
  await breathe()
  const geometry = new BufferGeometry()
  const words = new Uint32Array(packed.buffer)
  const step = stride / 4
  for (const [name, Kind, size, from] of LAYOUT[kind]) {
    const wide = (Kind.BYTES_PER_ELEMENT * size) / 4
    const out = new Uint32Array(head.vertices * wide)
    const first = from / 4
    for (let i = 0; i < head.vertices; i++) for (let k = 0; k < wide; k++) out[i * wide + k] = words[i * step + first + k]
    geometry.setAttribute(name, new BufferAttribute(new Kind(out.buffer), size, true))
    await breathe()
  }
  geometry.setIndex(new BufferAttribute(index, 1))
  return geometry
}

function solidsOf(table: [number, number, number, number, number][], points: Int16Array, indices: Uint16Array, x: number, y: number, z: number): StaticSpec[] {
  let p = 0
  let q = 0
  return table.map(([mesh, surface, slender, count, faces]) => {
    const spots = new Float32Array(count)
    for (let i = 0; i < count; i += 3) {
      spots[i] = points[p + i] / 100 + x
      spots[i + 1] = points[p + i + 1] / 100 + y
      spots[i + 2] = points[p + i + 2] / 100 + z
    }
    const spec: StaticSpec = { shape: mesh ? 'mesh' : 'hull', surface: SURFACES[surface], points: spots }
    if (slender) spec.slender = true
    if (mesh) spec.indices = Uint32Array.from(indices.subarray(q, q + faces))
    p += count
    q += faces
    return spec
  })
}

export async function openCrate(bytes: ArrayBuffer, centre: { x: number; y: number; z: number }): Promise<Crate> {
  await MeshoptDecoder.ready
  const raw = await inflate(bytes)
  await breathe()
  const long = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + long))) as Head
  let at = 4 + padded(long)
  const take = (count: number) => {
    const part = raw.subarray(at, at + count)
    at += padded(count)
    return part
  }
  const meshes: Crate['meshes'] = {}
  for (const [name, mesh] of Object.entries(head.meshes)) {
    const vertices = take(mesh.bytes[0])
    const indices = take(mesh.bytes[1])
    const geometry = await shape(mesh, vertices, indices)
    geometry.boundingBox = new Box3(new Vector3(-90, -8, -90), new Vector3(100, 140, 90))
    geometry.boundingSphere = new Sphere(new Vector3(0, 45, 0), 125)
    meshes[name] = { geometry, ranges: mesh.ranges }
  }
  const solids: Crate['solids'] = {}
  for (const [name, { table, sizes }] of Object.entries(head.solids ?? {})) {
    const points = new Int16Array(take(sizes[0] * 2).slice().buffer)
    const indices = new Uint16Array(take(sizes[1] * 2).slice().buffer)
    const free = name === 'head' || name === 'jaw'
    solids[name] = solidsOf(table, points, indices, free ? 0 : centre.x, free ? 0 : centre.y, free ? 0 : centre.z)
  }
  return { meta: head.meta as Plan, meshes, solids }
}
