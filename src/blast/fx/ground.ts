import * as THREE from 'three/webgpu'
import { Fn, exp, float, mix, positionLocal, smoothstep, step, varyingProperty, vec2, vec3, vec4 } from '../../weather/tsl'
import { veil, type Air } from '../../weather/air'
import { lumps } from './fire'
import { ink, lit } from './ink'
import { Swarm, ageOf, aliveAt, clock, traits } from './swarm'

const HIGH = 1.4

const polar = (segments: number, rings: number) => {
  const points: number[] = []
  const index: number[] = []
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2
      points.push(Math.cos(a), Math.sin(a), j / rings)
    }
  const wide = segments + 1
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < segments; i++) {
      const at = j * wide + i
      index.push(at, at + wide, at + 1, at + 1, at + wide, at + wide + 1)
    }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setIndex(index)
  return geometry
}

const draped = (air: Air, xz: any, rise: number) => {
  const { birth, form } = traits()
  const raised = form.w.sub(air.heightAt(birth.xz)).toVar()
  const land = air.heightAt(xz).add(raised)
  return vec3(xz.x, mix(land, form.w, step(HIGH, raised.abs())).add(rise), xz.y)
}

const settle = (material: any, order: number, swarm: Swarm) => {
  material.polygonOffset = true
  material.polygonOffsetFactor = -3
  material.polygonOffsetUnits = -6
  swarm.mesh.renderOrder = order
  return swarm
}

export function makeRings(air: Air, count: number) {
  const material = veil(air.ctx)
  const mood = varyingProperty('vec2', 'ringMood') as any
  const dye = varyingProperty('vec3', 'ringDye') as any
  material.positionNode = (Fn as any)(() => {
    const { birth, form, tint } = traits()
    const age = ageOf(clock.now).toVar()
    const share = (positionLocal as any).z
    const reach = form.x.mul(exp(age.mul(-3.6)).oneMinus().mul(1.028))
    const thick = form.x.mul(0.4).mul(age.oneMinus().max(0).pow(1.2)).min(reach)
    const radius = reach.sub(thick.mul(share)).mul(aliveAt(age))
    mood.assign(vec2(share, age))
    dye.assign(tint.rgb)
    return draped(air, birth.xz.add((positionLocal as any).xy.mul(radius)), 0.16)
  })()
  const white = ink('#fffdf2')
  material.colorNode = (Fn as any)(() => {
    const share = mood.x
    const body = smoothstep(0, 0.12, share).mul(smoothstep(1, 0.55, share))
    const alpha = body.mul(smoothstep(1, 0.5, mood.y)).mul(0.92)
    return vec4(lit(mix(white, dye, smoothstep(0.25, 0.8, share)), 1.05).mul(alpha), alpha)
  })()
  return settle(material, 2, new Swarm('rings', polar(52, 3), material, count))
}

export function makeScorch(air: Air, count: number) {
  const material = veil(air.ctx, true, 'scale')
  const spot = varyingProperty('vec4', 'scorchSpot') as any
  const seed = varyingProperty('float', 'scorchSeed') as any
  material.positionNode = (Fn as any)(() => {
    const { birth, form, tint } = traits()
    const age = ageOf(clock.now).toVar()
    const share = (positionLocal as any).z
    const local = (positionLocal as any).xy.mul(share)
    spot.assign(vec4(local, share, age))
    seed.assign(tint.w)
    const grown = exp(age.mul(-160)).oneMinus()
    return draped(air, birth.xz.add(local.mul(form.x).mul(grown).mul(aliveAt(age))), 0.13)
  })()
  const soot = ink('#5b4a8c')
  material.colorNode = (Fn as any)(() => {
    const grain = lumps(vec3(spot.x.mul(3.1), seed.mul(41), spot.y.mul(3.1)))
    const edge = spot.z.add(grain.sub(0.5).mul(0.62))
    const mark = smoothstep(0.82, 0.7, edge).mul(0.55).add(smoothstep(0.52, 0.42, edge).mul(0.45)).mul(smoothstep(1, 0.62, spot.w))
    return vec4(mix(vec3(1), soot.mul(0.62), mark), float(1))
  })()
  return settle(material, 1, new Swarm('scorch', polar(28, 5), material, count))
}
