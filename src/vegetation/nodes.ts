import { Vector2, Vector4 } from 'three/webgpu'
import { attribute, cos, dot, float, floor, length, max, mix, sin, smoothstep, uniform, varyingProperty, vec3 } from 'three/tsl'
import { uCar, uEye, uZoom } from '../core/uniforms'

export { uEye, uZoom }

const NONE = new Vector4()
const BARE = new Vector2()
export const band: any = (uniform(new Vector4()) as any).onObjectUpdate(({ object }: any) => object.userData.band ?? NONE)
export const motion: any = (uniform(new Vector4()) as any).onObjectUpdate(({ object }: any) => object.userData.motion ?? NONE)
export const crown: any = (uniform(new Vector2()) as any).onObjectUpdate(({ object }: any) => object.userData.crown ?? BARE)

export const place: any = attribute('plantPlace', 'vec4')
export const trait: any = attribute('plantTrait', 'vec4')
export const paint: any = attribute('plantPaint', 'vec4')

export const vNormal: any = varyingProperty('vec3', 'vPlantNormal')
export const vTrait: any = varyingProperty('vec4', 'vPlantTrait')
export const vPaint: any = varyingProperty('vec4', 'vPlantPaint')
export const vShade: any = varyingProperty('vec4', 'vPlantShade')

export const unpackTone = (code: any): any => {
  const r = (floor as any)(code.div(65536)).toVar()
  const rest = code.sub(r.mul(65536)).toVar()
  const g = (floor as any)(rest.div(256)).toVar()
  return (vec3(r, g, rest.sub(g.mul(256))) as any).div(255).max(0).pow(vec3(2.2))
}

export const spin = (v: any, yaw: any) => {
  const c = cos(yaw)
  const s = sin(yaw)
  return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
}

export const awayFrom = (root: any) => length(root.sub(uEye))

export const parting = (spot: any, leafy: any) => {
  const flat = vec3(1, leafy, 1)
  const out = spot.sub(uEye).mul(flat).toVar()
  const sight = (uCar as any).sub(uEye).mul(flat).toVar()
  const along = dot(out, sight).div(dot(sight, sight).max(1)).toVar()
  const gap = length(out.sub(sight.mul(along.clamp(0, 1))))
  const either = (bark: number, leaf: number): any => (mix as any)(float(bark), float(leaf), leafy)
  const close = (smoothstep as any)(either(2.2, 5), either(0.9, 2.2), length(out))
  const between = (smoothstep as any)(either(2, 3.1), either(1.1, 1.5), gap).mul(smoothstep(0, 1.2, along.oneMinus().mul(length(sight)))).mul((mix as any)(float(1), smoothstep(0, 0.8, spot.y.sub((uCar as any).y)), leafy))
  return max(close, between)
}

export const hiding = (distance: any) => max(smoothstep(band.x, band.y, distance).oneMinus(), smoothstep(band.z, band.w, distance))
