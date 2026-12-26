import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cameraProjectionMatrix, clamp, dFdx, dFdy, float, floor, fract, length, max, mix, modelWorldMatrix, normalize, output, positionLocal, screenSize, smoothstep, texture, uv, varying, vec2, vec3, vec4, uniform } from 'three/tsl'
import { LIGHT_RANGE } from '../../core/materials'
import { uLamp, uNight } from '../../core/uniforms'
import { emboss } from '../emboss'

export interface TextLook {
  atlas: THREE.Texture
  noise: THREE.Texture
  baked: boolean
}

export interface TextMaterial {
  material: THREE.MeshStandardNodeMaterial
  shown: { value: number }
}

export function textMaterial({ atlas, noise, baked }: TextLook): TextMaterial {
  const shown = uniform(1)
  const material = new THREE.MeshStandardNodeMaterial()
  material.name = baked ? 'letters baked' : 'letters'
  material.transparent = true
  material.premultipliedAlpha = true
  material.depthWrite = false
  material.polygonOffset = true
  material.polygonOffsetFactor = -1
  material.polygonOffsetUnits = -6
  material.userData.baked = baked
  const ink = (attribute as any)('ink', 'vec4')
  const place = (attribute as any)('place', 'vec4')
  const shade = (attribute as any)('shade', 'vec4')
  const spot = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz
  const away = cameraPosition.sub(spot)
  const distance = length(away)
  const pixels = (cameraProjectionMatrix as any).element(1).element(1).mul(0.5).mul((screenSize as any).y).mul(place.z).div(max(distance, 0.1))
  const near = (varying as any)(smoothstep(3.4, 6.4, pixels))
  material.positionNode = positionLocal.add(normalize(away).mul(distance.mul(distance).mul(1.4e-6).add(0.001).min(distance.mul(0.2)))) as any

  const matter = floor(place.w.add(0.0001)).toVar()
  const seed = fract(place.w)
  const field = (texture as any)(atlas, uv()).r.toVar()
  const blur = clamp(length(vec2(dFdx(field), dFdy(field))).mul(0.72), 0.004, 0.4).toVar()
  const body = smoothstep(float(0.5).sub(blur), float(0.5).add(blur), field).toVar()
  const rim = smoothstep(0.66, 0.5, field)

  const is = (kind: number) => matter.equal(kind).select(1, 0)
  const wood = is(1)
  const stone = is(2)
  const metal = is(3)
  const at = place.xy.add(vec2(seed.mul(31), seed.mul(17)))
  const cloudy = (texture as any)(noise, at.div(2.3)).r
  const streak = (texture as any)(noise, vec2(at.x.div(2.9), at.y.div(0.31))).g
  const fine = (texture as any)(noise, at.div(0.42)).r
  const pits = (texture as any)(noise, at.div(0.23)).g
  const grain = streak.mul(0.6).add(fine.mul(0.28)).add(cloudy.mul(0.12))
  const crumbs = pits.mul(0.45).add(fine.mul(0.35)).add(cloudy.mul(0.2))
  const chips = fine.mul(0.5).add(cloudy.mul(0.5))
  const old = rim.mul(0.06)
  const lost = smoothstep(0.6, 0.71, grain.add(old)).mul(wood)
    .add(smoothstep(0.585, 0.7, crumbs.add(old)).mul(stone))
    .add(smoothstep(0.69, 0.74, chips.add(old)).mul(metal))
  const paint = ink.w.lessThan(1.5).select(1, 0)
  const worn = clamp(lost, 0, 1).mul(0.86).mul(paint).toVar()
  const cover = body.mul(worn.oneMinus()).mul(near).mul(shown).toVar()

  const dusk = smoothstep(0.12, 0.6, uNight)
  const neon = smoothstep(1.4, 2.6, ink.w)
  const core = smoothstep(0.6, 0.86, field).mul(neon)
  const tone = ink.rgb.mul(cloudy.mul(0.26).add(0.86)).mul(streak.mul(wood).mul(0.18).add(1).sub(wood.mul(0.09)))
  const power = ink.w.mul((mix as any)(float(0.3), float(1), dusk))
  const lamps = baked ? tone.mul(shade.rgb.mul(shade.rgb)).mul(uLamp.mul(LIGHT_RANGE)) : vec3(0)
  const tube = (mix as any)(ink.rgb, vec3(1, 1, 1), core.mul(0.72))
  material.colorNode = (mix as any)(tone, tone.mul(0.4), neon)
  material.roughnessNode = clamp(float(0.52).add(fine.mul(0.3)), 0.2, 1)
  material.metalnessNode = float(0)
  material.aoNode = shade.a
  material.emissiveNode = lamps.add(tube.mul(power))
  material.opacityNode = cover
  material.normalNode = (emboss as any)(smoothstep(0.44, 0.6, field).mul(worn.mul(0.6).oneMinus()).mul(0.0011))
  const aura = smoothstep(0.02, 0.5, field)
  const halo = ink.rgb.mul(aura.mul(aura)).mul(body.oneMinus()).mul(ink.w.sub(1).max(0)).mul((mix as any)(float(0.05), float(0.2), dusk)).mul(near).mul(shown)
  material.outputNode = vec4((output as any).rgb.add(halo), (output as any).a)
  return { material, shown }
}
