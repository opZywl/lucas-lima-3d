import { Vector2, Vector3, Vector4 } from 'three/webgpu'
import { attribute, cos, cross, dFdx, dFdy, dot, float, floor, fract, inverseSqrt, length, max, normalize, pow, screenCoordinate, sin, smoothstep, uniform, varyingProperty, vec2, vec3 } from 'three/tsl'
import { shared } from '../core/uniforms'

export const uEye = shared(new Vector3())
export const uZoom = shared(1)
export const uGrain = shared(new Vector2())

const NONE = new Vector4()
export const band: any = (uniform(new Vector4()) as any).onObjectUpdate(({ object }: any) => object.userData.band ?? NONE)
export const motion: any = (uniform(new Vector4()) as any).onObjectUpdate(({ object }: any) => object.userData.motion ?? NONE)

export const place: any = attribute('plantPlace', 'vec4')
export const trait: any = attribute('plantTrait', 'vec4')
export const paint: any = attribute('plantPaint', 'vec4')

export const vNormal: any = varyingProperty('vec3', 'vPlantNormal')
export const vTrait: any = varyingProperty('vec4', 'vPlantTrait')
export const vPaint: any = varyingProperty('vec4', 'vPlantPaint')
export const vShow: any = varyingProperty('vec2', 'vPlantShow')

export const unpackTone = (code: any): any => {
  const r = (floor as any)(code.div(65536)).toVar()
  const rest = code.sub(r.mul(65536)).toVar()
  const g = (floor as any)(rest.div(256)).toVar()
  return (pow as any)(vec3(r, g, rest.sub(g.mul(256))).div(255), vec3(2.2))
}

export const spin = (v: any, yaw: any) => {
  const c = cos(yaw)
  const s = sin(yaw)
  return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
}

export const reachOf = (root: any, scale: any) => length(root.sub(uEye)).mul(uZoom).div(scale.max(0.2))

export const showing = (distance: any) => vec2(smoothstep(band.x, band.y, distance), smoothstep(band.z, band.w, distance))

export const grain = () => {
  const at = screenCoordinate.xy.floor().add(uGrain)
  return fract(float(52.9829189).mul(fract(dot(at, vec2(0.06711056, 0.00583715)))))
}

const across = dFdx as any
const down = dFdy as any

export const detailNormal = (base: any, point: any, at: any, x: any, y: any) => {
  const n = normalize(base).toVar()
  const px = across(point).toVar()
  const py = down(point).toVar()
  const tx = across(at).toVar()
  const ty = down(at).toVar()
  const a = (cross as any)(py, n).toVar()
  const b = (cross as any)(n, px).toVar()
  const tangent = a.mul(tx.x).add(b.mul(ty.x)).toVar()
  const lateral = a.mul(tx.y).add(b.mul(ty.y)).toVar()
  const fit = inverseSqrt(max(dot(tangent, tangent), dot(lateral, lateral)).max(1e-12)).toVar()
  const z = float(1).sub(x.mul(x)).sub(y.mul(y)).max(0.02).sqrt()
  return normalize(tangent.mul(fit).mul(x).sub(lateral.mul(fit).mul(y)).add(n.mul(z)))
}

export const facet = (point: any) => normalize((cross as any)(across(point), down(point)))
