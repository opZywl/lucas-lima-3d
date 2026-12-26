import * as THREE from 'three/webgpu'
import type { Ctx } from '../core/context'
import type { Species } from './species'

const floats = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) => {
  const out = new Float32Array(attribute.count * size)
  for (let i = 0; i < attribute.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = attribute.getComponent(i, k)
  return new THREE.BufferAttribute(out, size)
}

const packed = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
  const out = new Uint8Array(attribute.count * 4)
  for (let i = 0; i < attribute.count; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = Math.round(attribute.getComponent(i, k) * 255)
  return new THREE.BufferAttribute(out, 4, true)
}

const halves = (attribute: THREE.BufferAttribute) => {
  const out = new Int16Array(attribute.count * 4)
  for (let i = 0; i < attribute.count; i++) for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(THREE.MathUtils.clamp(attribute.getComponent(i, k), -1, 1) * 32767)
  return new THREE.BufferAttribute(out, 4, true)
}

export class PlantLibrary {
  readonly sheet: THREE.Texture
  readonly #parts: Map<string, THREE.BufferGeometry>

  static async create(ctx: Ctx) {
    const anisotropy = ctx.quality.tier === 'low' ? 1 : 4
    const [gltf, sheet] = await Promise.all([ctx.assets.gltf('vegetation/plants.glb'), ctx.assets.texture('vegetation/shapes.webp', { repeat: false, anisotropy })])
    const parts = new Map<string, THREE.BufferGeometry>()
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      const source = mesh.geometry
      const geometry = new THREE.BufferGeometry()
      const position = floats(source.attributes.position, 3).applyMatrix4(mesh.matrixWorld)
      const normal = floats(source.attributes.normal, 3).applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld))
      geometry.setAttribute('position', position)
      geometry.setAttribute('normal', halves(normal))
      geometry.setAttribute('uv', floats(source.attributes.uv, 2))
      geometry.setAttribute('plantPaint', packed(source.attributes.color))
      geometry.setIndex(source.index)
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
      parts.set(mesh.name, geometry)
    })
    return new PlantLibrary(sheet, parts)
  }

  private constructor(sheet: THREE.Texture, parts: Map<string, THREE.BufferGeometry>) {
    this.sheet = sheet
    this.#parts = parts
  }

  part(species: Species, lod: number) {
    return this.#parts.get(`${species}_${lod}`) ?? null
  }

  dispose() {
    for (const geometry of this.#parts.values()) geometry.dispose()
  }
}
