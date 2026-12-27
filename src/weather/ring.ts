import * as THREE from 'three/webgpu'

export class Ring {
  readonly count: number
  readonly stride: number
  readonly data: Float32Array
  readonly buffer: THREE.InstancedInterleavedBuffer
  #head = 0
  #first = -1
  #written = 0

  constructor(count: number, stride: number) {
    this.count = count
    this.stride = stride
    this.data = new Float32Array(count * stride)
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, stride)
    this.buffer.setUsage(THREE.DynamicDrawUsage)
  }

  part(size: number, offset: number) {
    return new THREE.InterleavedBufferAttribute(this.buffer, size, offset)
  }

  next() {
    const slot = this.#head
    this.#head = (this.#head + 1) % this.count
    if (this.#first < 0) this.#first = slot
    this.#written++
    return slot * this.stride
  }

  rewind() {
    if (!this.#written) this.#head = 0
  }

  flush() {
    if (!this.#written) return false
    const { stride, count, buffer } = this
    if (this.#written >= count) buffer.addUpdateRange(0, count * stride)
    else {
      const tail = Math.min(this.#written, count - this.#first)
      buffer.addUpdateRange(this.#first * stride, tail * stride)
      if (tail < this.#written) buffer.addUpdateRange(0, (this.#written - tail) * stride)
    }
    buffer.needsUpdate = true
    this.#first = -1
    this.#written = 0
    return true
  }
}
