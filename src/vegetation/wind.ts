import { Fn, cos, dot, float, length, mix, sin, smoothstep, vec2, vec3 } from 'three/tsl'
import { uCar, uCarVelocity, uTime, uWind } from '../core/uniforms'

const ALONG = vec2(0.916, 0.401)
const ACROSS = vec2(-0.401, 0.916)

export const gust = (Fn as any)(([at]: [any]) => {
  const along = dot(at, ALONG).toVar()
  const across = dot(at, ACROSS).toVar()
  const roll = sin(along.mul(0.036).sub(uTime.mul(0.92)).add(sin(across.mul(0.023).add(uTime.mul(0.11))).mul(1.7)))
  const ripple = sin(along.mul(0.095).add(across.mul(0.041)).sub(uTime.mul(1.83)).add(1.3))
  const swell = sin(along.mul(0.011).sub(across.mul(0.007)).sub(uTime.mul(0.31)))
  return roll.mul(0.3).add(ripple.mul(0.16)).add(swell.mul(0.18)).add(0.46).clamp(0, 1)
}).setLayout({ name: 'gust', type: 'float', inputs: [{ name: 'at', type: 'vec2' }] })

export const swing = (offset: any, root: any, weights: any, motion: any, blow: any, near: any) => {
  const power = length(uWind.xz).toVar()
  const own = root.x.mul(0.71).add(root.z.mul(0.43)).toVar()
  const phase = weights.z.mul(6.283).add(own.mul(2.3)).toVar()
  const sway = weights.y
  const beat = sin(uTime.mul(1.27).add(own)).mul(0.34).add(sin(uTime.mul(2.05).add(own.mul(1.9))).mul(0.12))
  const lean = (uWind.xz as any).mul(blow.mul(0.95).add(beat.mul(blow.mul(0.7).add(0.3)))).mul(sway).mul(motion.x)
  const lively = blow.mul(0.8).add(0.24).mul(power).mul(near).toVar()
  const lift = sin(uTime.mul(2.13).add(phase)).mul(sway).mul(motion.y).mul(lively)
  const side = cos(uTime.mul(1.71).add(phase.mul(1.3))).mul(sway).mul(motion.y).mul(lively).mul(0.7)
  const quick = phase.mul(3.1).add(offset.y.mul(1.9)).toVar()
  const shiver = vec3(
    sin(uTime.mul(6.1).add(quick).add(offset.x.mul(3.3))),
    sin(uTime.mul(7.3).add(quick.mul(1.4)).add(offset.z.mul(2.7))),
    cos(uTime.mul(5.5).add(quick.mul(0.8)))
  ).mul(weights.w).mul(motion.z).mul(lively)
  const drop = (dot as any)(lean, lean).mul(0.12)
  return (vec3 as any)(lean.x.sub((uWind.z as any).mul(side)), lift.sub(drop), lean.y.add((uWind.x as any).mul(side))).add(shiver)
}

export const brush = (offset: any, root: any, weight: any) => {
  const away = root.xz.add(offset.xz.mul(0.7)).sub(uCar.xz).toVar()
  const distance = length(away).max(0.05).toVar()
  const level = smoothstep(2.6, 1.2, root.y.sub(uCar.y).abs())
  const press = smoothstep(2.5, 0.75, distance).mul(level).toVar()
  const wake = smoothstep(5.2, 1.6, distance).mul(level).mul(smoothstep(3, 22, length(uCarVelocity.xz)))
  const rattle = sin(uTime.mul(17).add(root.x.mul(5)).add(offset.x.mul(4))).mul(wake).mul(0.12)
  const out = away.div(distance)
  const amount = press.mul(weight).toVar()
  const reach = offset.y.max(0) as any
  return (vec3 as any)(out.x.mul(amount.mul(0.62).add(rattle.mul(weight))), amount.mul(-0.6), out.y.mul(amount.mul(0.62).add(rattle.mul(weight)))).mul((mix as any)(float(0.35), float(1), smoothstep(0, 1.2, reach)).mul(reach.min(1.6)))
}
