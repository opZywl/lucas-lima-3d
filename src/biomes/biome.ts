import * as THREE from 'three/webgpu'
import type { Ctx } from '../core/context'
import type { Materials } from '../core/materials'
import type { WorldMaps } from '../terrain/maps'
import type { BiomeData } from './data'
import { instanceChunks, type Part } from './instances'

const DETAIL_REACH = 110

interface Cull {
  mesh: THREE.Object3D
  center: THREE.Vector3
  radius: number
  reach: number
}

function pathOf(mesh: THREE.Object3D) {
  let node: THREE.Object3D | null = mesh
  while (node) {
    const name = (node.userData.name as string | undefined) ?? node.name
    if (name.startsWith('static/') || name.startsWith('proto/')) return name.split('/')
    node = node.parent
  }
  return mesh.name.split('/')
}

export class Biome {
  readonly id: string
  readonly data: BiomeData
  readonly group = new THREE.Group()
  readonly protos = new Map<string, Part[]>()
  #culls: Cull[] = []
  #tick = 0

  static async create(ctx: Ctx, id: string, materials: Materials, maps: WorldMaps) {
    const [gltf, data] = await Promise.all([ctx.assets.gltf(`biomes/${id}.glb`), ctx.assets.json<BiomeData>(`biomes/${id}.json`)])
    const names = new Set<string>()
    gltf.scene.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (mesh.isMesh) names.add(pathOf(mesh)[2])
    })
    await Promise.all([materials.load(names), data.light ? maps.addLight({ id, ...data.light }) : null])
    return new Biome(ctx, id, data, gltf.scene, materials)
  }

  private constructor(ctx: Ctx, id: string, data: BiomeData, scene: THREE.Object3D, materials: Materials) {
    this.id = id
    this.data = data
    this.group.name = `biome ${id}`
    const snowy = id === 'natal'
    const lit = !!data.light
    scene.updateMatrixWorld(true)
    const meshes: THREE.Mesh[] = []
    scene.traverse((child) => (child as THREE.Mesh).isMesh && meshes.push(child as THREE.Mesh))
    for (const mesh of meshes) {
      const extras = this.#extras(mesh)
      const path = pathOf(mesh)
      const [kind, , material] = path
      if (kind === 'static') {
        const still = new THREE.Mesh(mesh.geometry, materials.get(material, { shade: true, light: lit && !extras.floor, snowy, place: id }))
        still.renderOrder = (still.material as THREE.Material).userData.order ?? 0
        still.name = path.join('/')
        still.castShadow = !!extras.shadow
        still.receiveShadow = true
        still.matrixAutoUpdate = false
        still.matrix.copy(mesh.matrixWorld)
        this.group.add(still)
        if (extras.detail) this.#track(still, DETAIL_REACH)
      } else if (kind === 'proto') {
        const name = path[1]
        const list = this.protos.get(name) ?? []
        list.push({ geometry: mesh.geometry, material: materials.get(material, { shade: true, snowy, place: id }), shadow: extras.shadow !== false, local: mesh.matrixWorld.clone() })
        this.protos.set(name, list)
      }
    }
    const still = new Set(data.movers.flatMap((mover) => mover.protos))
    for (const [name, rows] of Object.entries(data.instances)) {
      const parts = this.protos.get(name)
      if (!parts || !rows.length || still.has(name)) continue
      const reach = data.protos[name]?.reach ?? null
      const placements = rows.map(([x, y, z, yaw, scale, tint]) => ({ x, y, z, yaw, scale, tint }))
      for (const mesh of instanceChunks(name, parts, placements, 96, reach)) {
        this.group.add(mesh)
        if (reach) this.#track(mesh, reach * (ctx.quality.tier === 'low' ? 0.6 : 1))
      }
    }
  }

  #extras(mesh: THREE.Object3D): { shadow?: boolean; detail?: boolean; floor?: boolean } {
    let node: THREE.Object3D | null = mesh
    while (node) {
      if (node.userData.shadow !== undefined) return node.userData
      node = node.parent
    }
    return {}
  }

  #track(mesh: THREE.Mesh, reach: number) {
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      const sphere = (mesh as THREE.InstancedMesh).boundingSphere!
      this.#culls.push({ mesh, center: sphere.center, radius: sphere.radius, reach })
      return
    }
    mesh.geometry.computeBoundingSphere()
    const sphere = mesh.geometry.boundingSphere!.clone().applyMatrix4(mesh.matrix)
    this.#culls.push({ mesh, center: sphere.center, radius: sphere.radius, reach })
  }

  update(eye: THREE.Vector3) {
    if (this.#tick++ % 6) return
    for (const { mesh, center, radius, reach } of this.#culls) mesh.visible = eye.distanceTo(center) < reach + radius
  }
}
