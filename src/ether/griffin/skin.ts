import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { painted } from '../../core/paint.ts'
import { uTime } from '../../core/uniforms.ts'
import { carried, tint } from '../dials.ts'
import { starry } from '../night.ts'
import type { Charms } from './dials.ts'

const { Fn, abs, atan, attribute, cameraPosition, float, frontFacing, length, mix, normalLocal, normalize, positionWorld, select, sin, smoothstep, step, vec2, vec3, vec4 } = tsl as any

const place = (charms: Charms, span: number, shadow: boolean) =>
  Fn(() => {
    const coat = attribute('coat', 'vec4').toVar()
    const skin = attribute('skin', 'vec4')
    const n = attribute('normal', 'vec4').xyz.toVar()
    const rest = attribute('position', 'vec4').xyz.mul(span).toVar()
    const { point, way } = carried(charms, skin)
    const p = point(rest.add(n.mul(coat.z.mul(charms.swell).add(coat.w.mul(charms.raise).mul(1.2))))).toVar()
    const out = normalize(way(n)).toVar()
    p.addAssign(out.mul(sin(uTime.mul(2.6).add(skin.w.mul(17)).add(rest.z.mul(1.3))).mul(coat.y).mul(charms.lively).mul(0.05)))
    if (!shadow) normalLocal.assign(out)
    return p
  })() as any

const eyeball = (at: any, shut: any) => {
  const [x, y] = [at.x, at.y]
  const bend = x.mul(x).toVar()
  const wide = length(at).toVar()
  const under = bend.mul(0.5).add(x.mul(0.06)).sub(0.74).toVar()
  const over = mix(x.mul(-0.34).sub(bend.mul(0.2)).add(0.55), under.add(0.05), shut).toVar()
  const middle = at.sub(vec2(0.04, -0.05)).toVar()
  const r = length(middle).toVar()
  const turn = atan(middle.y, middle.x).toVar()
  const rays = sin(turn.mul(23).add(sin(turn.mul(5)).mul(1.6))).mul(0.12).add(0.88)
  const gold = mix(mix(tint('#fff09a', 1.5), tint('#ffa51f', 1.35), smoothstep(0.16, 0.42, r)), tint('#d1420f', 0.95), smoothstep(0.42, 0.74, r)).mul(rays)
  const slit = float(1).sub(middle.y.div(0.62).pow2()).max(0).mul(0.15)
  const pupil = smoothstep(0.02, -0.03, abs(middle.x).sub(slit)).mul(step(abs(middle.y), 0.62))
  const spark = (sx: number, sy: number, size: number) => smoothstep(size, size * 0.5, length(at.sub(vec2(sx, sy))))
  const ball = mix(mix(gold, tint('#07040f'), pupil), tint('#1a0b26'), smoothstep(0.7, 0.78, r))
    .mul(smoothstep(0, 0.3, over.sub(y)).mul(0.5).add(0.5))
    .add(tint('#fff7e2', 1.6).mul(spark(-0.24, 0.24, 0.15).add(spark(0.26, -0.3, 0.08).mul(0.6))))
  const open = smoothstep(-0.03, 0.03, over.sub(y)).mul(smoothstep(-0.03, 0.03, y.sub(under)))
  const lash = smoothstep(0.1, 0.03, abs(y.sub(over).sub(0.05))).mul(smoothstep(1.05, 0.92, wide))
  const rim = smoothstep(0.06, 0.01, abs(y.sub(under).add(0.03))).mul(smoothstep(1, 0.85, wide))
  const low = smoothstep(0.9, 0, y.sub(over)).toVar()
  const plume = abs(sin(x.mul(9).add(step(0.5, sin(y.sub(over).mul(17))).mul(1.57)))).mul(0.16).add(0.86)
  const lid = mix(tint('#14306a', 0.55), tint('#3f9aa0', 0.62), low.mul(low)).mul(plume)
  return mix(lid, ball, open).add(tint('#ffd977', 0.9).mul(lash.mul(0.9).add(rim.mul(0.35))))
}

export function griffinSkin(charms: Charms, noise: THREE.Texture, span: number) {
  const material = painted({ rough: 0.78 })
  material.name = 'griffin'
  material.side = THREE.DoubleSide
  material.positionNode = place(charms, span, false)
  ;(material as any).castShadowPositionNode = place(charms, span, true)
  const dye = attribute('dye', 'vec4') as any
  const coat = attribute('coat', 'vec4') as any
  const is = (kind: number) => step(abs(coat.x.sub(kind)), 0.1)
  const hollow = () => is(0.25).mul(select(frontFacing, float(0), float(1))).max(is(1))
  const feathered = () => is(0.25).max(is(1))
  const rim = () => dye.a.mul(dye.a).mul(dye.a).mul(feathered())
  material.colorNode = Fn(() => vec4(dye.rgb.mul(dye.rgb).mul(rim().mul(0.7).add(0.92)).mul(hollow().max(is(0.5)).oneMinus()), 1))() as any
  material.emissiveNode = Fn(() => {
    const tone = dye.rgb.mul(dye.rgb).toVar()
    const inner = hollow().toVar()
    const eye = is(0.5).toVar()
    const out = (positionWorld as any).sub(cameraPosition).toVar()
    const far = length(out).toVar()
    const night = starry({ noise, ray: out.div(far).toVar(), tall: float(0.62), up: float(0.55), spot: positionWorld, far, heart: charms.heart, deep: 7 })
    const shut = mix(charms.lids.y, charms.lids.x, step(0.5, dye.b))
    const look = eyeball(dye.rg.mul(2).sub(1).toVar(), shut)
    const warm = tone.mul(dye.a).mul(charms.glow.mul(1.4).add(0.9)).mul(eye.max(feathered()).oneMinus())
    const line = mix(tint('#5f8dff'), tint('#ffe2a0'), charms.glow.mul(0.7).add(0.1)).mul(rim()).mul(charms.glow.mul(0.5).add(0.16))
    return vec3(mix(warm, night.mul(0.82).add(tone.mul(0.22)).add(line), inner).add(look.mul(eye)))
  })() as any
  return material
}
