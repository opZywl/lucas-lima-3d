import * as THREE from 'three/webgpu'
import { Discard, Fn, If, cos, float, mix, normalGeometry, positionGeometry, positionPrevious, positionWorld, property, sin, smoothstep, texture, transformNormalToView, uv, vec2, vec3, vec4 } from 'three/tsl'
import { PLANT } from '../core/palette'
import { sharedArray, uSunDirection, uWet } from '../core/uniforms'
import { LeafMaterial, duskShare, glowColor } from './light'
import { grain, motion, paint, place, reachOf, showing, spin, trait, unpackTone, vNormal, vPaint, vShow, vTrait } from './nodes'
import { brush, gust, swing } from './wind'

const SNOW: any = vec3(0.86, 0.93, 1)
const SHADE: any = vec3(0.6, 0.5, 0.86)
const SLOTS = 16
const REACH = 1.15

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
  (Fn as any)((builder: any) => {
    const scale = place.w
    const turned = spin((positionGeometry as any).mul(scale), trait.x).toVar()
    const root = place.xyz
    const blow = gust(root.xz).toVar()
    const world = root.add(turned).add(swing(turned, root, paint, motion, blow).mul(scale)).toVar()
    if (push) world.addAssign(brush(turned, root, paint.y))
    if (shaded) {
      const hue = own.element(packed().floor().toInt()).toVar()
      vNormal.assign(spin(normalGeometry, trait.x))
      vTrait.assign(vec4(mix(hue.rgb, unpackTone(trait.y), hue.a), trait.z))
      vPaint.assign(vec4(paint.x, hue.a, paint.zw))
      vShow.assign(showing(reachOf(root, scale)))
      const gone = vShow.x.lessThan(0.004).or(vShow.y.greaterThan(0.996))
      world.assign((gone as any).select(root, world))
    }
    if (builder.needsPreviousData?.()) positionPrevious.assign(world)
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
  ;(material as any).receivedShadowPositionNode = (positionWorld as any).add((uSunDirection as any).mul(REACH))
  material.colorNode = (Fn as any)(() => {
    const speck = grain().toVar()
    If(speck.greaterThanEqual(vShow.x).or(speck.lessThan(vShow.y)), () => {
      Discard()
    })
    const cut = leaf(map).toVar()
    const dice = cut.r
    const spun = dice.mul(37)
    facing.assign(vNormal.normalize().add(vec3(cos(spun), dice.sub(0.5), sin(spun)).mul(vPaint.y.mul(0.24).add(0.06))).normalize())
    const ao = vPaint.x
    const tone = vTrait.rgb.mul(mix(float(0.84), float(1.14), dice)).mul(mix(float(0.92), float(1.06), cut.b)).mul(mix(SHADE, vec3(1), smoothstep(0.12, 0.86, ao))).toVar()
    covered.assign(0)
    if (look.snow) {
      const amount = vTrait.w
      covered.assign(smoothstep(0.46, 0.58, facing.y.mul(0.86).add(dice.sub(0.5).mul(0.42)).add(amount.sub(0.5).mul(0.5))).mul(smoothstep(0, 0.12, amount)))
      tone.assign(mix(tone, SNOW.mul(mix(float(0.7), float(1), ao)), covered))
    }
    glowColor.assign(tone.mul(mix(float(0.35), float(1), ao)).mul(vPaint.y).mul(covered.mul(-0.8).add(1)))
    duskShare.assign(vPaint.y.mul(0.4))
    return vec4(tone, cut.g)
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

export const bandOf = (from: number, to: number, soft: number) => new THREE.Vector4(from > 0 ? from - soft : -2, from > 0 ? from + soft : -1, to - soft, to + soft)
