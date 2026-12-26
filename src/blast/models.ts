import * as THREE from 'three/webgpu'
import type { Assets } from '../core/assets'

export interface Model {
  name: string
  geometry: THREE.BufferGeometry
  extras: Record<string, any>
  map: THREE.Texture | null
}

const point = new THREE.Vector3()
const turn = new THREE.Matrix3()

const settled = (mesh: THREE.Mesh) => {
  mesh.updateWorldMatrix(true, false)
  turn.getNormalMatrix(mesh.matrixWorld)
  const { attributes, index } = mesh.geometry
  const { position, normal, color, uv } = attributes
  const count = position.count
  const points = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const tones = new Uint8Array(count * 4)
  const wick = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(points, i * 3)
    point.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(normals, i * 3)
    for (let k = 0; k < 4; k++) tones[i * 4 + k] = Math.round((color ? color.getComponent(i, k) : 1) * 255)
    if (uv) {
      wick[i * 2] = uv.getX(i)
      wick[i * 2 + 1] = uv.getY(i)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(tones, 4, true))
  geometry.setAttribute('uv', new THREE.BufferAttribute(wick, 2))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

export async function loadModels(assets: Assets, path: string): Promise<Map<string, Model>> {
  const { scene } = await assets.gltf(path)
  const out = new Map<string, Model>()
  scene.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    const holder = Object.keys(mesh.userData).length ? mesh : (mesh.parent ?? mesh)
    out.set(mesh.name, { name: mesh.name, geometry: settled(mesh), extras: { ...holder.userData, ...mesh.userData }, map: (mesh.material as THREE.MeshStandardMaterial).map ?? null })
  })
  return out
}
