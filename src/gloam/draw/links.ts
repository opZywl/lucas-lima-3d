import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedMesh, Sphere, Vector3 } from 'three/webgpu'
import { painted } from '../../core/paint.ts'
import type { Chain } from '../dog/chain.ts'

const LONG = 0.2
const ROUND = 0.19
const WIRE = 0.088
const AROUND = 10
const SIDES = 4

function link() {
  const points: number[] = []
  const normals: number[] = []
  const index: number[] = []
  for (let i = 0; i < AROUND; i++) {
    const a = ((i + 0.5) / AROUND) * Math.PI * 2
    const x = Math.cos(a)
    const z = Math.sin(a)
    const push = Math.abs(z) < 0.2 ? 0 : Math.sign(z) * LONG
    for (let j = 0; j < SIDES; j++) {
      const b = (j / SIDES) * Math.PI * 2 + Math.PI / 4
      const out = Math.cos(b)
      const up = Math.sin(b)
      points.push(x * (ROUND + out * WIRE), up * WIRE, z * (ROUND + out * WIRE) + push)
      normals.push(x * out, up, z * out)
    }
  }
  for (let i = 0; i < AROUND; i++) {
    for (let j = 0; j < SIDES; j++) {
      const a = i * SIDES + j
      const b = i * SIDES + ((j + 1) % SIDES)
      const c = ((i + 1) % AROUND) * SIDES + j
      const d = ((i + 1) % AROUND) * SIDES + ((j + 1) % SIDES)
      index.push(a, b, c, b, d, c)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setIndex(index)
  return geometry
}

export class Links {
  readonly mesh: InstancedMesh
  readonly #chain: Chain
  readonly #center = new Vector3()

  constructor(chain: Chain) {
    this.#chain = chain
    const material = painted({ color: '#8d82b4', rough: 0.42 })
    material.name = 'gloam chain'
    const mesh = (this.mesh = new InstancedMesh(link(), material, chain.count - 1))
    mesh.name = 'gloam chain'
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    mesh.boundingSphere = new Sphere(this.#center, 15)
  }

  follow() {
    const { at, count } = this.#chain
    const out = this.mesh.instanceMatrix.array as Float32Array
    this.#center.set(at[0], at[1], at[2])
    for (let i = 0; i < count - 1; i++) {
      const o = i * 3
      let zx = at[o + 3] - at[o]
      let zy = at[o + 4] - at[o + 1]
      let zz = at[o + 5] - at[o + 2]
      const long = Math.hypot(zx, zy, zz) || 1
      zx /= long
      zy /= long
      zz /= long
      let xx = zz
      let xy = 0
      let xz = -zx
      let size = Math.hypot(xx, xz)
      if (size < 0.05) {
        xx = 1
        xz = 0
        size = 1
      }
      xx /= size
      xz /= size
      let yx = zy * xz - zz * xy
      let yy = zz * xx - zx * xz
      let yz = zx * xy - zy * xx
      const turn = i & 1 ? 1.12 : -0.46
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      const ax = xx * c + yx * s
      const ay = xy * c + yy * s
      const az = xz * c + yz * s
      yx = yx * c - xx * s
      yy = yy * c - xy * s
      yz = yz * c - xz * s
      const k = i * 16
      out[k] = ax
      out[k + 1] = ay
      out[k + 2] = az
      out[k + 3] = 0
      out[k + 4] = yx
      out[k + 5] = yy
      out[k + 6] = yz
      out[k + 7] = 0
      out[k + 8] = zx
      out[k + 9] = zy
      out[k + 10] = zz
      out[k + 11] = 0
      out[k + 12] = (at[o] + at[o + 3]) / 2
      out[k + 13] = (at[o + 1] + at[o + 4]) / 2
      out[k + 14] = (at[o + 2] + at[o + 5]) / 2
      out[k + 15] = 1
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as any).dispose()
    this.mesh.dispose()
  }
}
