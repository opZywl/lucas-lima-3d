import * as THREE from 'three/webgpu'
import type { Ctx } from '../core/context'
import type { Group, Species } from './species'

export const GROUPS: Group[] = ['conifer', 'broadleaf', 'tropical']

export interface Atlas {
  color: THREE.Texture
  normal: THREE.Texture
}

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
  readonly atlases: Record<Group, Atlas>
  readonly bark: Atlas
  readonly #parts: Map<string, THREE.BufferGeometry>

  static async create(ctx: Ctx, groups: Group[] = GROUPS, bark = true) {
    const anisotropy = ctx.quality.tier === 'low' ? 1 : 4
    const map = (name: string, srgb: boolean) => ctx.assets.texture(`vegetation/${name}.ktx2`, { srgb, repeat: name.startsWith('bark'), anisotropy })
    const pair = async (name: string): Promise<Atlas> => {
      const [color, normal] = await Promise.all([map(`${name}_color`, true), map(`${name}_normal`, false)])
      return { color, normal }
    }
    const [gltf, trunk, ...leaves] = await Promise.all([ctx.assets.gltf('vegetation/plants.glb'), bark ? pair('bark') : Promise.resolve(null), ...groups.map(pair)])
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
    return new PlantLibrary(Object.fromEntries(groups.map((group, i) => [group, leaves[i]])) as Record<Group, Atlas>, trunk as Atlas, parts)
  }

  private constructor(atlases: Record<Group, Atlas>, bark: Atlas, parts: Map<string, THREE.BufferGeometry>) {
    this.atlases = atlases
    this.bark = bark
    this.#parts = parts
  }

  part(species: Species, lod: number, kind: 'leaf' | 'bark') {
    return this.#parts.get(`${species}_${lod}_${kind}`) ?? null
  }

  dispose() {
    for (const geometry of this.#parts.values()) geometry.dispose()
  }
}
