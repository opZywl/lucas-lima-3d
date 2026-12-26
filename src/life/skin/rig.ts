import type { RigData, Triple } from '../types.ts'

export class Rig {
  readonly id: string
  readonly count: number
  readonly names: string[]
  readonly parents: Int16Array
  readonly joints: Float32Array
  readonly offsets: Float32Array
  readonly tips: Record<string, Triple>
  readonly lids: { bone: number; axis: Triple; close: number }[]
  readonly box: number[]
  #index = new Map<string, number>()

  constructor(id: string, data: RigData) {
    this.id = id
    this.count = data.bones.length
    this.names = data.bones.map((bone) => bone[0])
    this.parents = Int16Array.from(data.bones, (bone) => bone[1])
    this.joints = new Float32Array(this.count * 3)
    this.offsets = new Float32Array(this.count * 3)
    this.tips = data.tips
    this.box = data.box
    this.names.forEach((name, i) => this.#index.set(name, i))
    data.bones.forEach(([, parent, x, y, z], i) => {
      this.joints.set([x, y, z], i * 3)
      const from = parent < 0 ? [0, 0, 0] : data.bones[parent].slice(2)
      this.offsets.set([x - (from[0] as number), y - (from[1] as number), z - (from[2] as number)], i * 3)
    })
    this.lids = Object.entries(data.lids).map(([name, lid]) => ({ bone: this.index(name), axis: lid.axis, close: lid.close }))
  }

  index(name: string) {
    return this.#index.get(name) ?? -1
  }

  has(name: string) {
    return this.#index.has(name)
  }

  joint(name: string): Triple {
    const at = this.index(name) * 3
    return [this.joints[at], this.joints[at + 1], this.joints[at + 2]]
  }
}
