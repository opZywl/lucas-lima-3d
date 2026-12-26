import { BufferAttribute, BufferGeometry, Matrix4, type Material, type Mesh } from 'three/webgpu'
import type { Ctx } from '../core/context'
import { painted } from '../core/paint'

const SOURCE = 'happenings/kit.glb'

const settled = (mesh: Mesh) => {
  const source = mesh.geometry
  const geometry = new BufferGeometry()
  const local: Matrix4 = mesh.matrixWorld
  for (const name of ['position', 'normal', 'color']) {
    const from = source.attributes[name]
    if (!from) continue
    const size = name === 'color' ? 4 : 3
    const values = new Float32Array(from.count * size)
    for (let i = 0; i < from.count; i++) for (let k = 0; k < size; k++) values[i * size + k] = k < from.itemSize ? from.getComponent(i, k) : 1
    const attribute = new BufferAttribute(values, size)
    if (name === 'position') attribute.applyMatrix4(local)
    if (name === 'normal') attribute.transformDirection(local)
    geometry.setAttribute(name, attribute)
  }
  geometry.setIndex(source.index)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

export class Models {
  readonly paint: Material = painted({ tinted: true, shaded: true, rough: 0.6 })
  #ctx: Ctx
  #all = new Map<string, BufferGeometry>()
  #job: Promise<void> | null = null

  constructor(ctx: Ctx) {
    this.#ctx = ctx
  }

  load() {
    return (this.#job ??= this.#ctx.assets.gltf(SOURCE).then(({ scene }) => {
      scene.updateMatrixWorld(true)
      scene.traverse((child) => {
        const mesh = child as Mesh
        if (mesh.isMesh) this.#all.set(mesh.name || mesh.parent!.name, settled(mesh))
      })
    }))
  }

  get(name: string) {
    const geometry = this.#all.get(name)
    if (!geometry) throw new Error(`no model ${name}`)
    return geometry
  }
}
