import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cameraViewMatrix, clamp, dot, float, floor, hash, max, mix, normalMap, normalWorld, normalWorldGeometry, normalize, output, positionView, positionWorld, pow, reflect, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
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

interface TextureSet {
  color: THREE.Texture
  normal: THREE.Texture
  arm: THREE.Texture
}

interface Look {
  set: TextureSet
  size: number
  tint: THREE.Color
  rough: number
  hold: number
  metal: number
  soak: number
  snow: number
  glow: THREE.Color
  power: number
  dusk: number
  vary: number
  shine: number
}

interface Family {
  kind: 'mapped' | 'plain' | 'glow'
  shade: boolean
  light: boolean
  snowy: boolean
  shine: boolean
}

export const LIGHT_RANGE = 8
const LIGHT_KNEE = 2.4
const VIVID = 1.7
export const SPECS = table as unknown as Record<string, MaterialSpec>

const own = (node: any, pick: (look: Look) => any) =>
  node.onObjectUpdate(({ material }: any) => {
    const look = material.userData.look as Look | undefined
    return look && pick(look)
  })

export class Materials {
  coat: ((name: 'cliff' | 'turf', shade: boolean) => THREE.Material) | null = null
  #ctx: Ctx
  #maps: WorldMaps
  #noise: THREE.Texture
  #blank: TextureSet
  #made = new Map<string, THREE.Material>()
  #families = new Map<string, Partial<THREE.MeshStandardNodeMaterial>>()
  #sets = new Map<string, TextureSet>()

  static async create(ctx: Ctx, maps: WorldMaps) {
    return new Materials(ctx, maps, await ctx.assets.texture('tex/noise.webp').catch(() => solid(128, 128, 128, 128)))
  }

  private constructor(ctx: Ctx, maps: WorldMaps, noise: THREE.Texture) {
    this.#ctx = ctx
    this.#maps = maps
    this.#noise = noise
    this.#blank = { color: solid(255, 255, 255, 255, true), normal: solid(128, 128, 255), arm: solid(255, 200, 0) }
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
        if (set) this.#sets.set(id, { color: set[0], normal: set[1], arm: set[2] })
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
    const set = spec.tex ? this.#sets.get(spec.tex) : undefined
    const family: Family = {
      kind: set ? 'mapped' : spec.emissive ? 'glow' : 'plain',
      shade: !!(options.shade || options.light),
      light: !!options.light,
      snowy: !!(options.snowy || spec.snow),
      shine: !!spec.shine && this.#ctx.quality.reflections
    }
    const look: Look = {
      set: set ?? this.#blank,
      size: 1 / (spec.size ?? 2),
      tint: new THREE.Color(spec.color ?? spec.tint ?? '#ffffff'),
      rough: spec.rough ?? 0.8,
      hold: spec.rough === undefined ? 0 : 0.7,
      metal: spec.metal ?? 0,
      soak: spec.surface === 'stone' || spec.surface === 'asphalt' ? 1 : 0.25,
      snow: spec.snow ? spec.snow * 1.6 : 0.82,
      glow: new THREE.Color(spec.emissive ?? '#000000'),
      power: spec.emissive ? this.#power(spec) : 0,
      dusk: spec.lit === 'night' ? 1 : 0,
      vary: spec.lit === 'night' && (spec.power ?? 1) < 5 ? 1 : 0,
      shine: spec.shine ?? 0
    }
    const material = new THREE.MeshStandardNodeMaterial()
    Object.assign(material, this.#family(family))
    material.userData.look = look
    material.userData.baked = family.light
    if (spec.double) material.side = THREE.DoubleSide
    if (family.shine) {
      material.transparent = true
      material.depthWrite = true
      material.userData.order = -30
    }
    return material
  }

  #family(family: Family) {
    const key = Object.values(family).join()
    let nodes = this.#families.get(key)
    if (!nodes) this.#families.set(key, (nodes = this.#draw(family)))
    return nodes
  }

  #draw({ kind, shade: shaded, light: lit, snowy, shine }: Family): Partial<THREE.MeshStandardNodeMaterial> {
    const number = (pick: (look: Look) => number) => own(uniform(0), pick)
    const tinted = (pick: (look: Look) => THREE.Color) => own(uniform(new THREE.Color()), pick)
    const at = uv().mul(number((look) => look.size))
    const map = (part: keyof TextureSet) => own((texture as any)(this.#blank[part], at), (look) => look.set[part])
    const mottled = (texture as any)(this.#noise, positionWorld.xz.add(positionWorld.y.mul(vec2(0.71, 0.43))).div(11)).r
    const nodes: Partial<THREE.MeshStandardNodeMaterial> = {}
    let tone: any = tinted((look) => look.tint)
    let rough: any = number((look) => look.rough)
    let metal: any = number((look) => look.metal)
    let shade: any = float(1)
    if (kind === 'mapped') {
      const arm = map('arm')
      tone = map('color').rgb.mul(tone).mul(mix(float(0.86), float(1.12), mottled))
      rough = mix(arm.g, rough, number((look) => look.hold))
      metal = arm.b.max(0.6).mul(metal)
      shade = arm.r
      nodes.normalNode = (normalMap as any)(map('normal'), vec2(1, -1))
    } else if (kind === 'plain') {
      tone = tone.mul(mix(float(0.94), float(1.05), mottled))
      rough = clamp(rough.add(mottled.sub(0.5).mul(0.12)), 0.02, 1)
    }
    if (snowy) {
      const up = normalWorldGeometry.y
      const fall = this.#maps.snow(positionWorld.xz)
      const cover = smoothstep(0.62, 0.9, up.add(mottled.sub(0.5).mul(0.7))).mul(fall).mul(number((look) => look.snow)).toVar()
      tone = mix(tone, vec3(0.8, 0.85, 0.93), cover)
      rough = mix(rough, float(0.78), cover)
      metal = metal.mul(cover.oneMinus())
    }
    const soak = uWet.mul(smoothstep(0.35, 0.9, normalWorld.y)).mul(number((look) => look.soak))
    rough = mix(rough, rough.mul(0.45), soak)
    let glow: any = vec3(0)
    if (shaded) {
      const light = (attribute as any)('color', 'vec4')
      shade = shade.mul(light.a)
      if (lit) {
        const near = light.rgb.mul(light.rgb).mul(LIGHT_RANGE).toVar()
        glow = tone.mul(near).div(max(near.r, near.g, near.b).div(LIGHT_KNEE).add(1))
      }
    }
    if (kind === 'glow') {
      const cell = floor(positionWorld.xz.mul(0.62)).add(floor(positionWorld.y.mul(0.4)).mul(17))
      const variety = mix(float(0.28), float(1.25), (hash as any)(cell.x.mul(13.1).add(cell.y.mul(71.7))))
      const power = number((look) => look.power).mul(mix(float(1), smoothstep(0.12, 0.6, uNight), number((look) => look.dusk)))
      glow = glow.add(tinted((look) => look.glow).mul(power).mul(mix(float(1), variety, number((look) => look.vary))))
    }
    nodes.colorNode = tone
    nodes.roughnessNode = clamp(rough, 0.03, 1)
    nodes.metalnessNode = metal
    nodes.aoNode = shade
    nodes.emissiveNode = glow
    if (shine) nodes.outputNode = this.#polish(number((look) => look.shine))
    return nodes
  }

  #polish(shine: any) {
    const view = normalize(cameraPosition.sub(positionWorld)).toVar()
    const grain = normalWorld.sub(normalWorldGeometry).mul(0.35)
    const face = normalize(normalWorldGeometry.add(grain)).toVar()
    const ray = reflect(view.negate(), face)
    const towards = normalize(cameraViewMatrix.mul(vec4(ray, 0)).xyz)
    const scene = (traceScene as any)(positionView, towards, flicker())
    const facing = clamp(dot(view, face), 0, 1)
    const fresnel = float(0.05).add((pow as any)(facing.oneMinus(), 5).mul(0.95))
    const flat = smoothstep(0.9, 0.98, normalWorldGeometry.y)
    return vec4((output as any).rgb.add(scene.rgb.mul(scene.a).mul(fresnel).mul(shine).mul(flat)), 1)
  }

  dispose() {
    for (const material of this.#made.values()) material.dispose()
    this.#made.clear()
    this.#families.clear()
  }
}
