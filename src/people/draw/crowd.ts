import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, type DataTexture, type Group } from 'three/webgpu'
import { Board } from './board.ts'
import type { Folk } from './folk.ts'
import { createPerson } from './person.ts'
import { CHUNK, cutFolk, weave, type Cut } from './tailor.ts'

export class Crowd {
  readonly board: Board
  readonly mesh: Mesh
  readonly cut: Cut
  readonly capacity: number
  readonly unit: number
  chunks = 0
  triangles = 0
  #threads: DataTexture
  #seams: DataTexture
  #geometry = new InstancedBufferGeometry()
  #who: InstancedBufferAttribute
  #list: Float32Array
  #shared: boolean

  static async create(folk: Folk, capacity: number, parent: Group, shadows: boolean, rest: () => Promise<void> | null) {
    const cut = await cutFolk(folk, rest)
    await rest()
    return new Crowd(folk.meta.unit, cut, capacity, parent, shadows)
  }

  private constructor(unit: number, cut: Cut, capacity: number, parent: Group, shadows: boolean, from: Crowd | null = null) {
    this.unit = unit
    this.capacity = capacity
    this.board = new Board(capacity)
    this.cut = cut
    this.#shared = !!from
    this.#threads = from ? from.#threads : weave(this.cut.threads)
    this.#seams = from ? from.#seams : weave(this.cut.seams)
    this.#list = new Float32Array(capacity * 130 * 2)
    this.#who = new InstancedBufferAttribute(this.#list, 2)
    this.#who.setUsage(DynamicDrawUsage)
    const corners = new Float32Array(CHUNK * 9)
    for (let i = 0; i < CHUNK * 3; i++) corners.set([Math.floor(i / 3), i % 3, 0], i * 3)
    const geometry = this.#geometry
    geometry.setAttribute('position', new BufferAttribute(corners, 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(CHUNK * 9).fill(1), 3))
    geometry.setAttribute('who', this.#who)
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    geometry.instanceCount = 0
    const mesh = new Mesh(geometry, createPerson(this.board, this.#threads, this.#seams, unit))
    mesh.name = 'people'
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    mesh.visible = false
    parent.add(mesh)
    this.mesh = mesh
  }

  twin(capacity: number, parent: Group, shadows: boolean) {
    return new Crowd(this.unit, this.cut, capacity, parent, shadows, this)
  }

  warm() {
    this.#geometry.instanceCount = 1
    this.mesh.visible = true
  }

  begin() {
    this.chunks = 0
    this.triangles = 0
  }

  push(row: number, level: number, parts: ArrayLike<number>, count: number) {
    const list = this.#list
    const at = this.cut.chunks[level]
    const room = list.length / 2
    for (let i = 0; i < count; i++) {
      const part = parts[i]
      const first = at[part * 2]
      const total = at[part * 2 + 1]
      if (this.chunks + total > room) return
      for (let k = 0; k < total; k++) {
        const o = this.chunks++ * 2
        list[o] = row
        list[o + 1] = first + k
      }
      this.triangles += this.cut.triangles[level][part]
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
    this.board.dispose()
    if (this.#shared) return
    this.#threads.dispose()
    this.#seams.dispose()
  }
}
