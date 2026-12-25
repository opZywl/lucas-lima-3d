import * as THREE from 'three/webgpu'

export const CHANNELS = ['head', 'ring', 'bar', 'tail', 'brake', 'reverse', 'blink_l', 'blink_r', 'plate'] as const
export type Channel = (typeof CHANNELS)[number]
export const channelOf = (channel: Channel) => CHANNELS.indexOf(channel)

const local = new THREE.Matrix4()
const turn = new THREE.Matrix3()
const vector = new THREE.Vector3()

const bytes = (source: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) => {
  const out = new Uint8Array(source.count * 4)
  for (let i = 0; i < source.count; i++) for (let k = 0; k < size; k++) out[i * 4 + k] = Math.round(THREE.MathUtils.clamp(source.getComponent(i, k), 0, 1) * 255)
  return new THREE.BufferAttribute(out, 4, true)
}

export const geometryIn = (mesh: THREE.Mesh, space: THREE.Object3D) => {
  space.updateWorldMatrix(true, false)
  mesh.updateWorldMatrix(true, false)
  local.copy(space.matrixWorld).invert().multiply(mesh.matrixWorld)
  turn.getNormalMatrix(local)
  const { attributes, index } = mesh.geometry
  const { position, normal, uv, color, _finish: finish } = attributes
  const points = new Float32Array(position.count * 3)
  const normals = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    vector.fromBufferAttribute(position, i).applyMatrix4(local).toArray(points, i * 3)
    vector.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(normals, i * 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  if (uv) {
    const flat = new Float32Array(uv.count * 2)
    for (let i = 0; i < uv.count; i++) {
      flat[i * 2] = uv.getX(i)
      flat[i * 2 + 1] = uv.getY(i)
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(flat, 2))
  }
  if (color) geometry.setAttribute('color', bytes(color, 4))
  if (finish) geometry.setAttribute('finish', bytes(finish, 3))
  geometry.computeBoundingSphere()
  geometry.computeBoundingBox()
  return geometry
}

const RIM = [[0.098, 0.062], [0.11, 0.0685], [0.12, 0.0745], [0.13, 0.074], [0.14, 0.0735], [0.15, 0.0715], [0.16, 0.0665], [0.17, 0.0615], [0.188, 0.0565]]

export const whirlGeometry = () => {
  const spun = new THREE.LatheGeometry(RIM.map(([r, x]) => new THREE.Vector2(r, x)), 40)
  return spun.rotateZ(-Math.PI / 2)
}

export interface Lamp {
  mesh: THREE.Mesh
  channel: number
  lens: THREE.Color
  glow: THREE.Color
}

export const mergeLamps = (lamps: Lamp[], space: THREE.Object3D) => {
  const parts = lamps.map((lamp) => ({ lamp, geometry: geometryIn(lamp.mesh, space) }))
  const vertices = parts.reduce((sum, { geometry }) => sum + geometry.getAttribute('position').count, 0)
  const corners = parts.reduce((sum, { geometry }) => sum + geometry.getIndex()!.count, 0)
  const points = new Float32Array(vertices * 3)
  const normals = new Float32Array(vertices * 3)
  const lens = new Uint8Array(vertices * 4)
  const glow = new Float32Array(vertices * 4)
  const index = new Uint32Array(corners)
  let at = 0
  let from = 0
  for (const { lamp, geometry } of parts) {
    const position = geometry.getAttribute('position')
    points.set(position.array as Float32Array, at * 3)
    normals.set(geometry.getAttribute('normal').array as Float32Array, at * 3)
    for (let i = 0; i < position.count; i++) {
      lens.set([lamp.lens.r * 255, lamp.lens.g * 255, lamp.lens.b * 255, 255], (at + i) * 4)
      glow.set([lamp.glow.r, lamp.glow.g, lamp.glow.b, lamp.channel], (at + i) * 4)
    }
    const own = geometry.getIndex()!
    for (let i = 0; i < own.count; i++) index[from + i] = own.getX(i) + at
    at += position.count
    from += own.count
  }
  const merged = new THREE.BufferGeometry()
  merged.setIndex(new THREE.BufferAttribute(index, 1))
  merged.setAttribute('position', new THREE.BufferAttribute(points, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  merged.setAttribute('lens', new THREE.BufferAttribute(lens, 4, true))
  merged.setAttribute('glow', new THREE.BufferAttribute(glow, 4))
  merged.computeBoundingSphere()
  return merged
}
