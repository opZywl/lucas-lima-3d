import * as THREE from 'three/webgpu'
import { SHADE_ONLY } from '../sky/shadows'
import { Discard, Fn, If, atan, cos, cross, dFdx, dFdy, dot, float, fract, int, length, mix, positionGeometry, positionPrevious, property, sin, smoothstep, texture, transformNormalToView, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import table from '@shared/vegetation.json'
import type { Ctx } from '../core/context'
import { shared, sharedArray, uSunDirection, uWind } from '../core/uniforms'
import type { Tier } from '../types'
import { Batch, STRIDE } from './batch'
import type { Cell, Chunk, Planted } from './cells'
import type { Atlas } from './library'
import { LeafMaterial, glowColor } from './light'
import { grain, place, reachOf, trait, uEye, unpackTone } from './nodes'
import { SNOW } from './surface'
import { SPECIES, type Group, type Species } from './species'
import { gust } from './wind'

interface Sheet {
  azimuths: number
  elevations: [number, number]
  frames: [number, number, number, number][]
}

const REACH: Record<Tier, number> = { low: 62, medium: 165, high: 330, ultra: 540 }
const GLOW: Record<Group, number> = { conifer: 0.95, broadleaf: 1.15, tropical: 1.05 }
const TURN = Math.PI * 2

export interface Limits {
  far: number
  soft: number
}

export class Horizon {
  readonly meshes: THREE.Mesh[] = []
  readonly #index = new Map<Species, number>()
  readonly #far: Batch
  readonly #shade: Batch
  readonly #materials: THREE.Material[] = []
  readonly #reach: number

  static async create(ctx: Ctx, planted: Planted, limits: (name: Species) => Limits, view: number): Promise<Horizon | null> {
    const names = planted.names.filter((name) => SPECIES[name].lod.impostor)
    const sheet = (table.atlas as any).impostor as Sheet | undefined
    if (!names.length || !sheet) return null
    const [color, normal] = await Promise.all([ctx.assets.texture('vegetation/far_color.ktx2', { srgb: true, repeat: false, anisotropy: 2 }), ctx.assets.texture('vegetation/far_normal.ktx2', { repeat: false, anisotropy: 1 })])
    return new Horizon(ctx, planted, names, sheet, { color, normal }, limits, view)
  }

  private constructor(ctx: Ctx, planted: Planted, names: Species[], sheet: Sheet, atlas: Atlas & { normal: THREE.Texture }, limits: (name: Species) => Limits, view: number) {
    names.forEach((name, i) => this.#index.set(name, i))
    const total = planted.names.reduce((sum, name, i) => sum + (this.#index.has(name) ? planted.data[i].length / STRIDE : 0), 0)
    this.#far = new Batch(total)
    this.#shade = new Batch(total)
    this.#reach = REACH[ctx.quality.tier]
    const shape = names.map((name) => {
      const one = SPECIES[name].lod.impostor!
      return new THREE.Vector4(one.half, one.low, one.high, one.plain)
    })
    const extra = names.map((name) => {
      const { far, soft } = limits(name)
      return new THREE.Vector4(SPECIES[name].lod.impostor!.snowy, far - soft, far + soft, GLOW[SPECIES[name].group])
    })
    const shapes: any = sharedArray(shape as any, 'vec4')
    const extras: any = sharedArray(extra as any, 'vec4')
    const frames: any = sharedArray(sheet.frames.map((r) => new THREE.Vector4(...r)) as any, 'vec4')
    const low = THREE.MathUtils.degToRad(sheet.elevations[0])
    const high = THREE.MathUtils.degToRad(sheet.elevations[1])
    const vUv: any = varyingProperty('vec4', 'vFarUv')
    const vTurn: any = varyingProperty('vec4', 'vFarTurn')
    const vLook: any = varyingProperty('vec4', 'vFarLook')
    const vTone: any = varyingProperty('vec3', 'vFarTone')

    const card = (sun: boolean) =>
      (Fn as any)((builder: any) => {
        const kind = int(trait.w.floor()).toVar()
        const dice = fract(trait.w).toVar()
        const form = shapes.element(kind).toVar()
        const more = extras.element(kind).toVar()
        const scale = place.w
        const middle = place.xyz.add(vec3(0, form.y.add(form.z).mul(0.5).mul(scale), 0)).toVar()
        const toward = (sun ? (uSunDirection as any) : uEye.sub(middle)).toVar()
        const climb = (atan as any)(toward.y, length(toward.xz).max(0.001)).toVar()
        const lifted = climb.greaterThan(sun ? float(0.36) : dice.mul(0.16).add(0.27)).toVar()
        const tilt = lifted.select(float(high), float(low)).toVar()
        const azimuth = (atan as any)(toward.x, toward.z).toVar()
        const st = sin(tilt).toVar()
        const ct = cos(tilt).toVar()
        const sa = sin(azimuth).toVar()
        const ca = cos(azimuth).toVar()
        const right = vec3(ca, 0, sa.negate())
        const facing = vec3(sa.mul(ct), st, ca.mul(ct))
        const up = (cross as any)(facing, right)
        const corner = positionGeometry as any
        const tall = form.z.sub(form.y).mul(ct).add(form.x.mul(2).mul(st))
        const point = middle.add(right.mul(corner.x.mul(2).mul(form.x).mul(scale))).add(up.mul(corner.y.mul(tall).mul(scale))).toVar()
        const loose = corner.y.add(0.5).toVar()
        point.xz.addAssign((uWind as any).xz.mul(gust(place.xz)).mul(loose.mul(loose)).mul(0.22).mul(scale))
        if (sun) point.subAssign((uSunDirection as any).mul(form.x.mul(0.6).mul(scale)))
        const turn = fract(azimuth.sub(trait.x).div(TURN)).mul(sheet.azimuths).toVar()
        const whole = turn.floor().toVar()
        const snowy = more.x.greaterThanEqual(0).and(trait.z.greaterThan(dice.mul(0.7).add(0.12)))
        const base = (snowy as any).select(more.x, form.w).add((lifted as any).select(float(sheet.azimuths), float(0))).toVar()
        const count = float(sheet.azimuths)
        const pick = (step: any) => frames.element(int(base.add(step.sub(step.div(count).floor().mul(count))).add(0.5)))
        const first = pick(whole).toVar()
        const second = pick(whole.add(1)).toVar()
        const across = corner.x.add(0.5)
        const down = float(0.5).sub(corner.y)
        vUv.assign(vec4(mix(first.x, first.z, across), mix(first.y, first.w, down), mix(second.x, second.z, across), mix(second.y, second.w, down)))
        if (!sun) {
          const distance = reachOf(place.xyz, scale)
          const shown = smoothstep(more.y, more.z, distance).toVar()
          const lost = smoothstep(view * 0.86, view, length(place.xyz.sub(uEye)))
          vTurn.assign(vec4(sa, ca, st, ct))
          vLook.assign(vec4(fract(turn), shown.mul(lost.oneMinus()), (snowy as any).select(float(1), float(0)), more.w))
          vTone.assign(unpackTone(trait.y))
          point.assign((shown.lessThan(0.004) as any).select(middle, point))
          if (builder.needsPreviousData?.()) positionPrevious.assign(point)
        }
        return point
      })()

    const coordinate: any = property('vec2', 'farPick')
    const read = (map: THREE.Texture) => (texture as any)(map, coordinate).grad((dFdx as any)(vUv.xy), (dFdy as any)(vUv.xy))
    const material = new LeafMaterial()
    material.name = 'far trees'
    material.alphaTest = 0.5
    material.alphaToCoverage = true
    material.metalness = 0
    material.positionNode = card(false)
    material.colorNode = (Fn as any)(() => {
      const speck = grain().toVar()
      If(speck.greaterThanEqual(vLook.y), () => {
        Discard()
      })
      const other = fract(speck.mul(9.37).add(0.41))
      coordinate.assign((other.lessThan(smoothstep(0.28, 0.72, vLook.x)) as any).select(vUv.zw, vUv.xy))
      const texel = read(atlas.color).toVar()
      const light = dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722)).toVar()
      const middle = dot((texture as any)(atlas.color, coordinate).level(4).rgb, vec3(0.2126, 0.7152, 0.0722)).max(0.01)
      const high = texel.r.max(texel.g).max(texel.b)
      const low = texel.r.min(texel.g).min(texel.b)
      const white = smoothstep(0.5, 0.75, low.div(high.max(0.01))).mul(smoothstep(0.1, 0.28, light)).mul(vLook.z)
      const tone = mix(vTone.mul(mix(float(1), light.div(middle).clamp(0.4, 1.7), 0.45)), SNOW, white).toVar()
      glowColor.assign(tone.mul(vLook.w).mul(0.6).mul(white.oneMinus()))
      return vec4(tone, texel.a)
    })()
    material.normalNode = (Fn as any)(() => {
      const packed = read(atlas.normal)
      const x = packed.r.mul(2).sub(1).toVar()
      const y = packed.a.mul(2).sub(1).toVar()
      const z = float(1).sub(x.mul(x)).sub(y.mul(y)).max(0.01).sqrt()
      const right = vec3(vTurn.y, 0, vTurn.x.negate())
      const facing = vec3(vTurn.x.mul(vTurn.w), vTurn.z, vTurn.y.mul(vTurn.w))
      return (transformNormalToView as any)(right.mul(x).add((cross as any)(facing, right).mul(y)).add(facing.mul(z)).normalize())
    })()
    material.roughnessNode = float(0.86)
    material.aoNode = float(0.7)

    const shade = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
    shade.name = 'far shadow'
    shade.alphaTest = 0.5
    shade.positionNode = card(true)
    shade.colorNode = vec4(1, 1, 1, (texture as any)(atlas.color, vUv.xy).a)
    this.#materials.push(material, shade)

    const quad = new THREE.PlaneGeometry(1, 1)
    const far = this.#far.add(quad, material, 'far trees')
    far.receiveShadow = true
    const shadow = this.#shade.add(quad, shade, 'far shadow')
    shadow.castShadow = true
    shadow.layers.set(SHADE_ONLY)
    const drawn = shadow.geometry as THREE.InstancedBufferGeometry
    shadow.onBeforeRender = (_renderer, _scene, camera) => {
      const lens = camera as THREE.OrthographicCamera
      drawn.instanceCount = lens.isOrthographicCamera && lens.right > 40 ? this.#shade.count : 0
    }
    this.meshes.push(far, shadow)
  }

  get count() {
    return this.#far.count
  }

  get shaded() {
    return this.#shade.count
  }

  indexOf(name: Species) {
    return this.#index.get(name) ?? -1
  }

  begin() {
    this.#far.count = 0
    this.#shade.count = 0
  }

  show(index: number, data: Float32Array, at: number) {
    const batch = this.#far
    batch.push(data, at)
    batch.data[batch.count * STRIDE - 1] = index + data[at + 7] * 0.98
  }

  cast(index: number, data: Float32Array, chunk: Chunk, cell: Cell, aim: THREE.Vector3, from: number) {
    const reach = this.#reach
    if (from >= reach) return
    const nearX = Math.max(cell.min.x - aim.x, 0, aim.x - cell.max.x)
    const nearZ = Math.max(cell.min.z - aim.z, 0, aim.z - cell.max.z)
    if (nearX * nearX + nearZ * nearZ > reach * reach) return
    const batch = this.#shade
    const end = (chunk.start + chunk.count) * STRIDE
    for (let at = chunk.start * STRIDE; at < end; at += STRIDE) {
      const dx = data[at] - aim.x
      const dz = data[at + 2] - aim.z
      const away = dx * dx + dz * dz
      if (away < from * from || away > reach * reach) continue
      batch.push(data, at)
      batch.data[batch.count * STRIDE - 1] = index + data[at + 7] * 0.98
    }
  }

  end() {
    this.#far.flush()
    this.#shade.flush()
  }

  dispose() {
    this.#far.dispose()
    this.#shade.dispose()
    for (const material of this.#materials) material.dispose()
    this.meshes.length = 0
  }
}
