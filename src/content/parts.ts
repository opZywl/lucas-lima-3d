import * as THREE from 'three/webgpu'
import type { Part } from '../biomes/instances'

export interface Piece {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  shadow: boolean
}

const IDENTITY = new THREE.Matrix4()
const made = new WeakMap<THREE.BufferGeometry, { key: string; geometry: THREE.BufferGeometry }[]>()

function moved(source: THREE.BufferGeometry, local: THREE.Matrix4) {
  const key = local.elements.map((value) => value.toFixed(6)).join()
  const known = made.get(source)?.find((entry) => entry.key === key)
  if (known) return known.geometry
  const geometry = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const three = name === 'position' || name === 'normal'
    if (!three && name !== 'tangent') {
      geometry.setAttribute(name, attribute)
      continue
    }
    const size = three ? 3 : 4
    const values = new Float32Array(attribute.count * size)
    for (let i = 0; i < attribute.count; i++) for (let k = 0; k < size; k++) values[i * size + k] = attribute.getComponent(i, k)
    const copy = new THREE.BufferAttribute(values, size)
    if (name === 'position') copy.applyMatrix4(local)
    else copy.transformDirection(local)
    geometry.setAttribute(name, copy)
  }
  geometry.setIndex(source.index)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const list = made.get(source) ?? []
  list.push({ key, geometry })
  made.set(source, list)
  return geometry
}

export const settlePart = (part: Part): Piece => {
  const still = !part.local || part.local.elements.every((value, i) => Math.abs(value - IDENTITY.elements[i]) < 1e-6)
  if (still && !part.geometry.boundingSphere) part.geometry.computeBoundingSphere()
  return { geometry: still ? part.geometry : moved(part.geometry, part.local!), material: part.material, shadow: part.shadow }
}

export interface Extent {
  low: THREE.Vector3
  high: THREE.Vector3
  radius: number
}

export function extentOf(pieces: Piece[]): Extent {
  const box = new THREE.Box3()
  for (const { geometry } of pieces) {
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    box.union(geometry.boundingBox!)
  }
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.1, -0.1, -0.1), new THREE.Vector3(0.1, 0.1, 0.1))
  const far = new THREE.Vector3(Math.max(-box.min.x, box.max.x), Math.max(-box.min.y, box.max.y), Math.max(-box.min.z, box.max.z))
  return { low: box.min, high: box.max, radius: far.length() }
}
