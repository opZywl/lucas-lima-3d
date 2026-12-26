import * as THREE from 'three/webgpu'
import { SHADE_ONLY } from '../sky/shadows'
import type { Ctx } from '../core/context'
import { uFocus } from '../core/uniforms'
import type { Frame, Tier } from '../types'
import { Batch, STRIDE } from './batch'
import { CELL, View, plant, type Cell, type Planted, type SnowSource, type ToneSource } from './cells'
import { PlantLibrary } from './library'
import { bandOf, leafMaterial, shadowMaterial } from './materials'
import { uEye, uZoom } from './nodes'
import type { Placements } from './placements'
import { SPECIES, motionOf, type Species } from './species'

export type { Placements }

export interface VegetationOptions {
  snow?: SnowSource
  tone?: ToneSource
  viewDistance?: number
}

const DETAIL: Record<Tier, number> = { low: 0.5, medium: 0.75, high: 1, ultra: 1.25 }
const SHADOW: Record<Tier, number> = { low: 26, medium: 42, high: 62, ultra: 84 }
const DIM: Record<Tier, number> = { low: 62, medium: 165, high: 330, ultra: 540 }
const TREE_FADE = 0.08
const STEP = 0.7
const MARGIN = 2.2

interface Kindred {
  name: Species
  data: Float32Array
  near: number
  far: number
  soft: number
  softFar: number
  center: number
  radius: number
  shade: number
  close: Batch
  middle: Batch
  distant: Batch | null
  shadow: Batch
  dim: Batch | null
}

const batches = (one: Kindred) => [one.close, one.middle, one.distant, one.shadow, one.dim].filter(Boolean) as Batch[]

export class Vegetation {
  readonly group = new THREE.Group()
  readonly planted: Planted
  #ctx: Ctx
  #library: PlantLibrary
  #view = new View()
  #kin: Kindred[] = []
  #order: Cell[]
  #materials: THREE.Material[] = []
  #reach: number
  #dim: number
  #size = new THREE.Vector2()

  static async create(ctx: Ctx, placements: Placements, options: VegetationOptions = {}): Promise<Vegetation> {
    return new Vegetation(ctx, plant(placements, options.snow, options.tone), await PlantLibrary.create(ctx), options)
  }

  private constructor(ctx: Ctx, planted: Planted, library: PlantLibrary, options: VegetationOptions) {
    this.#ctx = ctx
    this.#library = library
    this.planted = planted
    this.#order = planted.cells.slice()
    this.#reach = options.viewDistance ?? ctx.quality.viewDistance
    this.group.name = 'vegetation'
    const { tier } = ctx.quality
    const detail = DETAIL[tier]
    this.#dim = DIM[tier]
    const snow = planted.data.some((data) => {
      for (let at = 6; at < data.length; at += STRIDE) if (data[at] > 0.02) return true
      return false
    })
    const dressed = [false, true].map((push) => ({ leaf: leafMaterial(library.sheet, { snow, push }), shade: shadowMaterial(library.sheet, push) }))
    for (const { leaf, shade } of dressed) this.#materials.push(leaf, shade)
    planted.names.forEach((name, i) => {
      const info = SPECIES[name]
      const tree = info.kind === 'tree'
      const total = planted.data[i].length / STRIDE
      const near = info.lod.near * detail
      const far = info.lod.far * (tree ? detail : Math.min(1, detail))
      const soft = near * 0.12
      const softFar = far * (tree ? TREE_FADE : 0.16)
      const { leaf, shade } = dressed[tree ? 0 : 1]
      const { lean, branch, flutter } = motionOf(name)
      const sway = new THREE.Vector4(lean, branch, flutter, 1)
      const crown = new THREE.Vector2(info.height * (tree ? 0.64 : 0.5), info.crownRadius + (tree ? 1.2 : 0.4))
      const first = bandOf(0, near, soft)
      const second = bandOf(near, far, softFar)
      second.x = near - soft
      const third = bandOf(far, this.#reach, this.#reach * 0.07)
      third.x = far - softFar
      const show = (lod: number, limits: THREE.Vector4) => {
        const batch = new Batch(total)
        const mesh = batch.add(library.part(name, lod)!, leaf, `${name} ${lod}`)
        mesh.userData.band = limits
        mesh.userData.motion = sway
        mesh.userData.crown = crown
        mesh.receiveShadow = true
        mesh.castShadow = false
        this.group.add(mesh)
        return batch
      }
      const cast = (lod: number) => {
        const batch = new Batch(total)
        const mesh = batch.add(library.part(name, lod)!, shade, `${name} shadow ${lod}`)
        mesh.userData.motion = sway
        mesh.castShadow = true
        mesh.receiveShadow = false
        mesh.layers.set(SHADE_ONLY)
        this.group.add(mesh)
        return batch
      }
      this.#kin.push({
        name,
        data: planted.data[i],
        near,
        far,
        soft,
        softFar,
        center: info.height * 0.5,
        radius: Math.hypot(info.height * 0.5, info.crownRadius) + 0.6,
        shade: (info.kind === 'plant' ? 0.45 : info.kind === 'bush' ? 0.65 : 1) * SHADOW[tier],
        close: show(0, first),
        middle: show(1, second),
        distant: tree ? show(2, third) : null,
        shadow: cast(1),
        dim: tree ? cast(2) : null
      })
    })
    for (const one of this.#kin) for (const batch of batches(one)) batch.flush()
    this.update({ dt: 0, time: 0 })
  }

  update(_frame: Frame) {
    const { camera, renderer } = this.#ctx
    camera.updateMatrixWorld()
    const view = this.#view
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
    const dim = this.#dim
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
    for (const one of kin) for (const batch of batches(one)) batch.count = 0
    for (const cell of order) {
      const { distance } = cell
      const shaded = distance < 130
      const seen = distance < this.#reach && view.box(cell, MARGIN + distance * 0.022)
      const cast = this.#near(cell, aim) < dim
      if (!seen && !shaded && !cast) continue
      for (const chunk of cell.chunks) {
        const one = kin[chunk.species]
        const { data } = one
        const end = (chunk.start + chunk.count) * STRIDE
        const outer = one.far + one.softFar + STEP
        const inner = one.far - one.softFar - STEP
        if (seen && distance * zoom > outer * 1.4) {
          if (one.distant) for (let at = chunk.start * STRIDE; at < end; at += STRIDE) one.distant.push(data, at)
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
              if (away > inner) one.distant?.push(data, at)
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
        if (!cast || !one.dim) continue
        const from = one.shade * one.shade
        for (let at = chunk.start * STRIDE; at < end; at += STRIDE) {
          const sx = data[at] - aim.x
          const sz = data[at + 2] - aim.z
          const away = sx * sx + sz * sz
          if (away >= from && away < dim * dim) one.dim.push(data, at)
        }
      }
    }
    for (const one of kin) for (const batch of batches(one)) batch.flush()
  }

  #near(cell: Cell, aim: THREE.Vector3) {
    return Math.hypot(Math.max(cell.min.x - aim.x, 0, aim.x - cell.max.x), Math.max(cell.min.z - aim.z, 0, aim.z - cell.max.z))
  }

  counts() {
    const total = { close: 0, middle: 0, shadow: 0, far: 0, shaded: 0 }
    for (const one of this.#kin) {
      total.close += one.close.count
      total.middle += one.middle.count
      total.shadow += one.shadow.count
      total.far += one.distant?.count ?? 0
      total.shaded += one.dim?.count ?? 0
    }
    return { ...total, cells: this.#order.length, cell: CELL }
  }

  dispose() {
    this.group.removeFromParent()
    for (const one of this.#kin) for (const batch of batches(one)) batch.dispose()
    for (const material of this.#materials) material.dispose()
    this.#library.dispose()
  }
}
