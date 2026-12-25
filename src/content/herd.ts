import * as THREE from 'three/webgpu'
import type { Piece } from './parts'

export class Herd {
  readonly name: string
  readonly count: number
  readonly reach: number
  readonly matrices: Float32Array
  readonly meshes: THREE.InstancedMesh[] = []
  readonly sphere = new THREE.Sphere(new THREE.Vector3(), -1)
  #shown = true
  readonly #matrix: THREE.InstancedBufferAttribute
  readonly #color: THREE.InstancedBufferAttribute | null

  constructor(name: string, pieces: Piece[], count: number, reach: number, tints: number[] | null = null) {
    this.name = name
    this.count = count
    this.reach = reach
    this.matrices = new Float32Array(count * 16)
    for (let i = 0; i < count; i++) this.matrices[i * 16 + 15] = 1
    this.#matrix = new THREE.InstancedBufferAttribute(this.matrices, 16)
    this.#matrix.setUsage(THREE.DynamicDrawUsage)
    this.#color = tints?.some((tint) => tint !== 1) ? new THREE.InstancedBufferAttribute(new Float32Array(tints.flatMap((tint) => [tint, tint, tint])), 3) : null
    for (const piece of pieces) this.add(piece)
  }

  add({ geometry, material, shadow }: Piece, plain = false) {
    const mesh = new THREE.InstancedMesh(geometry, material, this.count)
    mesh.instanceMatrix = this.#matrix
    if (this.#color && !plain) mesh.instanceColor = this.#color
    mesh.name = `${this.name}/${material.name}`
    mesh.boundingSphere = this.sphere
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = (material.userData.order as number | undefined) ?? 0
    this.meshes.push(mesh)
    return mesh
  }

  enclose(x: number, y: number, z: number, radius: number) {
    const { sphere } = this
    if (sphere.radius < 0) {
      sphere.center.set(x, y, z)
      sphere.radius = radius
      return
    }
    const gap = Math.hypot(x - sphere.center.x, y - sphere.center.y, z - sphere.center.z)
    if (gap + radius <= sphere.radius) return
    const grown = (gap + radius + sphere.radius) / 2
    if (gap > 1e-6) sphere.center.lerp(new THREE.Vector3(x, y, z), (grown - sphere.radius) / gap)
    sphere.radius = Math.max(grown, sphere.radius)
  }

  gather(radius: number) {
    const { matrices, count, sphere } = this
    let x0 = Infinity
    let y0 = Infinity
    let z0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    let z1 = -Infinity
    for (let i = 0; i < count; i++) {
      const x = matrices[i * 16 + 12]
      const y = matrices[i * 16 + 13]
      const z = matrices[i * 16 + 14]
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (z < z0) z0 = z
      if (z > z1) z1 = z
    }
    sphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    sphere.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + radius
  }

  set visible(value: boolean) {
    if (value === this.#shown) return
    this.#shown = value
    for (const mesh of this.meshes) mesh.visible = value
  }

  commit() {
    this.#matrix.needsUpdate = true
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent()
      mesh.dispose()
    }
  }
}
