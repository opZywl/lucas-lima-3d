import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type BufferGeometry, type Material, type Quaternion } from 'three/webgpu'

export interface CrowdOptions {
  shadow?: boolean
  tinted?: boolean
  order?: number
}

export class Crowd {
  readonly mesh: InstancedMesh
  readonly count: number
  #matrix: Float32Array
  #tint: Float32Array | null = null
  #dirty = true

  constructor(name: string, geometry: BufferGeometry, material: Material, count: number, { shadow = false, tinted = false, order = 0 }: CrowdOptions = {}) {
    this.count = count
    const mesh = new InstancedMesh(geometry, material, count)
    this.mesh = mesh
    mesh.name = name
    mesh.frustumCulled = false
    mesh.castShadow = shadow
    mesh.receiveShadow = shadow
    mesh.renderOrder = order
    mesh.matrixAutoUpdate = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.#matrix = mesh.instanceMatrix.array as Float32Array
    this.#matrix.fill(0)
    for (let i = 0; i < count; i++) this.#matrix[i * 16 + 15] = 1
    if (!tinted) return
    this.#tint = new Float32Array(count * 3).fill(1)
    mesh.instanceColor = new InstancedBufferAttribute(this.#tint, 3)
    mesh.instanceColor.setUsage(DynamicDrawUsage)
  }

  put(index: number, x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, sx: number, sy = sx, sz = sx) {
    const m = this.#matrix
    const i = index * 16
    m[i] = (1 - 2 * (qy * qy + qz * qz)) * sx
    m[i + 1] = 2 * (qx * qy + qz * qw) * sx
    m[i + 2] = 2 * (qx * qz - qy * qw) * sx
    m[i + 4] = 2 * (qx * qy - qz * qw) * sy
    m[i + 5] = (1 - 2 * (qx * qx + qz * qz)) * sy
    m[i + 6] = 2 * (qy * qz + qx * qw) * sy
    m[i + 8] = 2 * (qx * qz + qy * qw) * sz
    m[i + 9] = 2 * (qy * qz - qx * qw) * sz
    m[i + 10] = (1 - 2 * (qx * qx + qy * qy)) * sz
    m[i + 12] = x
    m[i + 13] = y
    m[i + 14] = z
    this.#dirty = true
  }

  turn(index: number, x: number, y: number, z: number, yaw: number, sx: number, sy = sx, sz = sx) {
    this.put(index, x, y, z, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2), sx, sy, sz)
  }

  pose(index: number, x: number, y: number, z: number, q: Quaternion, sx: number, sy = sx, sz = sx) {
    this.put(index, x, y, z, q.x, q.y, q.z, q.w, sx, sy, sz)
  }

  hide(index: number) {
    const m = this.#matrix
    const i = index * 16
    if (!m[i] && !m[i + 5] && !m[i + 10] && !m[i + 1]) return
    for (let k = 0; k < 11; k++) m[i + k] = 0
    this.#dirty = true
  }

  clear() {
    for (let i = 0; i < this.count; i++) this.hide(i)
    this.commit()
  }

  tint(index: number, r: number, g: number, b: number) {
    const tint = this.#tint
    if (!tint) return
    const i = index * 3
    if (tint[i] === r && tint[i + 1] === g && tint[i + 2] === b) return
    tint[i] = r
    tint[i + 1] = g
    tint[i + 2] = b
    this.mesh.instanceColor!.needsUpdate = true
  }

  commit() {
    if (!this.#dirty) return
    this.#dirty = false
    this.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.dispose()
  }
}
