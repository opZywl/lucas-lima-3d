import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const HEAD: [number, number][] = [
  [0, 1],
  [0.78, 0.1],
  [0.33, 0.1],
  [0.33, -0.78],
  [-0.33, -0.78],
  [-0.33, 0.1],
  [-0.78, 0.1]
]

function part(border: number, depth: number, bevel: number, tone: string) {
  const shape = new THREE.Shape(HEAD.map(([x, y]) => new THREE.Vector2(x, y)))
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: border, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 })
  geometry.deleteAttribute('uv')
  geometry.translate(0, 0, -depth / 2)
  const { r, g, b } = new THREE.Color(tone)
  const count = geometry.attributes.position.count
  const tones = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) tones.set([r, g, b, 1], i * 4)
  geometry.setAttribute('color', new THREE.BufferAttribute(tones, 4))
  return geometry
}

export function arrowGeometry() {
  const parts = [part(0.17, 0.12, 0.05, '#1c1a24'), part(0.03, 0.3, 0.04, '#ffffff')]
  const geometry = mergeGeometries(parts)
  for (const item of parts) item.dispose()
  geometry.rotateX(-Math.PI / 2)
  return geometry
}
