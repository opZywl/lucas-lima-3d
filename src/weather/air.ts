import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, cross, dot, exp, float, length, max, mix, mod, mrt, normalize, positionPrevious, positionView, screenUV, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from './tsl'
import { backdropDepth } from '../core/backdrop'
import type { Ctx } from '../core/context'
import { uCar, uCarVelocity, uDelta, uSunColor, uSunDirection, uTime, uWeights } from '../core/uniforms'
import type { Sky } from '../sky/sky'
import { PAINT, type WorldMaps } from '../terrain/maps'
import type { Pool } from './pool'

export const uDrift = uniform(new THREE.Vector3())
export const uDriftBefore = uniform(new THREE.Vector3())
export const uBreeze = uniform(new THREE.Vector3())
export const uReproject = uniform(new THREE.Matrix4())
export const uLens = uniform(new THREE.Vector2(1, 1))
export const uCalm = uniform(1)
export const uEyeVelocity = uniform(new THREE.Vector3())
export const uSteady = uniform(1)
export const uGold = uniform(1)

const SHUTTER = 1 / 95

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k

export const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}

const carried = (Fn as any)(() => {
  const depth = backdropDepth(screenUV).toVar()
  const spot = vec2(screenUV.x.mul(2).sub(1), screenUV.y.oneMinus().mul(2).sub(1)).toVar()
  const seen = vec3((spot as any).mul(uLens).mul(depth.negate()), depth)
  const world = (cameraWorldMatrix as any).mul(vec4(seen, 1)).xyz.toVar()
  const riding = step(length(world.sub(uCar).sub(vec3(0, 0.6, 0))), 2.6)
  world.subAssign((uCarVelocity as any).mul(uDelta).mul(riding))
  const before = (uReproject as any).mul(vec4(world, 1)).toVar()
  return spot.sub(before.xy.div(before.w))
})

export type Blend = 'over' | 'scale'

export function veil(ctx: Ctx, soft = true, blend: Blend = 'over') {
  const material: any = new THREE.NodeMaterial()
  material.lights = false
  material.fog = false
  material.transparent = true
  material.depthWrite = false
  material.side = THREE.DoubleSide
  material.blending = THREE.CustomBlending
  material.blendEquation = THREE.AddEquation
  material.blendSrc = blend === 'over' ? THREE.OneFactor : THREE.DstColorFactor
  material.blendDst = blend === 'over' ? THREE.OneMinusSrcAlphaFactor : THREE.ZeroFactor
  material.blendSrcAlpha = THREE.ZeroFactor
  material.blendDstAlpha = THREE.OneFactor
  if (soft && ctx.quality.taa) material.mrtNode = (mrt as any)({ velocity: carried() })
  return material
}

export const moving = (now: () => any, before: () => any) =>
  (Fn as any)((builder: any) => {
    const place = now().toVar()
    if (builder.needsPreviousData?.()) positionPrevious.assign(before())
    return place
  })()

export const spaced = (width: any) => smoothstep(0, width, positionView.z.sub(backdropDepth(screenUV)))

export function cards(count: number, extras: Record<string, THREE.InstancedBufferAttribute> = {}, seed = 7) {
  const random = seeded(seed * 7919 + 13)
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < seeds.length; i++) seeds[i] = random()
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2))
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
  for (const [name, attributeData] of Object.entries(extras)) geometry.setAttribute(name, attributeData)
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.instanceCount = count
  return geometry
}

export function staged(geometry: THREE.BufferGeometry, material: any, name: string, order: number) {
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9000)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.renderOrder = order
  return mesh
}

export const vivid = (color: any, amount: any) => mix(vec3(dot(color, vec3(0.3, 0.55, 0.15))), color, amount)

export const seedOf = () => (attribute as any)('seed', 'vec4')

export const viewRight = () => vec3((cameraViewMatrix as any).element(0).x, (cameraViewMatrix as any).element(1).x, (cameraViewMatrix as any).element(2).x)
export const viewUp = () => vec3((cameraViewMatrix as any).element(0).y, (cameraViewMatrix as any).element(1).y, (cameraViewMatrix as any).element(2).y)

export const turned = (corner: any, angle: any) => {
  const c = angle.cos().toVar()
  const s = angle.sin().toVar()
  return vec2(corner.x.mul(c).sub(corner.y.mul(s)), corner.x.mul(s).add(corner.y.mul(c)))
}

export const facing = (at: any, offset: any) => at.add(viewRight().mul(offset.x)).add(viewUp().mul(offset.y))

export const smeared = (at: any, corner: any, size: any, spin: any, velocity: any) => {
  const offset = turned(corner, spin).mul(size).toVar()
  const flow = velocity.sub(uEyeVelocity).toVar()
  const flat = vec2(dot(flow, viewRight()), dot(flow, viewUp())).toVar()
  const speed = length(flat).max(0.0001).toVar()
  const along = flat.div(speed).toVar()
  return facing(at, offset.add(along.mul(dot(along, offset).div(size.max(0.00001))).mul(speed).mul(SHUTTER)))
}

export const aroundEye = (base: any, size: any, moved: any) => {
  const half = size.mul(0.5)
  return (mod as any)(base.mul(size).add(moved).sub(cameraPosition).add(half), size).sub(half).add(cameraPosition)
}

export const upright = (at: any, corner: any, width: any, height: any) => {
  const towards = normalize((cameraPosition as any).sub(at).mul(vec3(1, 0, 1))).toVar()
  const right = normalize(cross(vec3(0, 1, 0), towards))
  return at.add(right.mul(corner.x.mul(width))).add(vec3(0, 1, 0).mul(corner.y.mul(height)))
}

export const wake = (Fn as any)(([point, car, velocity]: [any, any, any]) => {
  const speed = length(velocity).toVar()
  const ahead = velocity.div(max(speed, 0.01)).toVar()
  const offset = point.sub(car).sub(vec3(0, 0.5, 0)).toVar()
  const along = dot(offset, ahead).toVar()
  const side = offset.sub(ahead.mul(along)).toVar()
  const reach = length(side).max(0.05).toVar()
  const behind = smoothstep(3.2, 0, along).mul(smoothstep(-15, -2, along))
  const near = exp(reach.mul(reach).mul(-0.2))
  const push = behind.mul(near).mul(smoothstep(3, 24, speed)).toVar()
  const turn = cross(ahead, side.div(reach))
  return side.div(reach).mul(1.5).add(vec3(0, 0.85, 0)).add(turn.mul(smoothstep(-1, -9, along).mul(1.3))).add(ahead.mul(1.1)).mul(push)
})

export class Air {
  readonly ctx: Ctx
  readonly maps: WorldMaps
  readonly sky: Sky
  readonly pool: Pool

  constructor(ctx: Ctx, maps: WorldMaps, sky: Sky, pool: Pool) {
    this.ctx = ctx
    this.maps = maps
    this.sky = sky
    this.pool = pool
  }

  get rich() {
    return this.ctx.quality.tier !== 'low'
  }

  sun(point: any) {
    const a = this.maps.paint(point.xz, PAINT.sun).level(0).rgb
    const serra = this.maps.paint(point.xz, PAINT.sky).level(0).r
    return dot(a, uWeights.xyz).add(serra.mul(uWeights.w))
  }

  snow(xz: any) {
    return this.maps.paint(xz, PAINT.sky).level(0).b
  }

  dome(level: any = 8) {
    return this.sky.radiance(vec3(0, 1, 0), level)
  }

  skyline(towards: any, level: any = 7) {
    return this.sky.radiance(normalize(vec3(towards.x, 0.12, towards.z)), level)
  }

  ambient(towards: any = vec3(1, 0, 0)) {
    return this.dome().mul(0.55).add(this.skyline(towards).mul(0.4))
  }

  phase(towards: any, focus = 6) {
    const facing = max(dot(towards, uSunDirection), 0)
    return (facing as any).pow(focus).mul(3).add((facing as any).pow(2).mul(0.6)).add(0.7)
  }

  key(point: any) {
    return (uSunColor as any).mul(this.sun(point))
  }

  lamps(point: any) {
    return this.pool.around(point)
  }

  heightAt(xz: any) {
    return this.maps.heightAt(xz)
  }

  size(distance: any, metres: any) {
    return metres.mul((cameraProjectionMatrix as any).element(1).y).div(distance)
  }
}

export const now = uTime as any
export const past = (uTime as any).sub(uDelta)
