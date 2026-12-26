import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, type Group } from 'three/webgpu'
import { CHUNK } from '../../people/draw/tailor.ts'
import type { Board } from './board.ts'
import { createHide } from './hide.ts'
import type { Run, Zoo } from './zoo.ts'

export class Flock {
  readonly mesh: Mesh
  readonly most: number
  chunks = 0
  #zoo: Zoo<string>
  #geometry = new InstancedBufferGeometry()
  #list: Float32Array
  #who: InstancedBufferAttribute

  constructor(zoo: Zoo<string>, board: Board, parent: Group, shadows: boolean, most = 6144) {
    this.#zoo = zoo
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
    const mesh = new Mesh(geometry, createHide(board, zoo))
    mesh.name = 'animals'
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    parent.add(mesh)
    this.mesh = mesh
  }

  begin() {
    this.chunks = 0
  }

  push(row: number, [first, count]: Run) {
    if (this.chunks + count > this.most) return
    for (let k = 0; k < count; k++) {
      const o = this.chunks++ * 2
      this.#list[o] = row
      this.#list[o + 1] = first + k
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
    ;(this.mesh.material as any).dispose()
    this.#zoo.threads.dispose()
    this.#zoo.seams.dispose()
  }
}
