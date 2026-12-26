import * as THREE from 'three/webgpu'

export interface Part {
  geometry: THREE.BufferGeometry
  name: string
  shadow: boolean
  material: THREE.Material | null
  local?: THREE.Matrix4
}

export function partsOf(root: THREE.Object3D, known: (name: string) => boolean, shadow = true): Part[] {
  const parts: Part[] = []
  root.updateWorldMatrix(true, true)
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert()
  root.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as THREE.Material
    parts.push({ geometry: mesh.geometry, name: material.name, material: known(material.name) ? null : material, shadow, local: new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld) })
  })
  return parts
}
