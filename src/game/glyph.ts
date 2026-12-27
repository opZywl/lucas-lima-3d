import * as THREE from 'three/webgpu'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const BEND = 2.7

function bend(out: THREE.Vector3[], x: number, y: number, from: number, to: number) {
  for (let i = 1; i <= 6; i++) {
    const angle = ((from + ((to - from) * i) / 6) * Math.PI) / 180
    out.push(new THREE.Vector3(x + Math.cos(angle) * BEND, y + Math.sin(angle) * BEND, 0))
  }
}

function brace(side: 1 | -1) {
  const half = [new THREE.Vector3(9.4, 4, 0), new THREE.Vector3(8, 4, 0)]
  bend(half, 8, 6.7, -90, -180)
  half.push(new THREE.Vector3(5.3, 8, 0))
  bend(half, 2.6, 9.3, 0, 90)
  const points = [...half, ...half.slice(0, -1).reverse().map((p) => new THREE.Vector3(p.x, 24 - p.y, 0))]
  return points.map((p) => new THREE.Vector3((p.x - 12) * side, 12 - p.y, 0))
}

export function glyphGeometry(height: number, thickness = 1.05, light = false) {
  const scale = height / 16
  const parts: THREE.BufferGeometry[] = []
  for (const side of [1, -1] as const) {
    const points = brace(side)
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
    parts.push(new THREE.TubeGeometry(curve, light ? 15 : 44, thickness, light ? 5 : 8, false))
    if (!light) for (const end of [points[0], points[points.length - 1]]) parts.push(new THREE.SphereGeometry(thickness, 8, 6).translate(end.x, end.y, end.z))
  }
  parts.push(new THREE.IcosahedronGeometry(1.9, light ? 1 : 3).deleteAttribute('uv'))
  for (const part of parts) part.deleteAttribute('uv')
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part))
  const merged = mergeVertices(mergeGeometries(flat)!, 1e-4)
  merged.scale(scale, scale, scale)
  return merged
}
