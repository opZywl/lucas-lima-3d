import * as THREE from 'three/webgpu'
import { normalView, positionViewDirection } from 'three/tsl'
import { Discard, Fn, cos, dot, exp, faceDirection, mix, positionLocal, sin, smoothstep, step, varyingProperty, vec2, vec3 } from '../../weather/tsl'
import { moving } from '../../weather/air'
import { shy } from '../../weather/puffy'
import { flatInk, ink, lit } from './ink'
import { Swarm, ageOf, aliveAt, clock, drifted, traits } from './swarm'

export const lumps = (Fn as any)(([p]: [any]) => {
  const slow = dot(sin(p.mul(1.9)), cos(p.yzx.mul(1.6)))
  const quick = dot(sin(p.mul(4.3).add(1.7)), cos(p.zxy.mul(3.8)))
  return slow.mul(0.27).add(quick.mul(0.13)).add(0.5).clamp(0, 1)
})

const EDGE = 0.035

export function makeFire(count: number) {
  const material = flatInk(THREE.DoubleSide)
  const spot = varyingProperty('vec3', 'fireSpot') as any
  const mood = varyingProperty('vec2', 'fireMood') as any
  const place = (time: any) => {
    const { form, tint } = traits()
    const age = ageOf(time).toVar()
    const swelling = exp(age.mul(-11)).oneMinus()
    const bulge = lumps((positionLocal as any).mul(1.5).add(tint.w.mul(31))).sub(0.5).mul(0.42).add(1)
    const size = form.x.mul(swelling.mul(0.82).add(0.18)).mul(age.mul(0.24).add(1)).mul(aliveAt(age)).toVar()
    const at = drifted(time).toVar()
    return at.add((positionLocal as any).mul(size).mul(bulge).mul(shy(at, size)))
  }
  material.positionNode = moving(
    () => {
      spot.assign(positionLocal)
      mood.assign(vec2(ageOf(clock.now), traits().tint.w))
      return place(clock.now)
    },
    () => place(clock.past)
  )
  const pale = ink('#fffbe0')
  const yellow = ink('#ffd81f')
  const orange = ink('#ff8412')
  const red = ink('#f2301f')
  const violet = ink('#7a35a8')
  const dusk = ink('#40256f')
  material.colorNode = (Fn as any)(() => {
    const age = mood.x
    const grain = lumps(spot.mul(1.75).add(mood.y.mul(47)).sub(vec3(0, age.mul(1.8), 0))).toVar()
    const eaten = smoothstep(0.42, 1, age).mul(1.02)
    Discard(grain.lessThan(eaten))
    const facing = dot(normalView, positionViewDirection).abs()
    const heat = age.mul(-1.42).add(1.02).add(grain.sub(0.5).mul(0.62)).add((facing as any).sub(0.55).mul(0.5)).add(spot.y.mul(-0.08)).toVar()
    const band = (from: any, to: any, at: number) => mix(from, to, smoothstep(at - EDGE, at + EDGE, heat))
    const tone = band(band(band(band(band(dusk, violet, 0.02), red, 0.2), orange, 0.4), yellow, 0.63), pale, 0.88).toVar()
    const singed = smoothstep(0.1, 0.03, grain.sub(eaten)).mul(step(0.45, age))
    tone.assign(mix(tone, orange, singed))
    tone.assign(mix(tone, mix(red, orange, 0.5), step((faceDirection as any), 0)))
    const shine = smoothstep(0.1, 0.9, heat).mul(0.75).add(0.92)
    return lit(tone, shine)
  })()
  return new Swarm('fire', new THREE.SphereGeometry(1, 22, 14), material, count)
}
