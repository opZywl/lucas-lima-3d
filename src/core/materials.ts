import * as THREE from 'three/webgpu'
import type { WorldMaps } from '../terrain/maps'
import type { Surface } from '../types'
import type { Ctx } from './context'
import { growing } from './grow'
import { BULB, LIGHT_RANGE, Matter } from './matter'
import { LINES, OWN, PAINTS, chalkOf, inkOf } from './palette'
import { strokeOf } from './strokes'
import table from '@shared/materials.json'

export interface MaterialSpec {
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
  surface: Surface
}

export { LIGHT_RANGE }
export const SPECS = table as unknown as Record<string, MaterialSpec>

const VIVID = 1.7
const EARTH = new Set(['cliff', 'turf'])
export class Materials {
  readonly matter: Matter
  coat: ((name: 'cliff' | 'turf', shade: boolean) => THREE.Material) | null = null
  readonly #rows = new Map<string, number>()
  readonly #made = new Map<string, THREE.Material>()

  constructor(_ctx: Ctx, maps: WorldMaps, noise: THREE.Texture, strokes: THREE.Texture) {
    this.matter = new Matter(maps, noise, strokes)
  }

  special(name: string) {
    const { kind, opacity = 1 } = SPECS[name] ?? {}
    return kind !== undefined && (EARTH.has(kind) || (kind === 'glass' && opacity < 0.8))
  }

  row(name: string, place = '') {
    const tint = OWN[place]?.[name]
    const key = `${name}|${tint ?? ''}`
    const known = this.#rows.get(key)
    if (known !== undefined) return known
    const row = this.matter.add(this.#look(name, tint))
    this.#rows.set(key, row)
    return row
  }

  span(name: string) {
    return PAINTS[name]?.[2] ?? 4
  }

  get(name: string): THREE.Material {
    const known = this.#made.get(name)
    if (known) return known
    const spec = SPECS[name]
    if (!spec) throw new Error(`material fora da tabela: ${name}`)
    const material = spec.kind && EARTH.has(spec.kind) && this.coat ? this.coat(spec.kind as 'cliff' | 'turf', true) : this.#glass(spec)
    material.name = name
    this.#made.set(name, material)
    return material
  }

  #glass(spec: MaterialSpec) {
    const material = new THREE.MeshPhysicalNodeMaterial({ color: spec.color, roughness: spec.rough ?? 0.05, metalness: 0, transparent: true, opacity: spec.opacity ?? 0.3, ior: 1.5, depthWrite: false })
    material.positionNode = growing()
    return material
  }

  #look(name: string, own?: string) {
    const spec = SPECS[name]
    if (!spec) throw new Error(`material fora da tabela: ${name}`)
    const paint = PAINTS[name]
    const tint = new THREE.Color(own ?? paint?.[0] ?? spec.color ?? spec.tint ?? '#ffffff')
    const [layer, usual] = strokeOf(paint?.[1] ?? '')
    const power = paint?.[3] ?? usual
    const lines = LINES[name]
    const glow = new THREE.Color(spec.emissive ?? '#000000')
    const vivid = Math.max(glow.r, glow.g, glow.b) - Math.min(glow.r, glow.g, glow.b) > 0.75
    if (spec.emissive) glow.multiplyScalar(vivid ? Math.min(spec.power ?? 1, VIVID) : (spec.power ?? 1))
    return {
      name,
      tint,
      ink: lines?.ink ? new THREE.Color(lines.ink) : inkOf(tint),
      chalk: lines?.chalk ? new THREE.Color(lines.chalk) : chalkOf(tint),
      layer,
      power,
      rough: spec.metal ? Math.min(spec.rough ?? 0.45, 0.45) : (spec.rough ?? 0.86),
      soak: spec.surface === 'stone' || spec.surface === 'asphalt' ? 1 : 0.25,
      snow: spec.snow ? spec.snow * 1.6 : 0.82,
      glow,
      dusk: spec.lit === 'night' ? 1 : 0,
      vary: name.startsWith('bulb') ? BULB : spec.lit === 'night' && (spec.power ?? 1) < 5 ? 1 : 0
    }
  }

  dispose() {
    for (const material of this.#made.values()) material.dispose()
    this.#made.clear()
    this.matter.dispose()
  }
}
