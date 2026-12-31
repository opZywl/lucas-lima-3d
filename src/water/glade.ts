import type * as THREE from 'three/webgpu'
import { cameraPosition, dot, exp, float, length, mix, normalize, smoothstep, texture, vec2 } from 'three/tsl'
import { uOrbDirection, uSunColor, uTime } from '../core/uniforms'

const NEAR = 6
const FAR = 110

export const glade = (noise: THREE.Texture, spot: any): any => {
  const read = (at: any) => (texture as any)(noise, at)
  const out = spot.sub((cameraPosition as any).xz).toVar()
  const away = length(out).max(0.01).toVar()
  const line = out.div(away).toVar()
  const orb = normalize((uOrbDirection as any).xz).toVar()
  const aside = line.x.mul(orb.y).sub(line.y.mul(orb.x))
  const wide = mix(float(0.15), float(0.05), smoothstep(NEAR, FAR, away))
  const core = exp(aside.div(wide).pow2().negate()).mul(smoothstep(0, 0.5, dot(line, orb))).toVar()
  const along = dot(spot, orb).toVar()
  const across = spot.x.mul(orb.y).sub(spot.y.mul(orb.x)).toVar()
  const broad = read(vec2(across.div(64), along.div(17)).add(vec2(uTime.mul(0.003), uTime.mul(-0.009)))).r
  const fine = read(vec2(across.div(23), along.div(5.6)).add(vec2(uTime.mul(-0.005), uTime.mul(-0.021)))).g
  const web = broad.mul(0.55).add(fine.mul(0.45))
  const dash = smoothstep(0.6, 0.66, web.add(core.mul(0.17)))
  return (uSunColor as any).mul(core.mul(dash.mul(0.62).add(0.1)))
}
