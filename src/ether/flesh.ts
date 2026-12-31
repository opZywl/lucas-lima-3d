import * as THREE from 'three/webgpu'
import type { Level } from './pack.ts'

export function flesh({ vertices, position, normal, skin, dye, coat, index }: Level) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 4, true))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
  geometry.setAttribute('skin', new THREE.BufferAttribute(skin, 4, true))
  geometry.setAttribute('dye', new THREE.BufferAttribute(dye, 4, true))
  geometry.setAttribute('coat', new THREE.BufferAttribute(coat, 4, true))
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4)
  geometry.userData.vertices = vertices
  return geometry
}

export function fixed<T extends THREE.Mesh>(mesh: T, name: string, home: THREE.Object3D) {
  mesh.name = name
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.castShadow = mesh.receiveShadow = false
  home.add(mesh)
  return mesh
}
