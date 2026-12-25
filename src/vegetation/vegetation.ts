import * as THREE from 'three/webgpu'
import type { Ctx } from '../core/context'
import { uFocus } from '../core/uniforms'
import type { Frame, Tier } from '../types'
import { Batch, STRIDE } from './batch'
import { CELL, View, plant, type Cell, type Planted, type SnowSource, type ToneSource } from './cells'
import { Horizon } from './horizon'
import { PlantLibrary } from './library'
import { bandOf, barkMaterial, leafMaterial, shadowMaterial, type PlantLook } from './materials'
import { uEye, uGrain, uZoom } from './nodes'
import type { Placements } from './placements'
import { SPECIES, motionOf, type Group, type Species } from './species'

export type { Placements }

export interface VegetationOptions {
  snow?: SnowSource
  tone?: ToneSource
  viewDistance?: number
}

const DETAIL: Record<Tier, number> = { low: 0.5, medium: 0.75, high: 1, ultra: 1.25 }
const SHADOW: Record<Tier, number> = { low: 26, medium: 42, high: 62, ultra: 84 }
const TREE_FADE = 0.08
const STEP = 0.7
const MARGIN = 2.2

interface Kindred {
  name: Species
  data: Float32Array
  tree: boolean
  near: number
  far: number
  soft: number
  softFar: number
  center: number
  radius: number
  shade: number
  mark: number
  close: Batch
  middle: Batch
  shadow: Batch
}

export class Vegetation {
  readonly group = new THREE.Group()
  readonly planted: Planted
  #ctx: Ctx
  #library: PlantLibrary
  #view = new View()
  #kin: Kindred[] = []
  #order: Cell[]
  #materials: THREE.Material[] = []
  #horizon: Horizon | null
  #reach: number
  #tick = 0
  #size = new THREE.Vector2()

  static async create(ctx: Ctx, placements: Placements, options: VegetationOptions = {}): Promise<Vegetation> {
    const planted = plant(placements, options.snow, options.tone)
    const groups = [...new Set(planted.names.map((name) => SPECIES[name].group))]
    const library = await PlantLibrary.create(ctx, groups)
    const detail = DETAIL[ctx.quality.tier]
    const horizon = await Horizon.create(ctx, planted, (name) => ({ far: SPECIES[name].lod.far * detail, soft: SPECIES[name].lod.far * detail * TREE_FADE }), options.viewDistance ?? ctx.quality.viewDistance)
    return new Vegetation(ctx, planted, library, horizon, options)
  }

  private constructor(ctx: Ctx, planted: Planted, library: PlantLibrary, horizon: Horizon | null, options: VegetationOptions) {
    this.#ctx = ctx
    this.#library = library
    this.#horizon = horizon
    this.planted = planted
    this.#order = planted.cells.slice()
    this.#reach = options.viewDistance ?? ctx.quality.viewDistance
    this.group.name = 'vegetation'
    const { tier } = ctx.quality
    const detail = DETAIL[tier]
    const leaves = new Map<string, THREE.Material>()
    const shades = new Map<string, THREE.Material>()
    const snowy = new Set<Group>()
    planted.names.forEach((name, i) => {
      const data = planted.data[i]
      for (let at = 6; at < data.length; at += STRIDE) if (data[at] > 0.02) return void snowy.add(SPECIES[name].group)
    })
    const look = (group: Group): PlantLook => ({ detail: tier !== 'low', snow: snowy.has(group) })
    const bark = barkMaterial(library.bark, { detail: tier !== 'low', snow: snowy.size > 0 })
    this.#materials.push(bark)
    const once = (cache: Map<string, THREE.Material>, key: string, make: () => THREE.Material) => {
      const known = cache.get(key)
      if (known) return known
      const made = make()
      cache.set(key, made)
      this.#materials.push(made)
      return made
    }
    planted.names.forEach((name, i) => {
      const info = SPECIES[name]
      const tree = info.kind === 'tree'
      const total = planted.data[i].length / STRIDE
      const near = info.lod.near * detail
      const far = info.lod.far * (tree ? detail : Math.min(1, detail))
      const soft = near * 0.12
      const softFar = far * (tree ? TREE_FADE : 0.16)
      const leaf = once(leaves, `${info.group}${tree}`, () => leafMaterial(info.group, library.atlases[info.group], look(info.group), !tree))
      const shade = once(shades, `${info.group}${tree}`, () => shadowMaterial(library.atlases[info.group], !tree))
      const { lean, branch, flutter, hold = 1 } = motionOf(name)
      const sway = new THREE.Vector4(lean, branch, flutter, hold)
      const close = new Batch(total)
      const middle = new Batch(total)
      const shadow = new Batch(total)
      const first = bandOf(0, near, soft)
      const second = bandOf(near, far, softFar)
      second.x = near - soft
      second.y = near + soft
      const show = (batch: Batch, lod: number, kind: 'leaf' | 'bark', material: THREE.Material, limits: THREE.Vector4) => {
        const geometry = library.part(name, lod, kind)
        if (!geometry) return
        const mesh = batch.add(geometry, material, `${name} ${lod} ${kind}`)
        mesh.userData.band = limits
        mesh.userData.motion = sway
        mesh.receiveShadow = true
        mesh.castShadow = false
        this.group.add(mesh)
      }
      show(close, 0, 'leaf', leaf, first)
      show(close, 0, 'bark', bark, first)
      show(middle, 1, 'leaf', leaf, second)
      show(middle, 1, 'bark', bark, second)
      const caster = library.part(name, 1, 'leaf')
      if (caster) {
        const mesh = shadow.add(caster, shade, `${name} shadow`)
        const geometry = mesh.geometry as THREE.InstancedBufferGeometry
        mesh.userData.motion = sway
        mesh.castShadow = true
        mesh.receiveShadow = false
        mesh.onBeforeRender = (_renderer, _scene, camera) => {
          geometry.instanceCount = (camera as THREE.OrthographicCamera).isOrthographicCamera ? shadow.count : 0
        }
        this.group.add(mesh)
      }
      this.#kin.push({
        name,
        data: planted.data[i],
        tree,
        near,
        far,
        soft,
        softFar,
        center: info.height * 0.5,
        radius: Math.hypot(info.height * 0.5, info.crownRadius) + 0.6,
        shade: (info.kind === 'plant' ? 0.45 : info.kind === 'bush' ? 0.65 : 1) * SHADOW[tier],
        mark: horizon?.indexOf(name) ?? -1,
        close,
        middle,
        shadow
      })
    })
    if (horizon) this.group.add(...horizon.meshes)
    for (const kin of this.#kin) for (const batch of [kin.close, kin.middle, kin.shadow]) batch.flush()
    this.update({ dt: 0, time: 0 })
    ctx.scene.add(this.group)
  }

  update(_frame: Frame) {
    const { camera, quality, renderer } = this.#ctx
    camera.updateMatrixWorld()
    const view = this.#view
    if (quality.taa) {
      this.#tick = (this.#tick + 1) % 32
      uGrain.value.set(this.#tick * 5.588238, this.#tick * 3.127)
    }
    uEye.value.setFromMatrixPosition(camera.matrixWorld)
    renderer.getDrawingBufferSize(this.#size)
    const zoom = (Math.tan((camera.fov * Math.PI) / 360) / 0.4663) * THREE.MathUtils.clamp(980 / this.#size.y, 0.72, 1.5)
    uZoom.value = zoom
    if (!view.moved(camera, STEP)) return
    this.#cull(zoom)
  }

  #cull(zoom: number) {
    const view = this.#view
    const { eye } = view
    const kin = this.#kin
    const order = this.#order
    const focus = uFocus.value
    const horizon = this.#horizon
    const aim = focus.distanceToSquared(eye) < 14400 ? focus : eye
    for (const cell of order) {
      const dx = Math.max(cell.min.x - eye.x, 0, eye.x - cell.max.x)
      const dy = Math.max(cell.min.y - eye.y, 0, eye.y - cell.max.y)
      const dz = Math.max(cell.min.z - eye.z, 0, eye.z - cell.max.z)
      cell.distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
    }
    for (let i = 1; i < order.length; i++) {
      const cell = order[i]
      let at = i - 1
      while (at >= 0 && order[at].distance > cell.distance) {
        order[at + 1] = order[at]
        at--
      }
      order[at + 1] = cell
    }
    for (const one of kin) one.close.count = one.middle.count = one.shadow.count = 0
    horizon?.begin()
    for (const cell of order) {
      const { distance } = cell
      const shaded = distance < 130
      const seen = distance < this.#reach && view.box(cell, MARGIN + distance * 0.022)
      if (!seen && !shaded && !horizon) continue
      for (const chunk of cell.chunks) {
        const one = kin[chunk.species]
        const { data } = one
        const end = (chunk.start + chunk.count) * STRIDE
        const outer = one.far + one.softFar + STEP
        const inner = one.far - one.softFar - STEP
        if (seen && distance * zoom > outer * 1.4) {
          if (horizon && one.mark >= 0) for (let at = chunk.start * STRIDE; at < end; at += STRIDE) horizon.show(one.mark, data, at)
        } else if (seen || shaded) {
          for (let at = chunk.start * STRIDE; at < end; at += STRIDE) {
            const x = data[at]
            const y = data[at + 1]
            const z = data[at + 2]
            const scale = data[at + 3]
            const dx = x - eye.x
            const dy = y - eye.y
            const dz = z - eye.z
            const real = Math.sqrt(dx * dx + dy * dy + dz * dz)
            if (seen) {
              const away = (real * zoom) / Math.max(scale, 0.2)
              if (away > inner && horizon && one.mark >= 0) horizon.show(one.mark, data, at)
              if (away < outer && view.ball(x, y + one.center * scale, z, one.radius * scale + MARGIN + real * 0.022)) {
                if (away < one.near + one.soft + STEP) one.close.push(data, at)
                if (away > one.near - one.soft - STEP) one.middle.push(data, at)
              }
            }
            const sx = x - aim.x
            const sz = z - aim.z
            if (sx * sx + sz * sz < one.shade * one.shade) one.shadow.push(data, at)
          }
        }
        if (horizon && one.mark >= 0) horizon.cast(one.mark, data, chunk, cell, aim, one.shade)
      }
    }
    for (const one of kin) {
      one.close.flush()
      one.middle.flush()
      one.shadow.flush()
    }
    horizon?.end()
  }

  counts() {
    const total = { close: 0, middle: 0, shadow: 0, far: this.#horizon?.count ?? 0, shaded: this.#horizon?.shaded ?? 0 }
    for (const one of this.#kin) {
      total.close += one.close.count
      total.middle += one.middle.count
      total.shadow += one.shadow.count
    }
    return { ...total, cells: this.#order.length, cell: CELL }
  }

  dispose() {
    this.group.removeFromParent()
    for (const one of this.#kin) for (const batch of [one.close, one.middle, one.shadow]) batch.dispose()
    this.#horizon?.dispose()
    for (const material of this.#materials) material.dispose()
    this.#library.dispose()
  }
}
