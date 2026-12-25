import * as THREE from 'three/webgpu'
import { Discard, Fn, If, abs, atan, attribute, clamp, cos, cross, dot, float, floor, hash, int, ivec2, length, max, mix, mod, normalize, positionPrevious, sin, smoothstep, texture, textureLoad, transformNormalToView, uint, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { uCar, uCarVelocity, uTime, uWet, uWind } from '../core/uniforms'
import { LeafMaterial, glowColor } from './light'
import { uEye, uZoom } from './nodes'
import type { Trample } from './trample'
import { gust } from './wind'

export interface GrassNodes {
  height?: (xz: any) => any
  normal?: (xz: any) => any
  density?: (xz: any) => any
  snow?: (xz: any) => any
  dry?: (xz: any) => any
  beach?: (xz: any) => any
  color?: (xz: any) => any
}

export interface GrassField {
  heightTexture: THREE.Texture
  worldSize: number
  mask: THREE.Texture
  color: THREE.Texture | null
  nodes: GrassNodes
}

const GREEN = vec3(0.092, 0.138, 0.03)
const STRAW = vec3(0.26, 0.205, 0.085)
const DUNE = vec3(0.235, 0.25, 0.115)
const FROST = vec3(0.62, 0.66, 0.72)
const STALK = 0.9

const limits: any = (uniform(new THREE.Vector4()) as any).onObjectUpdate(({ object }: any) => object.userData.limits)
const shape: any = (uniform(new THREE.Vector4()) as any).onObjectUpdate(({ object }: any) => object.userData.shape)

export function fieldNodes(field: GrassField) {
  const { heightTexture, worldSize, mask, color, nodes } = field
  const width = (heightTexture.image as { width: number }).width
  const corner = width % 2 === 1
  const step = corner ? worldSize / (width - 1) : worldSize / width
  const uvOf = (xz: any) => xz.div(worldSize).add(0.5)
  const texel = (xz: any) => clamp(xz.add(worldSize / 2).div(step).sub(corner ? 0 : 0.5) as any, 0 as any, (width - 1.001) as any)
  const load = (at: any, x: number, z: number) => (textureLoad as any)(heightTexture, at.add(ivec2(x, z))).r
  const read = (channel: 'r' | 'g' | 'b' | 'a') => (xz: any) => (texture as any)(mask, uvOf(xz)).level(0)[channel]
  return {
    height:
      nodes.height ??
      ((xz: any) => {
        const p: any = texel(xz).toVar()
        const base = ivec2(p.floor()).toVar()
        const f = p.fract().toVar()
        return mix(mix(load(base, 0, 0), load(base, 1, 0), f.x), mix(load(base, 0, 1), load(base, 1, 1), f.x), f.y)
      }),
    normal:
      nodes.normal ??
      ((xz: any) => {
        const p: any = clamp(texel(xz).add(0.5) as any, 1 as any, (width - 2) as any)
        const base = ivec2(p.floor()).toVar()
        return normalize(vec3(load(base, -1, 0).sub(load(base, 1, 0)), float(2 * step), load(base, 0, -1).sub(load(base, 0, 1))))
      }),
    density: nodes.density ?? read('r'),
    dry: nodes.dry ?? read('g'),
    snow: nodes.snow ?? read('b'),
    beach: nodes.beach ?? (() => float(0)),
    color: nodes.color ?? (color ? (xz: any) => (texture as any)(color, uvOf(xz)).level(0).rgb : null)
  }
}

export const HEAD_STEP = 4

export function grassMaterial(field: GrassField, trample: Trample, part: 'blade' | 'head') {
  const heads = part === 'head'
  const ground = fieldNodes(field)
  const material = new LeafMaterial({ side: THREE.DoubleSide })
  material.name = heads ? 'grass flower' : 'grass'
  material.metalness = 0
  const vTone: any = varyingProperty('vec4', 'vGrassTone')
  const vNormal: any = varyingProperty('vec3', 'vGrassNormal')
  const vInfo: any = varyingProperty('vec3', 'vGrassInfo')

  material.positionNode = (Fn as any)((builder: any) => {
    const patch: any = attribute('grassPatch', 'vec2')
    const seat: any = attribute('grassSeat', 'vec4')
    const spacing = limits.w
    const cell: any = floor(patch.div(spacing).add(0.5)).add(seat.xy).toVar()
    const seed = uint(int(cell.x.add(8192))).add(uint(int(cell.y.add(8192))).mul(uint(16384))).toVar()
    const roll = (k: number) => (hash as any)(seed.mul(uint(7)).add(uint(k)))
    const own = seed.mul(uint(7)).add(uint(int(seat.z.add(1))).mul(uint(2654435)))
    const each = (k: number) => (hash as any)(own.add(uint(k * 7919)))
    const t = seat.w.toVar()
    const edge: any = attribute('grassSide', 'vec2')
    const side = edge.x
    const middle = cell.add(vec2(roll(1), roll(2)).mul(0.86).add(0.07)).mul(spacing).toVar()
    const angle = each(3).mul(6.2832).toVar()
    const out = vec2(cos(angle), sin(angle)).toVar()
    const root = middle.add(out.mul(each(4)).mul(spacing).mul(shape.z)).toVar()

    const amount = (float as any)(ground.density(middle)).toVar()
    const snow = (float as any)(ground.snow(middle)).toVar()
    const beach = (float as any)(ground.beach(middle)).toVar()
    const dry = clamp((float as any)(ground.dry(middle)).add(roll(5).sub(0.5).mul(0.24)) as any, 0 as any, 1 as any).toVar()
    const kept = roll(0).lessThan(amount.mul(mix(float(1), float(0.34), snow)).mul(mix(float(1), float(0.55), beach)))
    const base = vec3(root.x, ground.height(root), root.y).toVar()
    const reach = length(base.sub(uEye)).mul(mix(float(0.94), float(1.06), roll(6))).toVar()
    const nearby = smoothstep(limits.x, limits.y, reach)
    const faraway = smoothstep(limits.z, limits.z.mul(0.74), reach)
    const grown = (kept as any).select(nearby.mul(faraway), float(0)).toVar()

    const drift = sin(middle.x.mul(0.071).add(sin(middle.y.mul(0.057).add(2.3)).mul(1.9))).mul(cos(middle.y.mul(0.083).sub(middle.x.mul(0.021)))).toVar()
    const lush = smoothstep(0.38, 0.78, drift.add(roll(14).sub(0.5).mul(0.5))).mul(snow.oneMinus()).mul(beach.oneMinus()).toVar()
    const hue = sin(middle.x.mul(0.031).add(middle.y.mul(0.043)).add(roll(15).mul(0.7))).toVar()
    const garden = smoothstep(0.1, 0.62, sin(middle.x.mul(0.137).add(4.1)).mul(sin(middle.y.mul(0.119).add(0.6))).add(drift.mul(0.3)))
    const candidate = seat.z.lessThan(shape.w.lessThan(0.8).select(float(1031), float(0))).and(mod(seat.z, HEAD_STEP).lessThan(0.5))
    const bloom = candidate.and(roll(16).lessThan(garden.mul(0.52).add(0.024).mul(snow.oneMinus()).mul(beach.oneMinus()))).toVar()
    t.assign(heads ? float(STALK) : (bloom as any).select(edge.y, t))
    const wave = sin(root.x.mul(0.19).add(sin(root.y.mul(0.13)).mul(2.1))).mul(sin(root.y.mul(0.17).add(1.7))).mul(0.5).add(0.5)
    const tall = shape.x
      .mul(mix(float(0.62), float(1.18), wave))
      .mul(mix(float(0.66), float(1.22), each(7)))
      .mul(mix(float(0.75), float(1), amount))
      .mul(lush.mul(0.85).add(1))
      .mul((bloom as any).select(float(1.32), float(1)))
      .mul(mix(float(1), float(1.75), beach))
      .mul(mix(float(1), float(0.72), snow))
      .mul(grown)
      .toVar()
    const press = trample.at(root).toVar()
    const away = root.sub((uCar as any).xz).toVar()
    const gap = length(away).max(0.05).toVar()
    const level = smoothstep(2.4, 1.1, base.y.sub((uCar as any).y).abs())
    const shove = smoothstep(1.9, 0.6, gap).mul(level).toVar()
    const wake = smoothstep(4.2, 1.4, gap).mul(level).mul(smoothstep(3, 20, length((uCarVelocity as any).xz)))
    const lying = max(press, shove).toVar()

    const blow = gust(root).toVar()
    const power = length((uWind as any).xz)
    const quiver = sin(uTime.mul(3.7).add(root.x.mul(2.3)).add(root.y.mul(1.7)).add(each(8).mul(5))).mul(0.055).mul(blow.add(0.35)).mul(power)
    const rattle = sin(uTime.mul(19).add(each(9).mul(6.28))).mul(wake).mul(0.22)
    const lean = mix(float(0.18), float(0.62), each(10)).mul(mix(float(1), float(1.35), dry))
    const pull = out.mul(lean).add((uWind as any).xz.mul(blow.mul(0.52).add(quiver)).mul(mix(float(1), float(0.45), lying))).add(away.div(gap).mul(shove.mul(1.1).add(rattle))).add(out.mul(press.mul(0.9))).toVar()
    const slack = length(pull).toVar()
    const curve = t.mul(t)
    const rise = t.sub(curve.mul(slack.mul(0.34).min(0.42))).mul(lying.mul(-0.78).add(1))
    const up = ground.normal(root).toVar()
    const stem = mix(vec3(0, 1, 0), up, 0.55)
    const spine = stem.mul(rise.mul(tall)).add(vec3(pull.x, 0, pull.y).mul(curve.mul(tall)))

    const look = normalize(uEye.sub(base)).toVar()
    const flat = normalize(vec2(look.z.negate(), look.x).add(1e-4))
    const across2 = vec2(out.y.negate(), out.x)
    const turned = across2.mul(sin(dot(across2, flat).add(0.0001).sign().mul(1.5708)))
    const across = normalize(mix(turned, flat, (bloom as any).select(float(0.94), shape.w))).toVar()
    const thin = reach.mul(uZoom).mul(0.00105)
    const wide = max(shape.y.mul(mix(float(0.7), float(1.25), each(11))).mul(mix(float(1), float(0.72), beach)), thin).mul(smoothstep(0, 0.35, grown))
    const flower = (hue.greaterThan(0.3) as any).select(vec3(0.72, 0.7, 0.62), (hue.greaterThan(-0.35) as any).select(vec3(0.78, 0.5, 0.045), vec3(0.42, 0.13, 0.5))).toVar()
    if (heads) {
      const tilt = normalize(look.mul(0.5).add(vec3(each(17).sub(0.5).mul(0.8), 0.7, each(18).sub(0.5).mul(0.8)))).toVar()
      const right = normalize((cross as any)(vec3(0, 1, 0), tilt)).toVar()
      const size = max(mix(float(0.016), float(0.026), each(19)), thin.mul(1.25)).mul(smoothstep(0, 0.35, grown))
      const world = base.add(spine).add(right.mul(edge.x).add((cross as any)(tilt, right).mul(edge.y)).mul(size)).sub(vec3(0, 0.03, 0)).toVar()
      vNormal.assign(normalize(tilt.mul(0.7).add(up).add(right.mul(edge.x.mul(0.35)))))
      vTone.assign(vec4(flower.mul(mix(float(0.86), float(1.1), each(13))), (hue.greaterThan(0.3) as any).select(float(9), (hue.greaterThan(-0.35) as any).select(float(5), float(6)))))
      vInfo.assign(vec3(edge.x, edge.y, each(20).mul(6.28)))
      const placed = (bloom.not().or(grown.lessThan(0.01)) as any).select(base.sub(vec3(0, 4, 0)), world)
      if (builder.needsPreviousData?.()) positionPrevious.assign(placed)
      return placed
    }
    const petal = (t.greaterThan(0.91).and(t.lessThan(0.95)) as any).select(max(float(0.04), thin.mul(2.1)), float(0.0035))
    const taper = (bloom as any).select(petal.div(wide.max(0.0005)), float(1).sub(t.pow(1.6)).mul(0.96).add(0.04))
    const world = base.add(spine).add(vec3(across.x, 0, across.y).mul(side.mul(wide).mul(taper))).sub(vec3(0, 0.03, 0)).toVar()

    const face = normalize((cross as any)(vec3(across.x, 0, across.y), stem.add(vec3(pull.x, 0, pull.y).mul(t.mul(1.2)))))
    const front = face.mul((dot as any)(face, look).sign())
    vNormal.assign(normalize(up.mul(1.5).add(front.mul(0.42)).add(vec3(across.x, 0, across.y).mul(side.mul(0.7)))))

    const straw = clamp(dry.add(each(12).mul(0.5).sub(0.28)).add(t.mul(0.16)) as any, 0 as any, 1 as any)
    const plain = ground.color ? ground.color(root) : GREEN
    const tint = mix(plain, STRAW, straw.mul(0.8)).toVar()
    tint.assign(mix(tint, DUNE, beach.mul(0.85)))
    tint.assign(mix(tint, STRAW.mul(0.82), snow.mul(0.86)))
    tint.mulAssign(mix(float(0.78), float(1.3), each(13)))
    tint.mulAssign(vec3(1, 1, 1).add(vec3(0.16, 0.02, -0.12).mul(wave.sub(0.5))))
    const shine = mix(float(0.4), float(1.32), smoothstep(0, 0.92, t)).mul(mix(float(1), float(0.86), lying))
    const frost = snow.mul(smoothstep(0.45, 0, t).mul(0.85).add(smoothstep(0.7, 1, t).mul(0.35)))
    const grassy = mix(tint.mul(shine), FROST, frost.clamp(0, 1))
    vTone.assign(vec4((bloom.and(t.greaterThan(0.91)) as any).select(flower, grassy), 1))
    vInfo.assign(vec3(t, snow, mix(float(0.42), float(1), smoothstep(0, 0.7, t))))
    const placed = (grown.lessThan(0.01) as any).select(base.sub(vec3(0, 4, 0)), world)
    if (builder.needsPreviousData?.()) positionPrevious.assign(placed)
    return placed
  })()
  if (heads) {
    material.colorNode = (Fn as any)(() => {
      const r = length(vInfo.xy).toVar()
      const turn = (atan as any)(vInfo.y, vInfo.x).add(vInfo.z)
      const rim = abs(cos(turn.mul(vTone.w.floor().mul(0.5)))).pow(0.55).mul(0.42).add(0.56)
      If(r.greaterThan(rim), () => {
        Discard()
      })
      const heart = (vTone.w.greaterThan(5.5) as any).select(vec3(0.74, 0.42, 0.03), vec3(0.5, 0.2, 0.01))
      const tone = (mix as any)(heart, vTone.rgb.mul(mix(float(0.62), float(1.08), smoothstep(0.2, 0.9, r))), smoothstep(0.24, 0.32, r)).toVar()
      glowColor.assign(tone.mul(0.55))
      return vec4(tone, 1)
    })()
    material.normalNode = (transformNormalToView as any)(vNormal.normalize())
    material.roughnessNode = float(0.6)
    return material
  }
  material.colorNode = (Fn as any)(() => {
    glowColor.assign(vTone.rgb.mul(vec3(1.25, 1.5, 0.5)).mul(vInfo.x.mul(0.8).add(0.1)).mul(vInfo.y.oneMinus()))
    return vTone
  })()
  material.normalNode = (transformNormalToView as any)(vNormal.normalize())
  material.roughnessNode = mix(float(0.62), float(0.34), uWet as any)
  material.aoNode = vInfo.z
  return material
}
