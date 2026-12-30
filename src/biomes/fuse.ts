import * as THREE from 'three/webgpu'
import type { Rest } from '../core/rest'
import type { Bolt, Cut } from './grind.ts'
import { mill, wake } from './mill.ts'
import { FULL, RULE, notch, onRule } from './ruler.ts'
import { WORTH, type Roof } from './slice.ts'
import { TILE } from './tile.ts'

export interface Chunk {
  geometry: THREE.BufferGeometry
  matrix: THREE.Matrix4 | null
  row: number
  span: number
  baked: boolean
  wide?: boolean
  crisp?: boolean
}

export interface Shape {
  start: number
  count: number
  matrix: THREE.Matrix4
  center: THREE.Vector3
  arm: THREE.Vector3
  radius: number
  foot: number
  tail: boolean
  far?: Cut['far']
  roof?: Roof | null
}

export interface Fused {
  geometry: THREE.BufferGeometry
  shapes: Shape[]
  spans: number[]
}

export interface Raw {
  array: ArrayLike<number>
  stride: number
  offset: number
  unit: number
}

const UNITS = new Map<Function, number>([[Int16Array, 1 / FULL], [Uint16Array, 1 / 65535], [Int8Array, 1 / 127], [Uint8Array, 1 / 255]])
const BITE = 4096
const STILL = new THREE.Matrix4()
const box = new THREE.Box3()
const whole = new THREE.Box3()
const size = new THREE.Vector3()
const arm = new THREE.Vector3()
const place = new THREE.Matrix4()
const shrink = new THREE.Matrix4()
const lean = new THREE.Matrix3()

export const rawOf = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Raw => {
  const mixed = attribute as THREE.InterleavedBufferAttribute
  const array = mixed.isInterleavedBufferAttribute ? mixed.data.array : (attribute as THREE.BufferAttribute).array
  return {
    array,
    stride: mixed.isInterleavedBufferAttribute ? mixed.data.stride : attribute.itemSize,
    offset: mixed.isInterleavedBufferAttribute ? mixed.offset : 0,
    unit: attribute.normalized ? (UNITS.get(array.constructor) ?? 1) : 1
  }
}

export async function fuse(molds: Chunk[][], fine: boolean, rest: Rest = () => null): Promise<Fused> {
  let vertices = 0
  let corners = 0
  for (const mold of molds) {
    for (const { geometry } of mold) {
      const { count } = geometry.attributes.position
      vertices += count
      corners += geometry.index?.count ?? count
    }
  }
  const positions = fine ? new Float32Array(vertices * 3) : new Int16Array(vertices * 4)
  const normals = new Int8Array(vertices * 4)
  const marks = new Float32Array(vertices * 2)
  const paints = new Uint8Array(vertices * 4)
  const codes = new Uint8Array(vertices * 4)
  const index = new Uint32Array(corners)
  const step = fine ? 3 : 4
  const shapes: Shape[] = []
  const spans = [0]
  const bolts: Bolt[] = []
  const pieces: (Shape | { bolt: number; matrix: THREE.Matrix4; foot: number })[] = []
  if (!fine && molds.some(([one]) => one?.wide)) wake()
  const extent = fine ? new THREE.Box3() : new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1))
  let vertex = 0
  let corner = 0
  for (const mold of molds) {
    whole.makeEmpty()
    for (const { geometry, matrix } of mold) {
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      whole.union(box.copy(geometry.boundingBox!).applyMatrix4(matrix ?? STILL))
    }
    const center = new THREE.Vector3()
    const bare = whole.isEmpty()
    if (!bare) whole.getCenter(center)
    if (fine) extent.union(whole)
    else {
      whole.getSize(size)
      const rule = Math.max(RULE, notch(Math.max(size.x, size.y, size.z) / 2 + RULE))
      center.set(onRule(center.x, rule), onRule(center.y, rule), onRule(center.z, rule))
    }
    if (bare) arm.setScalar(0)
    else arm.set(Math.max(whole.max.x - center.x, center.x - whole.min.x), Math.max(whole.max.y - center.y, center.y - whole.min.y), Math.max(whole.max.z - center.z, center.z - whole.min.z))
    const half = bare ? 1 : notch(Math.max(arm.x, arm.y, arm.z) + 1e-5) * FULL
    const radius = arm.length()
    const foot = fine || bare ? 0 : center.y - whole.min.y
    const start = corner
    const first = vertex
    for (const { geometry, matrix, row, span, baked } of mold) {
      const { position, normal, uv, color } = geometry.attributes as Record<string, THREE.BufferAttribute>
      const { count } = position
      const p = rawOf(position)
      const n = normal && rawOf(normal)
      const t = uv && rawOf(uv)
      const c = color && rawOf(color)
      place.copy(matrix ?? STILL)
      if (!fine) place.premultiply(shrink.makeTranslation(-center.x, -center.y, -center.z)).premultiply(shrink.makeScale(FULL / half, FULL / half, FULL / half))
      const m = [...place.multiply(shrink.makeScale(p.unit, p.unit, p.unit)).elements]
      const e = [...lean.getNormalMatrix(matrix ?? STILL).elements]
      const tile = t && (t.array instanceof Int16Array && !uv.normalized ? 1 / TILE : t.unit / span)
      const full = c && c.unit * 255
      const four = c && color.itemSize === 4
      const low = row & 255
      const high = row >> 8
      const lit = baked ? 255 : 0
      for (let head = 0; head < count; head += BITE) {
        const end = Math.min(count, head + BITE)
        for (let i = head, from = p.offset + head * p.stride, to = (vertex + head) * step; i < end; i++, from += p.stride, to += step) {
          const x = p.array[from]
          const y = p.array[from + 1]
          const z = p.array[from + 2]
          const px = m[0] * x + m[4] * y + m[8] * z + m[12]
          const py = m[1] * x + m[5] * y + m[9] * z + m[13]
          const pz = m[2] * x + m[6] * y + m[10] * z + m[14]
          positions[to] = fine ? px : Math.round(px)
          positions[to + 1] = fine ? py : Math.round(py)
          positions[to + 2] = fine ? pz : Math.round(pz)
        }
        if (n)
          for (let i = head, from = n.offset + head * n.stride, to = (vertex + head) * 4; i < end; i++, from += n.stride, to += 4) {
            const x = n.array[from]
            const y = n.array[from + 1]
            const z = n.array[from + 2]
            const nx = e[0] * x + e[3] * y + e[6] * z
            const ny = e[1] * x + e[4] * y + e[7] * z
            const nz = e[2] * x + e[5] * y + e[8] * z
            const scale = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
            normals[to] = Math.round(nx * scale)
            normals[to + 1] = Math.round(ny * scale)
            normals[to + 2] = Math.round(nz * scale)
          }
        else for (let i = head, to = (vertex + head) * 4 + 1; i < end; i++, to += 4) normals[to] = 127
        if (t)
          for (let i = head, from = t.offset + head * t.stride, to = (vertex + head) * 2; i < end; i++, from += t.stride, to += 2) {
            marks[to] = t.array[from] * tile
            marks[to + 1] = t.array[from + 1] * tile
          }
        if (c)
          for (let i = head, from = c.offset + head * c.stride, to = (vertex + head) * 4; i < end; i++, from += c.stride, to += 4) {
            paints[to] = c.array[from] * full
            paints[to + 1] = c.array[from + 1] * full
            paints[to + 2] = c.array[from + 2] * full
            paints[to + 3] = four ? c.array[from + 3] * full : 255
          }
        else for (let i = head, to = (vertex + head) * 4 + 3; i < end; i++, to += 4) paints[to] = 255
        for (let i = head, to = (vertex + head) * 4; i < end; i++, to += 4) {
          codes[to] = low
          codes[to + 1] = high
          codes[to + 2] = lit
        }
        const pause = rest()
        if (pause) await pause
      }
      const own = geometry.index?.array
      const many = own?.length ?? count
      for (let i = 0; i < many; i++) index[corner++] = (own ? own[i] : i) + vertex
      vertex += count
      const pause = rest()
      if (pause) await pause
    }
    const matrix = fine ? new THREE.Matrix4() : new THREE.Matrix4().makeTranslation(center.x, center.y, center.z).scale(size.setScalar(half))
    if (!fine && mold[0]?.wide && corner - start > WORTH * 3) {
      const [middle, low, high] = [center, whole.min, whole.max].map(({ x, y, z }) => ({ x, y, z }))
      pieces.push({ bolt: bolts.push({ start, end: corner, first, last: vertex, unit: half / FULL, middle, low, high, crisp: !!mold[0].crisp }) - 1, matrix, foot })
    } else pieces.push({ start, count: corner - start, matrix, center, arm: arm.clone(), radius, foot, tail: false })
  }
  const own = { positions, normals, marks, paints, codes, index }
  const { cloth, cuts } = bolts.length ? await mill(own, step, bolts, rest) : { cloth: own, cuts: [] }
  for (const piece of pieces) {
    if ('bolt' in piece) cuts[piece.bolt].forEach((cut, i) => shapes.push({ ...cut, center: new THREE.Vector3(...cut.center), arm: new THREE.Vector3(...cut.arm), matrix: piece.matrix, foot: piece.foot, tail: i > 0 }))
    else shapes.push(piece)
    spans.push(shapes.length)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(cloth.positions, step, !fine))
  geometry.setAttribute('normal', new THREE.BufferAttribute(cloth.normals, 4, true))
  geometry.setAttribute('uv', new THREE.BufferAttribute(cloth.marks, 2))
  geometry.setAttribute('color', new THREE.BufferAttribute(cloth.paints, 4, true))
  geometry.setAttribute('matter', new THREE.BufferAttribute(cloth.codes, 4, true))
  geometry.setIndex(new THREE.BufferAttribute(cloth.index, 1))
  geometry.boundingBox = extent
  geometry.boundingSphere = extent.getBoundingSphere(new THREE.Sphere())
  return { geometry, shapes, spans }
}
