import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cameraViewMatrix, clamp, color, dot, float, floor, hash, mix, normalMap, normalWorld, normalWorldGeometry, normalize, output, positionView, positionWorld, pow, reflect, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl'
import type { WorldMaps } from '../terrain/maps'
import type { Surface } from '../types'
import { solid } from './assets'
import { flicker, traceScene } from './backdrop'
import type { Ctx } from './context'
import { uNight, uWet } from './uniforms'
import table from '@shared/materials.json'

export interface MaterialSpec {
  tex?: string
  size?: number
  tint?: string
  color?: string
  rough?: number
  metal?: number
  emissive?: string
  power?: number
  lit?: 'night' | 'always'
  kind?: 'glass' | 'screen' | 'mirror' | 'cliff' | 'turf'
  opacity?: number
  snow?: number
  shine?: number
  double?: boolean
  surface: Surface
}

export interface MaterialOptions {
  shade?: boolean
  light?: boolean
  snowy?: boolean
}

export const LIGHT_RANGE = 8
const VIVID = 1.7
export const SPECS = table as unknown as Record<string, MaterialSpec>

export class Materials {
  #ctx: Ctx
  #maps: WorldMaps
  #noise: THREE.Texture
  #made = new Map<string, THREE.Material>()
  coat: ((name: 'cliff' | 'turf', shade: boolean) => THREE.Material) | null = null
  #sets = new Map<string, [THREE.Texture, THREE.Texture, THREE.Texture]>()

  static async create(ctx: Ctx, maps: WorldMaps) {
    return new Materials(ctx, maps, await ctx.assets.texture('tex/noise.webp').catch(() => solid(128, 128, 128, 128)))
  }

  private constructor(ctx: Ctx, maps: WorldMaps, noise: THREE.Texture) {
    this.#ctx = ctx
    this.#maps = maps
    this.#noise = noise
  }

  async load(names: Iterable<string>) {
    const ids = new Set<string>()
    for (const name of names) {
      const id = SPECS[name]?.tex
      if (id && !this.#sets.has(id)) ids.add(id)
    }
    await Promise.all(
      [...ids].map(async (id) => {
        const { assets, quality } = this.#ctx
        const anisotropy = quality.mobile ? 4 : 8
        const set = await Promise.all([assets.texture(`tex/${id}_c.ktx2`, { srgb: true, anisotropy }), assets.texture(`tex/${id}_n.ktx2`, { anisotropy }), assets.texture(`tex/${id}_a.ktx2`, { anisotropy: 4 })]).catch(() => null)
        if (set) this.#sets.set(id, set)
      })
    )
  }

  get(name: string, options: MaterialOptions = {}): THREE.Material {
    const key = `${name}|${options.shade ? 1 : 0}${options.light ? 1 : 0}${options.snowy ? 1 : 0}`
    const known = this.#made.get(key)
    if (known) return known
    const spec = SPECS[name]
    if (!spec) throw new Error(`material fora da tabela: ${name}`)
    const earthy = spec.kind === 'cliff' || spec.kind === 'turf'
    const material = earthy && this.coat ? this.coat(spec.kind as 'cliff' | 'turf', !!options.shade) : spec.kind === 'glass' ? this.#glass(spec, options) : this.#solid(spec, options)
    material.name = name
    this.#made.set(key, material)
    return material
  }

  #glass(spec: MaterialSpec, options: MaterialOptions) {
    const material = new THREE.MeshPhysicalNodeMaterial({ color: spec.color, roughness: spec.rough ?? 0.05, metalness: 0, transparent: true, opacity: spec.opacity ?? 0.3, ior: 1.5, depthWrite: (spec.opacity ?? 0.3) > 0.8 })
    material.userData.baked = !!options.light
    return material
  }

  #power(spec: MaterialSpec) {
    const { r, g, b } = new THREE.Color(spec.emissive)
    const vivid = Math.max(r, g, b) - Math.min(r, g, b) > 0.75
    return vivid ? Math.min(spec.power ?? 1, VIVID) : (spec.power ?? 1)
  }

  #solid(spec: MaterialSpec, options: MaterialOptions) {
    const material = new THREE.MeshStandardNodeMaterial()
    material.userData.baked = !!options.light
    if (spec.double) material.side = THREE.DoubleSide
    const set = spec.tex ? this.#sets.get(spec.tex) : undefined
    const at = uv().div(spec.size ?? 2)
    const mottled = (texture as any)(this.#noise, positionWorld.xz.add(positionWorld.y.mul(vec2(0.71, 0.43))).div(11)).r
    let tone: any = (color as any)(spec.color ?? spec.tint ?? '#ffffff')
    let rough: any = float(spec.rough ?? 0.8)
    let metal: any = float(spec.metal ?? 0)
    let shade: any = float(1)
    if (set) {
      const [c, n, a] = set
      const arm = (texture as any)(a, at)
      tone = (texture as any)(c, at).rgb.mul(tone).mul(mix(float(0.86), float(1.12), mottled))
      rough = spec.rough === undefined ? arm.g : mix(arm.g, float(spec.rough), 0.7)
      metal = spec.metal ? arm.b.max(0.6).mul(spec.metal) : float(0)
      shade = arm.r
      material.normalNode = (normalMap as any)((texture as any)(n, at), vec2(1, -1))
    } else if (!spec.emissive) {
      tone = tone.mul(mix(float(0.94), float(1.05), mottled))
      rough = clamp(rough.add(mottled.sub(0.5).mul(0.12)), 0.02, 1)
    }
    if (options.snowy || spec.snow) {
      const up = normalWorldGeometry.y
      const fall = this.#maps.snow(positionWorld.xz)
      const cover = smoothstep(0.62, 0.9, up.add(mottled.sub(0.5).mul(0.7))).mul(fall).mul(spec.snow ? spec.snow * 1.6 : 0.82).toVar()
      tone = mix(tone, vec3(0.8, 0.85, 0.93), cover)
      rough = mix(rough, float(0.78), cover)
      metal = metal.mul(cover.oneMinus())
    }
    const soak = uWet.mul(smoothstep(0.35, 0.9, normalWorld.y)).mul(spec.surface === 'stone' || spec.surface === 'asphalt' ? 1 : 0.25)
    rough = mix(rough, rough.mul(0.45), soak)
    let glow: any = vec3(0)
    if (options.shade || options.light) {
      const light = (attribute as any)('color', 'vec4')
      shade = shade.mul(light.a)
      if (options.light) glow = tone.mul(light.rgb.mul(light.rgb)).mul(LIGHT_RANGE)
    }
    if (spec.emissive) {
      const power = spec.lit === 'night' ? smoothstep(0.12, 0.6, uNight).mul(this.#power(spec)) : float(this.#power(spec))
      const cell = floor(positionWorld.xz.mul(0.62)).add(floor(positionWorld.y.mul(0.4)).mul(17))
      const variety = spec.lit === 'night' && spec.power! < 5 ? mix(float(0.28), float(1.25), (hash as any)(cell.x.mul(13.1).add(cell.y.mul(71.7)))) : float(1)
      glow = glow.add((color as any)(spec.emissive).mul(power).mul(variety))
    }
    material.colorNode = tone
    material.roughnessNode = clamp(rough, 0.03, 1)
    material.metalnessNode = metal
    material.aoNode = shade
    material.emissiveNode = glow
    if (spec.shine && this.#ctx.quality.reflections) this.#polish(material, spec.shine)
    return material
  }

  #polish(material: THREE.MeshStandardNodeMaterial, shine: number) {
    const view = normalize(cameraPosition.sub(positionWorld)).toVar()
    const grain = normalWorld.sub(normalWorldGeometry).mul(0.35)
    const face = normalize(normalWorldGeometry.add(grain)).toVar()
    const ray = reflect(view.negate(), face)
    const towards = normalize(cameraViewMatrix.mul(vec4(ray, 0)).xyz)
    const scene = (traceScene as any)(positionView, towards, flicker())
    const facing = clamp(dot(view, face), 0, 1)
    const fresnel = float(0.05).add((pow as any)(facing.oneMinus(), 5).mul(0.95))
    const flat = smoothstep(0.9, 0.98, normalWorldGeometry.y)
    material.outputNode = vec4((output as any).rgb.add(scene.rgb.mul(scene.a).mul(fresnel).mul(shine).mul(flat)), 1)
    material.transparent = true
    material.depthWrite = true
    material.userData.order = -30
  }

  dispose() {
    for (const material of this.#made.values()) material.dispose()
    this.#made.clear()
  }
}
