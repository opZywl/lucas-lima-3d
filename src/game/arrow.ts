import * as THREE from 'three/webgpu'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

const PROFILE = [
  [0, 0],
  [0.09, 0.03],
  [0.6, 0.72],
  [0.65, 0.84],
  [0.57, 0.94],
  [0.3, 0.96],
  [0.3, 1.5],
  [0.23, 1.63],
  [0, 1.67]
]

const DART = [
  [0, 1.1],
  [0.86, 0.16],
  [0.38, 0.16],
  [0.38, -0.78],
  [-0.38, -0.78],
  [-0.38, 0.16],
  [-0.86, 0.16]
]

export const pointerGeometry = () =>
  toCreasedNormals(
    new THREE.LatheGeometry(
      PROFILE.map(([x, y]) => new THREE.Vector2(x, y)),
      20
    ),
    0.75
  )

export function dartGeometry() {
  const shape = new THREE.Shape(DART.map(([x, y]) => new THREE.Vector2(x, y)))
  const solid = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2, steps: 1 })
  return solid.translate(0, 0, -0.08).rotateX(-Math.PI / 2)
}
