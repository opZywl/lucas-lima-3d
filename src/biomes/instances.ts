import * as THREE from 'three/webgpu'

export interface Placement {
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  tint: number
}

export interface Part {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  shadow: boolean
  local?: THREE.Matrix4
}

const UP = new THREE.Vector3(0, 1, 0)

export function instanceChunks(name: string, parts: Part[], placements: Placement[], cell: number, reach: number | null) {
  const cells = new Map<string, Placement[]>()
  for (const placement of placements) {
    const key = cell ? `${Math.floor(placement.x / cell)}_${Math.floor(placement.z / cell)}` : 'all'
    const list = cells.get(key)
    if (list) list.push(placement)
    else cells.set(key, [placement])
  }
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const tint = new THREE.Color()
  const meshes: THREE.InstancedMesh[] = []
  for (const [key, list] of cells) {
    for (const part of parts) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, list.length)
      const tinted = list.some((p) => p.tint !== 1)
      list.forEach((p, i) => {
        matrix.compose(position.set(p.x, p.y, p.z), rotation.setFromAxisAngle(UP, p.yaw), scale.setScalar(p.scale))
        if (part.local) matrix.multiply(part.local)
        mesh.setMatrixAt(i, matrix)
        if (tinted) mesh.setColorAt(i, tint.setScalar(p.tint))
      })
      mesh.name = `${name}/${key}`
      mesh.castShadow = part.shadow
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      mesh.computeBoundingSphere()
      mesh.userData.reach = reach
      meshes.push(mesh)
    }
  }
  return meshes
}

export function partsOf(root: THREE.Object3D, shadow = true): Part[] {
  const parts: Part[] = []
  root.updateWorldMatrix(true, true)
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert()
  root.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    const local = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)
    parts.push({ geometry: mesh.geometry, material: mesh.material as THREE.Material, shadow, local })
  })
  return parts
}
