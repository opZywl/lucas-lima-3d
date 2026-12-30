import * as THREE from 'three/webgpu'
import { SHADE_ONLY } from '../sky/shadows'
import { Batch as Pieces } from '../biomes/batch'
import type { Ctx } from '../core/context'
import { uFocus } from '../core/uniforms'
import { NEAR, type Skyline } from '../terrain/skyline'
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
const GALE = 3.4
const SLIP = 3
const STRAY = 1.4

interface Kindred {
  name: Species
  data: Float32Array
  near: number
  far: number
  soft: number
  softFar: number
  center: number
  radius: number
  wide: number
  tall: number
  girth: number
  told: Int32Array
  shade: number
  close: Batch
  middle: Batch
  distant: Batch | null
  shadow: Batch
  dim: Batch | null
}

const room = (library: PlantLibrary, name: Species) => {
  let wide = 0
  let tall = 0
  for (let lod = 0; lod < 3; lod++) {
    const position = library.part(name, lod)?.attributes.position
    for (let i = 0; position && i < position.count; i++) {
      wide = Math.max(wide, Math.hypot(position.getX(i), position.getZ(i)))
      tall = Math.max(tall, position.getY(i))
    }
  }
  const { lean, branch, flutter } = motionOf(name)
  wide += (lean + branch) * GALE
  tall += (branch + flutter) * GALE
  return { wide, tall, girth: Math.hypot(wide, tall / 2) }
}

const STILL = new THREE.Matrix4().elements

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
  #known = -1
  #rings: THREE.OrthographicCamera[] = []
  #sorted = 0
  #around = new THREE.Vector3(Infinity, 0, 0)
  #light = new THREE.Vector3()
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
        mesh.onBeforeRender = (_renderer, _scene, camera) => {
          ;(mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#nearest(camera) ? batch.close : batch.count
        }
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
        ...room(library, name),
        told: new Int32Array(total),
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
    const moved = view.moved(camera, STEP) || this.#strayed()
    const { skyline } = Pieces
    const known = skyline ? skyline.stamp(view.eye.x, view.eye.y, view.eye.z) : -1
    if (!moved && known === this.#known) return
    this.#known = known
    this.#cull(zoom, skyline)
  }

  #nearest(camera: THREE.Camera) {
    const rings = this.#rings
    if (camera.userData.shade && !rings.includes(camera as THREE.OrthographicCamera)) {
      rings.push(camera as THREE.OrthographicCamera)
      rings.sort((a, b) => a.right - b.right)
    }
    return this.#sorted > 1 && camera === rings[0]
  }

  #strayed() {
    const rings = this.#rings
    if (!rings.length) return false
    const { elements } = rings[0].matrixWorldInverse
    const { x, y, z } = this.#light
    return this.#sorted !== rings.length || uFocus.value.distanceToSquared(this.#around) > STRAY * STRAY || x * elements[2] + y * elements[6] + z * elements[10] < 0.99995
  }

  #ask(one: Kindred, at: number, skyline: Skyline) {
    const { data } = one
    const scale = data[at + 3]
    const wide = one.wide * scale
    const hidden = skyline.hides(data[at] - wide, data[at + 2] - wide, data[at] + wide, data[at + 2] + wide, data[at + 1] + one.tall * scale)
    return (one.told[at / STRIDE] = hidden ? -skyline.edition : skyline.edition)
  }

  #cull(zoom: number, skyline: Skyline | null) {
    const view = this.#view
    const { eye } = view
    const kin = this.#kin
    const order = this.#order
    const focus = uFocus.value
    const dim = this.#dim
    const aim = focus.distanceToSquared(eye) < 14400 ? focus : eye
    const edition = skyline ? skyline.edition : 0
    const hidden = this.#known > 0 ? -edition : NaN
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
    for (const one of kin) for (const batch of batches(one)) batch.clear()
    const rings = this.#rings
    const many = (this.#sorted = rings.length)
    const light = many ? rings[0].matrixWorldInverse.elements : STILL
    const small = many > 1 ? rings[0].right + SLIP : -1
    const large = many ? rings[many - 1].right + SLIP : Infinity
    const across = light[0] * focus.x + light[4] * focus.y + light[8] * focus.z
    const above = light[1] * focus.x + light[5] * focus.y + light[9] * focus.z
    this.#around.copy(focus)
    this.#light.set(light[2], light[6], light[10])
    const cover = (batch: Batch, one: Kindred, at: number) => {
      const { data } = one
      const x = data[at]
      const z = data[at + 2]
      const scale = data[at + 3]
      const y = data[at + 1] + (one.tall / 2) * scale
      const off = Math.max(Math.abs(light[0] * x + light[4] * y + light[8] * z - across), Math.abs(light[1] * x + light[5] * y + light[9] * z - above)) - one.girth * scale
      if (off < small) batch.lead(data, at)
      else if (off < large) batch.push(data, at)
    }
    for (const cell of order) {
      const { distance } = cell
      const shaded = distance < 130
      const seen = distance < this.#reach && view.box(cell, MARGIN + distance * 0.022)
      const cast = this.#near(cell, aim) < dim
      if (!seen && !shaded && !cast) continue
      const whole = seen && view.within(cell)
      const slack = MARGIN + (distance + CELL * 2) * 0.022
      for (const chunk of cell.chunks) {
        const one = kin[chunk.species]
        const { data, told, center, radius } = one
        const end = (chunk.start + chunk.count) * STRIDE
        const outer = one.far + one.softFar + STEP
        const inner = one.far - one.softFar - STEP
        if (seen && distance * zoom > outer * 1.4) {
          if (one.distant)
            for (let at = chunk.start * STRIDE; at < end; at += STRIDE) {
              const answer = told[at / STRIDE]
              if (answer === hidden) continue
              const scale = data[at + 3]
              if (!whole && !view.ball(data[at], data[at + 1] + center * scale, data[at + 2], radius * scale + slack)) continue
              if (skyline && answer !== edition && -answer !== edition && this.#ask(one, at, skyline) === hidden) continue
              one.distant.push(data, at)
            }
        } else if (seen || shaded) {
          for (let at = chunk.start * STRIDE; at < end; at += STRIDE) {
            const x = data[at]
            const y = data[at + 1]
            const z = data[at + 2]
            const scale = data[at + 3]
            const answer = told[at / STRIDE]
            if (seen && answer !== hidden && (whole || view.ball(x, y + center * scale, z, radius * scale + slack))) {
              const dx = x - eye.x
              const dy = y - eye.y
              const dz = z - eye.z
              const real = Math.sqrt(dx * dx + dy * dy + dz * dz)
              const away = (real * zoom) / Math.max(scale, 0.2)
              const wanted = away < outer || one.distant !== null
              if (wanted && (!skyline || answer === edition || -answer === edition || real < NEAR + one.wide * scale || this.#ask(one, at, skyline) !== hidden)) {
                if (away > inner) one.distant?.push(data, at)
                if (away < one.near + one.soft + STEP) one.close.push(data, at)
                if (away < outer && away > one.near - one.soft - STEP) one.middle.push(data, at)
              }
            }
            const sx = x - aim.x
            const sz = z - aim.z
            if (sx * sx + sz * sz < one.shade * one.shade) cover(one.shadow, one, at)
          }
        }
        if (!cast || !one.dim) continue
        const from = one.shade * one.shade
        for (let at = chunk.start * STRIDE; at < end; at += STRIDE) {
          const sx = data[at] - aim.x
          const sz = data[at + 2] - aim.z
          const away = sx * sx + sz * sz
          if (away >= from && away < dim * dim) cover(one.dim, one, at)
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
