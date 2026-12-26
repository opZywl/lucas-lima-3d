import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, type BufferGeometry, type Camera } from 'three/webgpu'
import { Fn, attribute, cos, float, fract, length, max, mix, mod, normalize, positionGeometry, positionPrevious, sin, smoothstep, step, varying, vec3, vec4, uniform } from 'three/tsl'
import { Vector3 } from 'three/webgpu'
import type { Engine } from '../core/engine'
import { anchored } from './marks'
import { seeded } from './ease'
import { shapeOf } from './shapes'
import type { Tone } from './tones'

const SIDE = 34
const HIGH = 20

const scattered = (source: BufferGeometry, count: number, seed: number) => {
  const random = seeded(seed)
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(source.index)
  geometry.setAttribute('position', source.attributes.position)
  if (source.attributes.normal) geometry.setAttribute('normal', source.attributes.normal)
  geometry.setAttribute('seed', new InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, random), 4))
  geometry.instanceCount = count
  return geometry
}

export class Downpour {
  readonly mesh: Mesh
  readonly amount = uniform(0)
  readonly time = uniform(0)
  readonly gap = uniform(1 / 60)
  readonly wind = uniform(new Vector3())
  readonly eye = uniform(new Vector3())
  readonly drift = uniform(new Vector3())

  constructor(kind: 'rain' | 'snow', count: number, color: Tone, far: Tone) {
    const rain = kind === 'rain'
    const geometry = scattered(rain ? shapeOf('dash') : shapeOf('flake'), count, rain ? 71 : 23)
    const material = new MeshBasicNodeMaterial({ fog: false })
    const seed: any = attribute('seed', 'vec4')
    const { amount, wind, eye, drift } = this
    const range: any = vec3(SIDE, HIGH, SIDE)
    const place = (ago: any) => {
      const pace = seed.w.mul(0.35).add(0.82)
      const gone: any = (drift as any).sub(vec3(wind as any).mul(ago)).mul(pace)
      const raw = seed.xyz.mul(range).add(gone)
      const cell = mod(raw.sub(eye as any), range).sub(range.mul(vec3(0.5, 0.36, 0.5)))
      const middle: any = cell.add(eye as any)
      const shown = step(seed.w, amount as any).mul(smoothstep(1.6, 4.5, length(cell)))
      const local: any = positionGeometry
      if (rain) {
        const down = normalize(wind as any)
        const side = normalize(vec3((down as any).y, (down as any).x.negate(), 0))
        const depth = normalize((down as any).cross(side))
        const thick = float(0.62)
        return middle.add(side.mul(local.x.mul(thick))).add(depth.mul(local.z.mul(thick))).add((down as any).mul(local.y.mul(2.1))).mul(shown).add((eye as any).mul(float(1).sub(shown)).add(vec3(0, -400, 0).mul(float(1).sub(shown))))
      }
      const time: any = (this.time as any).sub(ago).mul(mix(1.2, 2.6, seed.w))
      const turn = time.add(seed.x.mul(40))
      const c = cos(turn)
      const s = sin(turn)
      const size = mix(0.34, 0.86, fract(seed.w.mul(7.3))).mul(shown)
      const flat: any = vec3(local.x.mul(c).sub(local.y.mul(s)), local.x.mul(s).add(local.y.mul(c)), local.z)
      const tilt = sin(time.mul(0.7).add(seed.y.mul(20)))
      const spun = vec3(flat.x.mul(cos(tilt)).add(flat.z.mul(sin(tilt))), flat.y, flat.z.mul(cos(tilt)).sub(flat.x.mul(sin(tilt))))
      const sway = vec3(sin(time.mul(0.9).add(seed.z.mul(30))), 0, cos(time.mul(0.8).add(seed.x.mul(30)))).mul(0.8)
      return middle.add(sway).add(spun.mul(size))
    }
    material.positionNode = (Fn as any)((builder: any) => {
      const now = place(float(0)).toVar()
      if (builder.needsPreviousData?.()) positionPrevious.assign(place(this.gap))
      return now
    })()
    const deep: any = varying(seed.w)
    material.colorNode = mix(vec3(...color), vec3(...far), fract(deep.mul(3.7)) as any) as any
    this.mesh = new Mesh(geometry, material)
    this.mesh.name = kind
    this.mesh.frustumCulled = false
  }

  step(dt: number, camera: Camera, wx: number, wy: number, wz: number, amount: number) {
    this.wind.value.set(wx, wy, wz)
    this.gap.value = dt
    this.time.value += dt
    const { x, y, z } = this.drift.value
    this.drift.value.set(x + wx * dt, y + wy * dt, z + wz * dt)
    this.eye.value.copy(camera.position)
    this.amount.value = amount
    this.mesh.visible = amount > 0.004
  }
}

export class Splashes {
  readonly mesh: Mesh
  readonly amount = uniform(0)
  readonly time = uniform(0)
  readonly eye = uniform(new Vector3())

  constructor(engine: Engine, count: number, color: Tone) {
    const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const geometry = scattered(flat, count, 5)
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })
    const seed: any = attribute('seed', 'vec4')
    const beat: any = (this.time as any).mul(mix(1.7, 2.6, seed.w)).add(seed.y.mul(9))
    const phase: any = fract(beat)
    const turn: any = beat.floor()
    const corner: any = varying(positionGeometry.xz as any)
    const life: any = varying(phase)
    material.positionNode = anchored(() => {
      const spot: any = fract(seed.xz.add(turn.mul((vec3 as any)(0.618, 0.381, 0).xy))).sub(0.5).mul(34)
      const reach: any = spot.add((this.eye as any).xz)
      const size = mix(0.25, 1.5, phase).mul(step(seed.w, this.amount as any))
      const y = (engine.maps.heightAt as any)(reach).add(0.16)
      return (vec3 as any)(reach.x.add(positionGeometry.x.mul(size)), y, reach.y.add((positionGeometry as any).z.mul(size)))
    })
    material.colorNode = (Fn as any)(() => {
      const away = length(corner).mul(2)
      const band = smoothstep(0.62, 0.7, away).mul(smoothstep(1, 0.92, away))
      return vec4(...color, band.mul(max(0, life.oneMinus())))
    })()
    this.mesh = new Mesh(geometry, material)
    this.mesh.name = 'splashes'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
  }

  step(dt: number, at: { x: number; y: number; z: number }, amount: number) {
    this.time.value += dt
    this.eye.value.set(at.x, at.y, at.z)
    this.amount.value = amount
    this.mesh.visible = amount > 0.004
  }
}
