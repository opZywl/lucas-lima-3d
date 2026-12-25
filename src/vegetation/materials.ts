import * as THREE from 'three/webgpu'
import { Discard, Fn, If, dot, float, int, mix, normalGeometry, positionGeometry, positionPrevious, positionWorld, property, texture, transformNormalToView, uv, vec3, vec4 } from 'three/tsl'
import { uWet, uWind } from '../core/uniforms'
import type { Atlas } from './library'
import { LeafMaterial, glowColor, throughLeaf } from './light'
import { detailNormal, facet, grain, motion, paint, place, reachOf, showing, spin, trait, uEye, vNormal, vPaint, vShow, vTrait } from './nodes'
import type { Group } from './species'
import { barkSurface, leafSurface } from './surface'
import { brush, gust, swing } from './wind'

const GLOW: Record<Group, [number, number, number]> = { conifer: [0.62, 0.86, 0.3], broadleaf: [1.1, 1.36, 0.42], tropical: [1.08, 1.3, 0.4] }
const ROUGH: Record<Group, number> = { conifer: 0.72, broadleaf: 0.56, tropical: 0.46 }

const scratch = (type: string, name: string): any => property(type as any, name)

export interface PlantLook {
  detail: boolean
  snow: boolean
}

export const standing = (push: boolean, shaded: boolean) =>
  (Fn as any)((builder: any) => {
    const scale = place.w
    const turned = spin((positionGeometry as any).mul(scale), trait.x).toVar()
    const root = place.xyz
    const blow = gust(root.xz).toVar()
    const world = root.add(turned).add(swing(turned, root, paint, motion, blow).mul(scale)).toVar()
    if (push) world.addAssign(brush(turned, root, paint.y))
    if (shaded) {
      vNormal.assign(spin(normalGeometry, trait.x))
      vTrait.assign(trait)
      vPaint.assign(paint)
      vShow.assign(showing(reachOf(root, scale)))
      const gone = vShow.x.lessThan(0.004).or(vShow.y.greaterThan(0.996))
      world.assign((gone as any).select(root, world))
    }
    if (builder.needsPreviousData?.()) positionPrevious.assign(world)
    return world
  })()

const cutout = () => {
  const speck = grain().toVar()
  If(speck.greaterThanEqual(vShow.x).or(speck.lessThan(vShow.y)), () => {
    Discard()
  })
}

export function leafMaterial(group: Group, atlas: Atlas, look: PlantLook, push: boolean) {
  const material = new LeafMaterial({ side: THREE.DoubleSide })
  material.name = `${group} leaf${push ? ' bending' : ''}`
  material.alphaTest = 0.5
  material.alphaToCoverage = true
  material.metalness = 0
  const covered: any = scratch('float', 'plantSnow')
  material.positionNode = standing(push, true)
  material.colorNode = (Fn as any)(() => {
    cutout()
    const side = facet(positionWorld).toVar()
    const turned = group === 'broadleaf' ? dot(side, uEye.sub(positionWorld).normalize()).abs() : null
    const { tone, alpha, cover } = leafSurface({ map: atlas.color, side, bent: vNormal, paint: vPaint, tint: vTrait.y, snow: look.snow ? vTrait.z : null, turned, hold: motion.w })
    covered.assign(cover)
    const glow = throughLeaf(tone, vec3(...GLOW[group])).mul(mix(float(0.35), float(1), vPaint.x))
    glowColor.assign(look.snow ? glow.mul(cover.mul(-0.9).add(1)) : glow)
    return vec4(tone, alpha)
  })()
  material.normalNode = (Fn as any)(() => {
    const base = vNormal
    if (!look.detail) return (transformNormalToView as any)(base.normalize())
    const map = (texture as any)(atlas.normal).sample(uv())
    const x = map.r.mul(2).sub(1).mul(1.5)
    const y = map.a.mul(2).sub(1).mul(1.5)
    return (transformNormalToView as any)(detailNormal(base, positionWorld, uv(), x, y))
  })()
  const matte = mix(float(ROUGH[group]), float(0.3), (uWet as any).mul(0.6))
  material.roughnessNode = look.snow ? mix(matte, float(0.8), covered) : matte
  material.aoNode = mix(float(0.16), float(1), vPaint.x)
  return material
}

export function barkMaterial(atlas: Atlas, look: PlantLook) {
  const material = new THREE.MeshStandardNodeMaterial()
  material.name = 'bark'
  material.metalness = 0
  material.positionNode = standing(false, true)
  const layer = int(vPaint.w.mul(8).add(0.5))
  const bump: any = scratch('vec3', 'plantFacing')
  material.colorNode = (Fn as any)(() => {
    cutout()
    if (look.detail) {
      const map = (texture as any)(atlas.normal).sample(uv()).depth(layer).toVar()
      bump.assign(detailNormal(vNormal, positionWorld, uv(), map.r.mul(2).sub(1).mul(1.2), map.a.mul(2).sub(1).mul(1.2)))
    } else bump.assign(vNormal.normalize())
    const lee = dot(bump.xz, (uWind as any).xz.normalize()).negate()
    const { tone } = barkSurface({ map: atlas.color, layer, bump, paint: vPaint, tint: vTrait.y, snow: look.snow ? vTrait.z : null, lee })
    return vec4(tone, 1)
  })()
  material.normalNode = (transformNormalToView as any)(bump)
  material.roughnessNode = float(0.9)
  material.aoNode = mix(float(0.3), float(1), vPaint.x)
  return material
}

export function shadowMaterial(atlas: Atlas, push: boolean) {
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  material.name = 'plant shadow'
  material.alphaTest = 0.5
  material.positionNode = standing(push, false)
  material.colorNode = vec4(1, 1, 1, (texture as any)(atlas.color).sample(uv()).a)
  return material
}

export const bandOf = (from: number, to: number, soft: number) => new THREE.Vector4(from > 0 ? from - soft : -2, from > 0 ? from + soft : -1, to - soft, to + soft)
