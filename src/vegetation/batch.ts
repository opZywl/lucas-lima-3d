import * as THREE from 'three/webgpu'

export const STRIDE = 8

export class Batch {
  readonly data: Float32Array
  readonly capacity: number
  readonly meshes: THREE.Mesh[] = []
  count = 0
  close = 0
  #buffer: THREE.InstancedInterleavedBuffer
  #range = { start: 0, count: 0 }
  #place: THREE.InterleavedBufferAttribute
  #trait: THREE.InterleavedBufferAttribute

  constructor(capacity: number) {
    this.capacity = Math.max(1, capacity)
    this.data = new Float32Array(this.capacity * STRIDE)
    this.#buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1)
    this.#buffer.setUsage(THREE.DynamicDrawUsage)
    this.#place = new THREE.InterleavedBufferAttribute(this.#buffer, 4, 0)
    this.#trait = new THREE.InterleavedBufferAttribute(this.#buffer, 4, 4)
  }

  add(source: THREE.BufferGeometry, material: THREE.Material, name: string) {
    const geometry = new THREE.InstancedBufferGeometry()
    for (const key of Object.keys(source.attributes)) geometry.setAttribute(key, source.attributes[key])
    geometry.setIndex(source.index)
    geometry.setAttribute('plantPlace', this.#place)
    geometry.setAttribute('plantTrait', this.#trait)
    geometry.instanceCount = 0
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.matrixWorldAutoUpdate = false
    this.meshes.push(mesh)
    return mesh
  }

  push(source: Float32Array, at: number) {
    if (this.count >= this.capacity) return
    const { data } = this
    let to = this.count++ * STRIDE
    data[to++] = source[at]
    data[to++] = source[at + 1]
    data[to++] = source[at + 2]
    data[to++] = source[at + 3]
    data[to++] = source[at + 4]
    data[to++] = source[at + 5]
    data[to++] = source[at + 6]
    data[to] = source[at + 7]
  }

  lead(source: Float32Array, at: number) {
    const { data } = this
    if (this.count >= this.capacity) return
    const from = this.close++ * STRIDE
    const to = this.count++ * STRIDE
    for (let k = 0; k < STRIDE; k++) {
      data[to + k] = data[from + k]
      data[from + k] = source[at + k]
    }
  }

  clear() {
    this.count = this.close = 0
  }

  flush() {
    const { count } = this
    for (const mesh of this.meshes) {
      ;(mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = count
      mesh.visible = count > 0
    }
    if (!count) return
    const ranges = this.#buffer.updateRanges as { start: number; count: number }[]
    this.#range.count = count * STRIDE
    ranges.length = 0
    ranges.push(this.#range)
    this.#buffer.needsUpdate = true
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    }
    this.meshes.length = 0
  }
}
