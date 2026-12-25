import * as THREE from 'three/webgpu'
import type { Biome } from '../../biomes/biome'
import type { Part } from '../../biomes/instances'
import { SPECS } from '../../core/materials'
import { BRIGHT, Field, MATTERS, type Ask, type Matter, type Seat } from './field'

export type Rest = () => Promise<void> | null

interface Raw {
  array: ArrayLike<number>
  stride: number
  offset: number
  unit: number
}

const UNITS = new Map<Function, number>([[Int16Array, 1 / 32767], [Uint16Array, 1 / 65535], [Int8Array, 1 / 127], [Uint8Array, 1 / 255]])
const MATTER: Record<string, Matter> = { wood: 'wood', stone: 'stone', asphalt: 'stone', metal: 'metal' }
const HEAVY = 24000
const PALE = new Set(['planks_white', 'paint_white', 'matte_white', 'plaster_white', 'plaster_warm', 'cloth_white', 'canvas', 'planks_yellow', 'paint_yellow', 'snow_fresh', 'snow_packed'])

const rawOf = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Raw => {
  const mixed = attribute as THREE.InterleavedBufferAttribute
  const array = mixed.isInterleavedBufferAttribute ? mixed.data.array : (attribute as THREE.BufferAttribute).array
  return {
    array,
    stride: mixed.isInterleavedBufferAttribute ? mixed.data.stride : attribute.itemSize,
    offset: mixed.isInterleavedBufferAttribute ? mixed.offset : 0,
    unit: attribute.normalized ? (UNITS.get(array.constructor) ?? 1) : 1
  }
}

const box = new THREE.Box3()
const whole = new THREE.Box3()
const inverse = new THREE.Matrix4()
const place = new THREE.Matrix4()
const world = new Float32Array(9)
const shades = new Float32Array(12)

function scan(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, fields: Field[], matter: number, baked: boolean) {
  const position = rawOf(geometry.attributes.position as THREE.BufferAttribute)
  const paint = geometry.attributes.color ? rawOf(geometry.attributes.color as THREE.BufferAttribute) : null
  const fourth = geometry.attributes.color?.itemSize === 4
  const index = geometry.index?.array
  const count = index ? index.length : geometry.attributes.position.count
  const { array, stride, offset, unit } = position
  place.copy(matrix).multiply(inverse.makeScale(unit, unit, unit))
  inverse.copy(place).invert()
  const m = place.elements
  const bounds = fields.map((field) => {
    box.min.fromArray(field.low)
    box.max.fromArray(field.high)
    return box.applyMatrix4(inverse).clone()
  })
  whole.makeEmpty()
  for (const each of bounds) whole.union(each)
  const { min, max } = whole
  for (let i = 0; i + 2 < count; i += 3) {
    const a = (index ? index[i] : i) * stride + offset
    const b = (index ? index[i + 1] : i + 1) * stride + offset
    const c = (index ? index[i + 2] : i + 2) * stride + offset
    const ax = array[a]
    const bx = array[b]
    const cx = array[c]
    if ((ax < min.x && bx < min.x && cx < min.x) || (ax > max.x && bx > max.x && cx > max.x)) continue
    const az = array[a + 2]
    const bz = array[b + 2]
    const cz = array[c + 2]
    if ((az < min.z && bz < min.z && cz < min.z) || (az > max.z && bz > max.z && cz > max.z)) continue
    const ay = array[a + 1]
    const by = array[b + 1]
    const cy = array[c + 1]
    if ((ay < min.y && by < min.y && cy < min.y) || (ay > max.y && by > max.y && cy > max.y)) continue
    let ready = false
    for (let k = 0; k < fields.length; k++) {
      const { min: low, max: high } = bounds[k]
      if ((ax < low.x && bx < low.x && cx < low.x) || (ax > high.x && bx > high.x && cx > high.x)) continue
      if ((az < low.z && bz < low.z && cz < low.z) || (az > high.z && bz > high.z && cz > high.z)) continue
      if ((ay < low.y && by < low.y && cy < low.y) || (ay > high.y && by > high.y && cy > high.y)) continue
      if (!ready) {
        ready = true
        for (let j = 0; j < 3; j++) {
          const x = j === 0 ? ax : j === 1 ? bx : cx
          const y = j === 0 ? ay : j === 1 ? by : cy
          const z = j === 0 ? az : j === 1 ? bz : cz
          world[j * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]
          world[j * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
          world[j * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
          if (!paint) continue
          const from = (index ? index[i + j] : i + j) * paint.stride + paint.offset
          for (let k = 0; k < 3; k++) shades[j * 4 + k] = paint.array[from + k] * paint.unit
          shades[j * 4 + 3] = fourth ? paint.array[from + 3] * paint.unit : 1
        }
      }
      fields[k].add(world, paint ? shades : null, matter, baked)
    }
  }
}

const matterOf = (name: string) => MATTERS.indexOf(MATTER[SPECS[name]?.surface ?? ''] ?? 'plain') + (PALE.has(name) ? BRIGHT : 0)
const solid = (material: THREE.Material) => SPECS[material.name]?.kind !== 'glass'

function near(bounds: THREE.Box3, fields: Field[]) {
  return fields.filter((field) => {
    box.min.fromArray(field.low)
    box.max.fromArray(field.high)
    return box.intersectsBox(bounds)
  })
}

export async function survey(biome: Biome, asks: Ask[], rest: Rest): Promise<Seat[]> {
  const fields = asks.map((ask) => new Field(ask))
  if (!fields.length) return []
  const bounds = new THREE.Box3()
  for (const child of biome.group.children) {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || !solid(mesh.material as THREE.Material)) continue
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const touched = near(bounds.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrix), fields)
    if (!touched.length) continue
    const material = mesh.material as THREE.Material
    scan(mesh.geometry, mesh.matrix, touched, matterOf(material.name), !!material.userData.baked)
    const pause = rest()
    if (pause) await pause
  }
  const moving = new Set(biome.data.movers.flatMap((mover) => mover.protos))
  const pose = new THREE.Matrix4()
  const spin = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  for (const [name, rows] of Object.entries(biome.data.instances)) {
    const parts: Part[] | undefined = biome.protos.get(name)
    if (!parts || moving.has(name)) continue
    for (const part of parts) {
      const { geometry } = part
      if (!solid(part.material) || (geometry.index?.count ?? 0) > HEAVY * 3) continue
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      for (const [x, y, z, yaw, scale] of rows) {
        pose.compose(new THREE.Vector3(x, y, z), spin.setFromAxisAngle(up, yaw), new THREE.Vector3().setScalar(scale))
        if (part.local) pose.multiply(part.local)
        const touched = near(bounds.copy(geometry.boundingBox!).applyMatrix4(pose), fields)
        if (touched.length) scan(geometry, pose, touched, matterOf(part.material.name), false)
      }
    }
    const pause = rest()
    if (pause) await pause
  }
  return fields.map((field) => field.settle())
}

export function surveyPieces(pieces: { geometry: THREE.BufferGeometry; material: THREE.Material }[], asks: Ask[]): Seat[] {
  const fields = asks.map((ask) => new Field(ask))
  const still = new THREE.Matrix4()
  for (const { geometry, material } of pieces) if (solid(material)) scan(geometry, still, fields, matterOf(material.name), false)
  return fields.map((field) => field.settle())
}
