import * as THREE from 'three/webgpu'
import { Discard, Fn, cameraPosition, clamp, cos, dot, exp, float, max, mix, positionLocal, sin, smoothstep, sqrt, step, transformNormalToView, uv, varyingProperty, vec2, vec4 } from './tsl'
import { moving, now, past } from './air'
import { flatPose } from './sixway'

export interface Puffy {
  at: any
  size: any
  tone: any
  turn: any
  glow: any
}

const LUMPS = 5

const popcorn = (Fn as any)(([p, turn]: [any, any]) => {
  const best = vec4(0, 0, 1, -1).toVar()
  const ball = (centre: any, radius: any, lift: number) => {
    const q = p.sub(centre).div(radius).toVar()
    const inside = dot(q, q).oneMinus().toVar()
    const z = sqrt(max(inside, 0)).toVar()
    const tall = z.mul(radius).add(lift).toVar()
    best.assign(mix(best, vec4(q, z, tall), step(0, inside).mul(step(best.w, tall))))
  }
  ball(vec2(0, 0), float(0.64), 0.14)
  for (let i = 0; i < LUMPS; i++) {
    const angle = turn.add((i * Math.PI * 2) / LUMPS)
    const radius = sin(turn.mul(7).add(i * 2.4)).mul(0.08).add(0.4)
    ball(vec2(cos(angle), sin(angle)).mul(0.53), radius, 0)
  }
  return best
})

export const pop = (age: any) => {
  const a = clamp(age, 0, 1).toVar()
  return exp(a.mul(-13)).mul(cos(a.mul(15))).oneMinus().mul(smoothstep(0.42, 1, a).oneMinus())
}

export const alive = (age: any) => step(0, age).mul(step(age, 1))

export const shy = (at: any, size: any, near = 0.8, far = 3) => smoothstep(near, far, (cameraPosition as any).sub(at).length().sub(size))

export function puffy(name: string, place: (time: any) => Puffy) {
  const right = varyingProperty('vec3', `${name}Right`) as any
  const up = varyingProperty('vec3', `${name}Up`) as any
  const towards = varyingProperty('vec3', `${name}Towards`) as any
  const dye = varyingProperty('vec4', `${name}Dye`) as any
  const spin = varyingProperty('float', `${name}Spin`) as any
  const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
  const stand = (time: any, keep: boolean) => {
    const { at, size, tone, turn, glow } = place(time)
    const pose = flatPose(at, cameraPosition)
    if (keep) {
      right.assign(pose.right)
      up.assign(pose.up)
      towards.assign(pose.towards)
      dye.assign(vec4(tone, glow))
      spin.assign(turn)
    }
    return at.add(pose.right.mul(positionLocal.x.mul(size))).add(pose.up.mul(positionLocal.y.mul(size)))
  }
  material.positionNode = moving(() => stand(now, true), () => stand(past, false))
  const shape = popcorn(vec2(uv().x.mul(2).sub(1), uv().y.mul(-2).add(1)), spin).toVar()
  material.colorNode = (Fn as any)(() => {
    Discard(shape.w.lessThan(0))
    return vec4(dye.rgb, 1)
  })()
  material.aoNode = smoothstep(-0.04, 0.4, shape.w).mul(0.6).add(0.4)
  material.normalNode = transformNormalToView(right.mul(shape.x).add(up.mul(shape.y)).add(towards.mul(shape.z))).normalize()
  material.emissiveNode = dye.rgb.mul(dye.a)
  return material
}
