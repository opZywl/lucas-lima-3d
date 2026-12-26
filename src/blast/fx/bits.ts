import type * as THREE from 'three/webgpu'
import { normalLocal, transformNormalToView } from 'three/tsl'
import { cos, exp, float, fract, mix, normalize, positionLocal, sin, smoothstep, step, varyingProperty, vec3 } from '../../weather/tsl'
import { moving } from '../../weather/air'
import { painted } from '../../core/paint'
import { flatInk, lit } from './ink'
import { Swarm, ageOf, aliveAt, bounced, clock, drifted, traits, tumble } from './swarm'

const shell = normalLocal as any

const axisOf = (seed: any) => normalize(vec3(sin(seed.mul(91.7)), cos(seed.mul(47.3)).add(0.35), sin(seed.mul(23.9).add(1.3))))

const turnAt = (time: any, seed: any, pace: number) => {
  const { birth } = traits()
  const t = time.sub(birth.w).max(0)
  return seed.mul(6.28).add(exp(t.mul(-1.15)).oneMinus().div(1.15).mul(seed.mul(9.1).fract().add(0.6)).mul(pace))
}

export function makeChunks(base: THREE.BufferGeometry, count: number) {
  const material: any = painted({ rough: 0.8 })
  const dye = varyingProperty('vec3', 'chunkDye') as any
  const facet = varyingProperty('vec3', 'chunkFacet') as any
  const shapeOf = (seed: any) => mix(vec3(0.62, 0.52, 0.58), vec3(1.35, 0.26, 0.46), step(0.45, fract(seed.mul(7.31))))
  const place = (time: any) => {
    const { form, tint } = traits()
    const age = ageOf(time).toVar()
    const size = form.x.mul(smoothstep(1, 0.8, age)).mul(aliveAt(age))
    const limb = (positionLocal as any).mul(shapeOf(tint.w)).mul(size)
    return bounced(time, form.x.mul(0.22)).add(tumble(limb, axisOf(tint.w), turnAt(time, tint.w, 15)))
  }
  material.positionNode = moving(
    () => {
      const { tint } = traits()
      dye.assign(tint.rgb)
      facet.assign(tumble(normalize(shell.div(shapeOf(tint.w))), axisOf(tint.w), turnAt(clock.now, tint.w, 15)))
      return place(clock.now)
    },
    () => place(clock.past)
  )
  material.colorNode = vec3(dye)
  material.normalNode = (transformNormalToView as any)(facet).normalize()
  const swarm = new Swarm('chunks', base, material, count)
  swarm.mesh.castShadow = true
  swarm.mesh.receiveShadow = true
  return swarm
}

export function makeStars(base: THREE.BufferGeometry, count: number) {
  const material: any = flatInk()
  const dye = varyingProperty('vec3', 'starDye') as any
  const facet = varyingProperty('vec3', 'starFacet') as any
  const place = (time: any) => {
    const { form, tint } = traits()
    const age = ageOf(time).toVar()
    const pop = smoothstep(0, 0.12, age).mul(smoothstep(1, 0.55, age)).mul(aliveAt(age))
    const limb = (positionLocal as any).mul(form.x.mul(pop))
    return drifted(time).add(tumble(limb, axisOf(tint.w), turnAt(time, tint.w, 9)))
  }
  material.positionNode = moving(
    () => {
      const { tint } = traits()
      dye.assign(tint.rgb)
      facet.assign(tumble(shell, axisOf(tint.w), turnAt(clock.now, tint.w, 9)))
      return place(clock.now)
    },
    () => place(clock.past)
  )
  const up = normalize(facet).y
  material.colorNode = lit(mix(vec3(dye).mul(vec3(1, 0.62, 0.42)), vec3(dye), smoothstep(-0.55, 0.35, up)), float(1.12))
  return new Swarm('stars', base, material, count)
}
