import { BufferAttribute, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Matrix3, Matrix4, Mesh, Sphere, Vector3, type BufferGeometry, type Group, type Object3D } from 'three/webgpu'
import type { Assets } from '../core/assets.ts'
import { createPersonMaterial, FLOATS, STATE } from './look.ts'
import type { Rig } from './motion.ts'

const FOCUS: Record<string, number> = { hips: 0, spine: 0.05, spine1: 0.12, neck: 0.55, head: 1 }
const focusOf = (bone: string) => FOCUS[bone] ?? (/^(thigh|calf|foot|toe)/.test(bone) ? 0 : 0.24)
const NAMES = ['place', 'poseA', 'poseB', 'gaze']

interface Level {
  mesh: Mesh
  geometry: InstancedBufferGeometry
  buffer: InstancedInterleavedBuffer
  count: number
}

const plain = (source: BufferGeometry, name: string, size: number, out: Float32Array | Uint8Array) => {
  const attribute: any = source.getAttribute(name)
  const get = ['getX', 'getY', 'getZ', 'getW']
  for (let i = 0; i < attribute.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = attribute[get[k]](i)
  return out
}

export function prepare(mesh: Mesh, bones: string[]): BufferGeometry {
  mesh.updateWorldMatrix(true, false)
  const source = mesh.geometry
  const count = source.getAttribute('position').count
  const position = plain(source, 'position', 3, new Float32Array(count * 3)) as Float32Array
  const normal = plain(source, 'normal', 3, new Float32Array(count * 3)) as Float32Array
  const weights = plain(source, 'skinWeight', 4, new Float32Array(count * 4)) as Float32Array
  const joints = plain(source, 'skinIndex', 4, new Uint8Array(count * 4)) as Uint8Array
  const raw: any = source.getAttribute('_extra')
  const extra = plain(source, '_extra', 4, new Uint8Array(count * 4)) as Uint8Array
  if (raw.normalized) for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) extra[i * 4 + k] = Math.round((raw as any)[['getX', 'getY', 'getZ', 'getW'][k]](i) * 255)
  const v = new Vector3()
  const turn = new Matrix3().getNormalMatrix(mesh.matrixWorld)
  const normals = new Int8Array(count * 4)
  const shares = new Uint8Array(count * 4)
  const focus = bones.map(focusOf)
  for (let i = 0; i < count; i++) {
    v.fromArray(position, i * 3).applyMatrix4(mesh.matrixWorld).toArray(position, i * 3)
    v.fromArray(normal, i * 3).applyMatrix3(turn).normalize()
    normals[i * 4] = Math.round(v.x * 127)
    normals[i * 4 + 1] = Math.round(v.y * 127)
    normals[i * 4 + 2] = Math.round(v.z * 127)
    let sum = 0
    for (let k = 0; k < 4; k++) {
      shares[i * 4 + k] = Math.round(weights[i * 4 + k] * 255)
      sum += weights[i * 4 + k] * focus[joints[i * 4 + k]]
    }
    extra[i * 4 + 3] = Math.round(Math.min(1, sum) * 255)
  }
  const uvs = plain(source, 'uv', 2, new Float32Array(count * 2)) as Float32Array
  const geometry = source.clone()
  for (const name of Object.keys(geometry.attributes)) geometry.deleteAttribute(name)
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 4, true))
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
  geometry.setAttribute('skinIndex', new BufferAttribute(joints, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(shares, 4, true))
  geometry.setAttribute('extra', new BufferAttribute(extra, 4))
  return geometry
}

const findMesh = (root: Object3D, name: string) => {
  let found: Mesh | undefined
  root.traverse((o: any) => {
    if (o.isMesh && (o.name === name || o.parent?.name === name)) found ??= o
  })
  return found
}

export class Crowd {
  readonly levels: Level[] = []
  readonly capacity: number

  static async create(assets: Assets, id: string, rig: Rig, bones: string[], capacity: number, parent: Group, shadows: boolean[]) {
    const gltf = await assets.gltf(`people/${id}.glb`)
    return new Crowd(gltf.scene, id, rig, bones, capacity, parent, shadows)
  }

  constructor(scene: Object3D, id: string, rig: Rig, bones: string[], capacity: number, parent: Group, shadows: boolean[]) {
    this.capacity = capacity
    const first: any = findMesh(scene, 'lod0')
    const { map, normalMap } = first.material
    map.anisotropy = 4
    const head = new Vector3(...rig.head)
    for (let level = 0; level < 3; level++) {
      const mesh = findMesh(scene, `lod${level}`)
      if (!mesh) continue
      const base = prepare(mesh, bones)
      const geometry = new InstancedBufferGeometry()
      geometry.index = base.index
      for (const [name, attribute] of Object.entries(base.attributes)) geometry.setAttribute(name, attribute as BufferAttribute)
      const buffer = new InstancedInterleavedBuffer(new Float32Array(capacity * FLOATS), FLOATS)
      buffer.setUsage(DynamicDrawUsage)
      NAMES.forEach((name, i) => {
        geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, i * 4))
        geometry.setAttribute(`${name}0`, new InterleavedBufferAttribute(buffer, 4, (STATE + 1 + i) * 4))
      })
      geometry.setAttribute('dress', new InterleavedBufferAttribute(buffer, 4, STATE * 4))
      geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
      geometry.instanceCount = 0
      const material = createPersonMaterial({ color: map, normal: normalMap, bones: rig.texture, boneCount: bones.length, head }, [4, 2, 1][level])
      const drawn = new Mesh(geometry, material)
      drawn.name = `person ${id} ${level}`
      drawn.frustumCulled = false
      drawn.matrixAutoUpdate = false
      drawn.matrix.copy(new Matrix4())
      drawn.castShadow = shadows[level]
      drawn.receiveShadow = true
      drawn.visible = false
      parent.add(drawn)
      this.levels.push({ mesh: drawn, geometry, buffer, count: 0 })
    }
  }

  warm() {
    for (const { mesh, geometry } of this.levels) {
      geometry.instanceCount = 1
      mesh.visible = true
    }
  }

  begin() {
    for (const level of this.levels) level.count = 0
  }

  push(level: number, state: Float32Array) {
    const target = this.levels[level]
    if (target.count >= this.capacity) return
    ;(target.buffer.array as Float32Array).set(state, target.count++ * FLOATS)
  }

  end() {
    for (const level of this.levels) {
      level.geometry.instanceCount = level.count
      level.mesh.visible = level.count > 0
      if (level.count) level.buffer.needsUpdate = true
    }
  }

  dispose() {
    for (const { mesh, geometry } of this.levels) {
      mesh.removeFromParent()
      geometry.dispose()
      ;(mesh.material as any).dispose()
    }
  }
}
