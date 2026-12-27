import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, type Material } from 'three/webgpu'
import { CHUNK, type Run } from './pack.ts'

export class Crowd {
  readonly mesh: Mesh
  readonly most: number
  chunks = 0
  #geometry = new InstancedBufferGeometry()
  #list: Float32Array
  #who: InstancedBufferAttribute

  constructor(material: Material, shadows: boolean, most = 3072) {
    this.most = most
    this.#list = new Float32Array(most * 2)
    this.#who = new InstancedBufferAttribute(this.#list, 2)
    this.#who.setUsage(DynamicDrawUsage)
    const corners = new Float32Array(CHUNK * 9)
    for (let i = 0; i < CHUNK * 3; i++) corners.set([Math.floor(i / 3), i % 3, 0], i * 3)
    const geometry = this.#geometry
    geometry.setAttribute('position', new BufferAttribute(corners, 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(CHUNK * 9).fill(1), 3))
    geometry.setAttribute('who', this.#who)
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    geometry.instanceCount = 1
    const mesh = new Mesh(geometry, material)
    mesh.name = 'hunters'
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    this.mesh = mesh
  }

  begin() {
    this.chunks = 0
  }

  push(start: number, run: Run) {
    const count = run[1]
    if (this.chunks + count > this.most) return
    const list = this.#list
    for (let k = 0; k < count; k++) {
      const o = this.chunks++ * 2
      list[o] = start
      list[o + 1] = run[0] + k
    }
  }

  end() {
    this.#geometry.instanceCount = this.chunks
    this.mesh.visible = this.chunks > 0
    if (!this.chunks) return
    this.#who.clearUpdateRanges()
    this.#who.addUpdateRange(0, this.chunks * 2)
    this.#who.needsUpdate = true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.#geometry.dispose()
    ;(this.mesh.material as Material).dispose()
  }
}
