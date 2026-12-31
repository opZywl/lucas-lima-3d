import * as THREE from 'three/webgpu'
import type { Ctx } from '../core/context'
import type { Materials } from '../core/materials'
import type { Rest } from '../core/rest'
import { empty } from '../core/spend'
import type { WorldMaps } from '../terrain/maps'
import { Batch } from './batch'
import { Corral, type Slab } from './corral'
import type { BiomeData } from './data'
import type { Part } from './instances'
import { filesOf, ringOf } from './near'

const UP = new THREE.Vector3(0, 1, 0)

interface Extras {
  shadow?: boolean
  detail?: boolean
  floor?: boolean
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

function extrasOf(mesh: THREE.Object3D): Extras {
  let node: THREE.Object3D | null = mesh
  while (node) {
    if (node.userData.shadow !== undefined) return node.userData
    node = node.parent
  }
  return {}
}

function compact(source: THREE.BufferGeometry) {
  const geometry = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const mixed = attribute as THREE.InterleavedBufferAttribute
    if (mixed.isInterleavedBufferAttribute) geometry.setAttribute(name, mixed.clone())
    else geometry.setAttribute(name, new THREE.BufferAttribute((attribute.array as Int16Array).slice(), attribute.itemSize, attribute.normalized))
  }
  if (source.index) geometry.setIndex(new THREE.BufferAttribute((source.index.array as Uint16Array).slice(), 1))
  geometry.boundingBox = source.boundingBox?.clone() ?? null
  return geometry
}

export class Biome {
  readonly id: string
  readonly data: BiomeData
  readonly group = new THREE.Group()
  readonly protos = new Map<string, Part[]>()
  readonly batches: Batch[] = []
  readonly files: string[]

  static async create({ assets }: Ctx, id: string) {
    return new Biome(id, await assets.json<BiomeData>(`biomes/${id}.json`))
  }

  private constructor(id: string, data: BiomeData) {
    this.id = id
    this.data = data
    this.files = filesOf(id, data.near)
    this.group.name = `biome ${id}`
    this.group.matrixAutoUpdate = false
  }

  async grow({ assets }: Ctx, materials: Materials, maps: WorldMaps, rest: Rest) {
    const { id, data, files } = this
    const model = `biomes/${files[0]}.glb`
    const { scene } = await assets.gltf(model)
    if (data.light) await maps.addLight({ map: id, ...data.light })
    const batches = await this.#build(scene, materials, rest)
    const piece = new THREE.Group()
    piece.matrixAutoUpdate = false
    for (const batch of batches) piece.add(batch as unknown as THREE.Object3D)
    this.batches.push(...batches)
    assets.forget(model)
    files.shift()
    return piece
  }

  async #build(scene: THREE.Object3D, materials: Materials, rest: Rest) {
    const { id, data, files } = this
    const { near } = data
    const ring = filesOf(id, near).length - files.length
    const lit = !!data.light
    const corral = new Corral(materials, id)
    const cells = new Map<string, Slab[]>()
    const parts = new Map<string, Part[]>()
    scene.updateMatrixWorld(true)
    scene.traverse((child) => {
      const mesh = child as THREE.Mesh
      if (!mesh.isMesh) return
      const { shadow, detail, floor } = extrasOf(mesh)
      const [kind, key, name] = pathOf(mesh)
      if (kind === 'static') {
        const cell = `${key}|${shadow ? 1 : 0}|${detail ? 1 : 0}`
        const slab = { geometry: mesh.geometry, name, matrix: mesh.matrixWorld, baked: lit && !floor, wide: true }
        const list = cells.get(cell)
        if (list) list.push(slab)
        else cells.set(cell, [slab])
      } else if (kind === 'proto') {
        const part = { geometry: mesh.geometry, name, material: null, shadow: shadow !== false, local: mesh.matrixWorld.clone() }
        const list = parts.get(key)
        if (list) list.push(part)
        else parts.set(key, [part])
      }
    })
    const close = (data.detail ?? 0) * Batch.thrift
    for (const [cell, slabs] of cells) {
      const [, shadow, detail] = cell.split('|')
      corral.seat(cell, corral.cast(cell, slabs), [{ matrix: new THREE.Matrix4(), flat: shadow === '0', reach: detail === '1' ? close : 0 }])
    }
    const moving = new Set(data.movers.flatMap((mover) => mover.protos))
    const wanted = new Set([...moving, ...Object.keys(data.bodies ?? {})])
    const spot = new THREE.Vector3()
    const turn = new THREE.Quaternion()
    const size = new THREE.Vector3()
    for (const [name, list] of parts) {
      const rows = data.instances[name]?.filter(([x, , z]) => !near || ringOf(near, x, z) === ring)
      if (rows?.length && !moving.has(name)) {
        const reach = (data.protos[name]?.reach ?? 0) * Batch.thrift
        const seats = rows.map(([x, y, z, yaw, scale, tint]) => ({ matrix: new THREE.Matrix4().compose(spot.set(x, y, z), turn.setFromAxisAngle(UP, yaw), size.setScalar(scale)), tint, reach, flat: !list[0].shadow }))
        corral.seat(name, corral.cast(name, list.map(({ geometry, name: material, local }) => ({ geometry, name: material, matrix: local }))), seats)
      }
      if (files.length > 1 || !wanted.has(name)) continue
      this.protos.set(name, list.map((part) => ({ ...part, geometry: compact(part.geometry) })))
      const pause = rest()
      if (pause) await pause
    }
    return corral.close(id, { fine: false, snowy: id === 'natal', rest })
  }

  release(renderer: THREE.WebGPURenderer) {
    this.protos.clear()
    for (const batch of this.batches) empty(batch.geometry, renderer)
  }
}
