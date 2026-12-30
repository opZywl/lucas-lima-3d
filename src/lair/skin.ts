import { Vector3 } from 'three/webgpu'
import { Fn, attribute, float, mix, normalLocal, normalView, normalWorld, normalize, positionViewDirection, property, select, sin, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { painted } from '../core/paint'
import { shared, uTime } from '../core/uniforms'
import { MIDDLE, SPAN } from './plan.ts'

export const createDials = () => ({ eyes: shared(0), lamps: shared(1), eye: shared(new Vector3(0, 0, 500)) })
export type Dials = ReturnType<typeof createDials>

const SNOW = vec3(0.86, 0.925, 1)
const DRIFT = vec3(0.5, 0.67, 0.97)
const COLD = vec3(0.42, 2.45, 2.6)
const THROAT = vec3(0.1, 0.5, 0.75)
const LAMP = vec3(2.3, 1.15, 0.42)
const PALE = vec3(0.115, 0.09, 0.15)
const AURORA = vec3(0.16, 0.62, 0.56)
const NIGHT = vec3(0.005, 0.0095, 0.036)

const dusk = (ao: any) => NIGHT.mul((normalWorld as any).y.mul(0.24).add(0.76)).mul(ao.mul(0.45).add(0.55))

export function rockSkin(dials: Dials) {
  const material = painted({ rough: 0.9 })
  const seat: any = varying(vec3(0), 'v_seat')
  const place = (attribute('position', 'vec4') as any).xyz.mul(SPAN)
  material.positionNode = Fn(() => {
    const p = place.toVar()
    seat.assign(p.add(vec3(0, MIDDLE, 0)))
    normalLocal.assign(normalize((attribute('normal', 'vec4') as any).xyz))
    return p
  })() as any
  ;(material as any).castShadowPositionNode = place
  const dye: any = attribute('color', 'vec4')
  const own: any = attribute('glow', 'vec4')
  const tone: any = property('vec3', 'lairTone')
  const bone: any = property('float', 'lairBone')
  material.colorNode = Fn(() => {
    const p = seat
    tone.assign(dye.rgb.mul(dye.rgb))
    const wave = sin(p.x.mul(0.61).add(sin(p.z.mul(0.47).add(p.y.mul(0.23))).mul(1.7)))
    const grain = wave.mul(sin(p.z.mul(0.53).sub(p.y.mul(0.39)).add(sin(p.x.mul(0.33)).mul(1.9)))).toVar()
    const fine = sin(p.x.mul(1.9).add(sin(p.y.mul(1.3)).mul(1.4))).mul(sin(p.z.mul(1.7).add(p.y.mul(0.9)))).toVar()
    tone.mulAssign(smoothstep(-0.12, 0.12, grain).mul(0.16).add(smoothstep(-0.1, 0.1, fine).mul(0.06)).add(0.88))
    const lying = own.x.add(grain.mul(0.16)).add(fine.mul(0.07)).toVar()
    const cover = smoothstep(0.44, 0.52, lying).toVar()
    tone.assign(mix(tone, mix(DRIFT, SNOW, smoothstep(0.44, 0.75, lying)), cover))
    bone.assign(own.w.mul(cover.oneMinus()))
    return vec4(tone, 1)
  })() as any
  material.aoNode = dye.a
  ;(material as any).receivedShadowNode = Fn(([shade]: any) => {
    const deep = smoothstep(35, 26, seat.z).mul(smoothstep(23, 20, seat.x.abs())).mul(smoothstep(82.5, 83.6, seat.y)).mul(smoothstep(108, 104, seat.y))
    return shade.mul(deep.oneMinus())
  })
  material.emissiveNode = Fn(() => {
    const up = (normalWorld as any).y.mul(0.5).add(0.5)
    const edge = (normalView as any).dot(positionViewDirection).clamp(0, 1).oneMinus()
    const lace = smoothstep(0.45, 0.9, edge).mul(smoothstep(0.2, 0.75, up)).mul(dye.a).mul(bone)
    const lift = tone.mul(PALE).mul(bone).mul(dye.a.mul(0.65).add(0.35))
    return COLD.mul(own.y.max(0).pow(1.6).mul(dials.eyes)).add(lift).add(tone.mul(select(dye.r.greaterThan(dye.b.mul(1.1)), LAMP, THROAT)).mul(own.z.mul(dials.lamps))).add(AURORA.mul(lace)).add(dusk(dye.a))
  })() as any
  return material
}

const MOON = vec3(0.55, 1.2, 1.75)
const BOLT = vec3(0.3, 1.1, 2.6)
const OWN = 2.1
const DAWN = THROAT.div(0.42)

export function denSkin(dials: Dials) {
  const material = painted({ rough: 0.9 })
  const seat: any = varying(vec3(0), 'v_seat')
  const place = (attribute('position', 'vec4') as any).xyz.mul(SPAN)
  material.positionNode = Fn(() => {
    const p = place.toVar()
    seat.assign(p)
    normalLocal.assign(normalize((attribute('normal', 'vec4') as any).xyz))
    return p
  })() as any
  const dye: any = attribute('color', 'vec4')
  const glow: any = attribute('glow', 'vec4')
  const tone: any = property('vec3', 'denTone')
  const mouth = smoothstep(15, 23, seat.z)
  material.colorNode = Fn(() => {
    const p = seat
    const grain = sin(p.x.mul(0.61).add(sin(p.z.mul(0.47).add(p.y.mul(0.23))).mul(1.7))).mul(sin(p.z.mul(0.53).sub(p.y.mul(0.39)).add(sin(p.x.mul(0.33)).mul(1.9))))
    tone.assign(dye.rgb.mul(dye.rgb).mul(mix(smoothstep(-0.14, 0.14, grain).mul(0.1).add(0.92), 1, mouth)))
    return vec4(tone, 1)
  })() as any
  material.aoNode = dye.a
  ;(material as any).receivedShadowNode = Fn(() => float(0))
  material.emissiveNode = Fn(() => {
    const creep = sin(seat.y.mul(0.42).add(seat.x.mul(0.27)).add(seat.z.mul(0.19)).sub(uTime.mul(0.9))).mul(0.5).add(0.5)
    const scar = glow.z.mul(creep.mul(creep).mul(0.75).add(0.35)).mul(dials.lamps)
    const flame = sin(uTime.mul(2.3)).mul(0.05).add(sin(uTime.mul(3.7)).mul(0.04)).add(0.95)
    return tone.mul(mix(MOON, DAWN.mul(dials.lamps), mouth).mul(glow.x).add(LAMP.mul(glow.y.mul(flame))).add(BOLT.mul(scar)).add(glow.w.mul(OWN))).add(dusk(dye.a).mul(0.7))
  })() as any
  return material
}
