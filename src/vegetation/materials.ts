import * as THREE from 'three/webgpu'
import { Fn, cameraProjectionMatrix, cos, float, max, mix, normalGeometry, positionGeometry, property, sin, smoothstep, step, texture, transformNormalToView, uv, vec2, vec3, vec4 } from 'three/tsl'
import { PLANT } from '../core/palette'
import { sharedArray, uSunDirection, uWet } from '../core/uniforms'
import { LeafMaterial, duskShare, glowColor } from './light'
import { awayFrom, crown, hiding, motion, paint, parting, place, spin, trait, uZoom, unpackTone, vNormal, vPaint, vShade, vTrait } from './nodes'
import { brush, gust, swing } from './wind'

const SNOW: any = vec3(0.86, 0.93, 1)
const SHADE: any = vec3(0.6, 0.5, 0.86)
const SLOTS = 16
const BARK = 0.35
const KEPT = 0.35
const NEAR_RING = 0.016

const own: any = sharedArray(
  PLANT.map(([hex, share]) => {
    const { r, g, b } = new THREE.Color(hex)
    return new THREE.Vector4(r, g, b, share)
  }) as any,
  'vec4'
)

const scratch = (type: string, name: string): any => property(type as any, name)
const packed = (): any => uv().x.mul(SLOTS)
const spot = (): any => vec2(packed().fract(), uv().y.oneMinus())
const leaf = (map: THREE.Texture): any => (texture as any)(map).sample(spot())

export const standing = (push: boolean, shaded: boolean) =>
  (Fn as any)(() => {
    const scale = place.w
    const turned = spin((positionGeometry as any).mul(scale), trait.x).toVar()
    const root = place.xyz
    const away = awayFrom(root).toVar()
    const calm = shaded ? float(1) : step(NEAR_RING, (cameraProjectionMatrix as any).element(0).x)
    const sway = swing(turned, root, paint, motion, gust(root.xz), smoothstep(110, 40, away)).mul(scale)
    const world = root.add(turned).add(sway.mul(calm)).toVar()
    if (push) world.addAssign(brush(turned, root, paint.y).mul(calm))
    if (shaded) {
      const hue = own.element(packed().floor().toInt()).toVar()
      vNormal.assign(spin(normalGeometry, trait.x))
      vTrait.assign(vec4(mix(hue.rgb, unpackTone(trait.y), hue.a), trait.z))
      vPaint.assign(vec4(paint.x, hue.a, paint.zw))
      const hidden = hiding(away.mul(uZoom).div(scale.max(0.2))).toVar()
      const heart = root.add(vec3(0, crown.x.mul(scale), 0))
      const open = (mix as any)(heart, root.add(turned), KEPT).add((uSunDirection as any).mul(crown.y.mul(scale)))
      const bark = world.add((uSunDirection as any).mul(BARK))
      const leafy = smoothstep(0, 0.3, hue.a).toVar()
      vShade.assign(vec4((mix as any)(bark, open, leafy), max(hidden, parting(world, leafy))))
      world.assign(hidden.greaterThan(0.998).select(root, world))
    }
    return world
  })()

export function leafMaterial(map: THREE.Texture, look: { snow: boolean; push: boolean }) {
  const material = new LeafMaterial({ side: THREE.DoubleSide })
  material.name = `leaf${look.push ? ' bending' : ''}`
  material.alphaTest = 0.5
  material.alphaToCoverage = true
  material.metalness = 0
  const facing: any = scratch('vec3', 'leafFacing')
  const covered: any = scratch('float', 'leafSnow')
  material.positionNode = standing(look.push, true)
  ;(material as any).receivedShadowPositionNode = vShade.xyz
  material.colorNode = (Fn as any)(() => {
    const cut = leaf(map).toVar()
    const dice = cut.r
    const worn = smoothstep(dice.mul(0.6), dice.mul(0.6).add(0.4), vShade.w).mul(0.52)
    const spun = dice.mul(37)
    facing.assign(vNormal.normalize().add(vec3(cos(spun), dice.sub(0.5), sin(spun)).mul(vPaint.y.mul(0.24).add(0.06))).normalize())
    const ao = vPaint.x
    const tone = vTrait.rgb.mul(mix(float(0.84), float(1.14), dice)).mul(mix(float(0.92), float(1.06), cut.b)).mul(mix(SHADE, vec3(1), smoothstep(0.12, 0.86, ao))).toVar()
    covered.assign(0)
    if (look.snow) {
      const amount = vTrait.w
      covered.assign(smoothstep(0.65, 0.84, facing.y.mul(0.8).add(dice.sub(0.5).mul(0.5)).add(amount.sub(0.5).mul(0.5))).mul(smoothstep(0, 0.12, amount)))
      tone.assign(mix(tone, SNOW.mul(mix(SHADE, vec3(1), smoothstep(0.2, 0.8, ao))), covered))
    }
    glowColor.assign(tone.mul(mix(float(0.35), float(1), ao)).mul(vPaint.y).mul(covered.mul(-0.8).add(1)))
    duskShare.assign(vPaint.y.mul(0.4))
    return vec4(tone, cut.g.sub(worn))
  })()
  material.normalNode = (transformNormalToView as any)(facing)
  material.roughnessNode = mix(float(0.74), float(0.36), (uWet as any).mul(0.6))
  material.aoNode = mix(float(0.42), float(1), vPaint.x)
  return material
}

export function shadowMaterial(map: THREE.Texture, push: boolean) {
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  material.name = 'plant shadow'
  material.alphaTest = 0.5
  material.positionNode = standing(push, false)
  material.colorNode = vec4(1, 1, 1, leaf(map).g)
  return material
}

export const bandOf = (from: number, to: number, soft: number) => new THREE.Vector4(from > 0 ? from - soft : -2, from > 0 ? from : -1, to, to + soft)
