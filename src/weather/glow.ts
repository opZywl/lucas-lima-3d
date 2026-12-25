import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, cameraWorldMatrix, cross, dFdx, dFdy, dot, exp, float, length, max, mix, normalize, positionLocal, screenUV, sin, smoothstep, step, uv, varyingProperty, vec3, vec4 } from './tsl'
import { backdropDepth } from '../core/backdrop'
import { uTime } from '../core/uniforms'
import { cards, staged, uCalm, uLens, uSteady, veil, viewRight, viewUp, vivid, type Air } from './air'
import type { Beacon } from './pool'

const ROOM = 640

const flutter = (phase: any, flame: any) => {
  const t = (uTime as any).add(phase)
  const wave = sin(t.mul(11.3)).mul(0.4).add(sin(t.mul(17.9).add(1.3)).mul(0.3)).add(sin(t.mul(6.1).add(4.2)).mul(0.5))
  return wave.mul(0.13).mul(flame).mul(uCalm).add(1)
}

export class Glow {
  readonly halos: THREE.Mesh
  readonly pools: THREE.Mesh
  #beacons: Beacon[] = []
  #places = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #colors = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #traits = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4).setUsage(THREE.DynamicDrawUsage)
  #low: boolean

  constructor(air: Air) {
    this.#low = !air.rich
    this.halos = this.#makeHalos(air)
    this.pools = this.#low ? this.#makeDecals(air) : this.#makeVolumes(air)
    this.#resize()
  }

  #attributes() {
    return { place: this.#places, color: this.#colors, traits: this.#traits }
  }

  #nodes() {
    return { place: (attribute as any)('place', 'vec4'), color: (attribute as any)('color', 'vec4'), traits: (attribute as any)('traits', 'vec4') }
  }

  #makeHalos(air: Air) {
    const { place, color, traits } = this.#nodes()
    const shine = varyingProperty('vec4', 'haloShine') as any
    const depth = varyingProperty('float', 'haloDepth') as any
    const flame = varyingProperty('float', 'haloFlame') as any
    const material = veil(air.ctx)
    material.depthTest = this.#low
    material.positionNode = (Fn as any)(() => {
      const towards = (cameraPosition as any).sub(place.xyz).toVar()
      const away = length(towards).toVar()
      const strength = color.w.sqrt()
      const size = strength.mul(0.115).add(0.32).mul(smoothstep(900, 560, away)).add(away.mul(0.0052).mul(smoothstep(20, 160, away)))
      const veiled = smoothstep(1.2, 4.5, away).mul(smoothstep(820, 420, away))
      depth.assign(away)
      shine.assign(vec4(vivid(color.rgb, 1.45).mul(flutter(traits.x, traits.y)).mul(strength.mul(0.034).add(0.12)).mul(mix(float(0.8), float(1.9), smoothstep(30, 240, away))).mul(uSteady), veiled))
      flame.assign(traits.y.mul(smoothstep(120, 40, away)))
      const at = place.xyz.add(normalize(towards).mul(0.12))
      return at.add(viewRight().mul(positionLocal.x.mul(size))).add(viewUp().mul(positionLocal.y.mul(size)))
    })()
    material.colorNode = (Fn as any)(() => {
      const r = length(uv().mul(2).sub(1)).toVar()
      const core = exp(r.mul(r).mul(-26)).mul(1.7).mul(flame.mul(-0.92).add(1))
      const wide = exp(r.mul(-4.2)).mul(mix(float(0.5), float(0.3), flame))
      const rim = smoothstep(1, 0.4, r)
      const ahead = this.#low ? float(1) : smoothstep(-1.1, 0.35, backdropDepth(screenUV).negate().sub(depth))
      return vec4(shine.rgb.mul(core.add(wide)).mul(rim).mul(shine.a).mul(ahead), 0)
    })()
    return staged(cards(ROOM, this.#attributes(), 61), material, 'halos', 6)
  }

  #lift(air: Air) {
    return air.ambient().mul(Math.PI * 0.8).add(air.key((attribute as any)('place', 'vec4')).mul(0.6)).max(0.012)
  }

  #makeVolumes(air: Air) {
    const { place, color, traits } = this.#nodes()
    const power = varyingProperty('vec3', 'poolPower') as any
    const core = varyingProperty('vec4', 'poolCore') as any
    const base = varyingProperty('vec3', 'poolBase') as any
    const material = veil(air.ctx, true, 'scale')
    material.blendDst = THREE.OneFactor
    material.depthTest = false
    material.positionNode = (Fn as any)(() => {
      const away = length((cameraPosition as any).sub(place.xyz)).toVar()
      const reach = place.w
      const kept = traits.z.oneMinus().mul(smoothstep(170, 120, away)).toVar()
      const around = step(away, reach.mul(1.25)).toVar()
      power.assign(color.rgb.mul(color.w.div(Math.PI * 4)).mul(flutter(traits.x, traits.y)).mul(kept))
      base.assign(this.#lift(air))
      core.assign(vec4(place.xyz, reach))
      const span = mix(reach.mul(1.12), float(0), step(kept, 0.004))
      const ahead = vec3((cameraWorldMatrix as any).element(2).xyz).negate()
      const near = (cameraPosition as any).add(ahead.mul(0.5)).add(viewRight().mul(positionLocal.x.mul(uLens.x as any).mul(0.51))).add(viewUp().mul(positionLocal.y.mul(uLens.y as any).mul(0.51)))
      const far = place.xyz.add(viewRight().mul(positionLocal.x.mul(span))).add(viewUp().mul(positionLocal.y.mul(span)))
      return mix(far, near, around.mul(step(0.004, kept)))
    })()
    material.colorNode = (Fn as any)(() => {
      const depth = backdropDepth(screenUV).toVar()
      const spot = vec3(screenUV.x.mul(2).sub(1), screenUV.y.oneMinus().mul(2).sub(1), -1)
      const seen = spot.mul(vec3(uLens as any, 1)).mul(depth.negate())
      const world = (cameraWorldMatrix as any).mul(vec4(seen, 1)).xyz.toVar()
      const gap = core.xyz.sub(world).toVar()
      const distance = length(gap).toVar()
      const share = distance.div(core.w).toVar()
      const window = share.mul(share).mul(share).mul(share).oneMinus().max(0)
      const normal = normalize(cross(dFdx(world), dFdy(world))).toVar()
      const eye = (cameraPosition as any).sub(world)
      const upright = normal.mul(step(0, dot(normal, eye)).mul(2).sub(1))
      const facing = max(dot(upright, gap.div(max(distance, 0.05))), 0).mul(0.8).add(0.2)
      const amount = window.mul(window).mul(facing).div(distance.mul(distance).add(0.6))
      const already = base.add(air.lamps(world).mul(0.8))
      return vec4(power.mul(amount).div(already).min(9), 1)
    })()
    return staged(cards(ROOM, this.#attributes(), 62), material, 'pools', -5)
  }

  #makeDecals(air: Air) {
    const { place, color, traits } = this.#nodes()
    const power = varyingProperty('vec4', 'poolPower') as any
    const material = veil(air.ctx, false, 'scale')
    material.blendDst = THREE.OneFactor
    material.positionNode = (Fn as any)(() => {
      const away = length((cameraPosition as any).sub(place.xyz)).toVar()
      const drop = place.y.sub(air.heightAt(place.xz)).max(0.2)
      power.assign(vec4(color.rgb.mul(color.w.div(Math.PI * 4)).mul(flutter(traits.x, traits.y)).mul(smoothstep(170, 120, away)).div(this.#lift(air)), drop))
      const flat = place.xz.add(positionLocal.xy.mul(place.w))
      return vec3(flat.x, air.heightAt(flat).add(0.06), flat.y)
    })()
    material.colorNode = (Fn as any)(() => {
      const r = length(uv().mul(2).sub(1)).toVar()
      const d = r.mul(8).toVar()
      const gap = d.mul(d).add(power.w.mul(power.w)).add(0.5)
      return vec4(power.rgb.mul(smoothstep(1, 0.2, r)).mul(power.w).div(gap.mul(gap.sqrt())).min(10), 1)
    })()
    return staged(cards(ROOM, this.#attributes(), 62), material, 'pools', -5)
  }

  #resize() {
    for (const mesh of [this.halos, this.pools]) (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#beacons.length
  }

  add(beacon: Beacon) {
    if (this.#beacons.length >= ROOM) return
    const slot = this.#beacons.length
    this.#beacons.push(beacon)
    this.#places.setXYZW(slot, beacon.at.x, beacon.at.y, beacon.at.z, beacon.reach)
    this.#colors.setXYZW(slot, beacon.color.r, beacon.color.g, beacon.color.b, beacon.power)
    this.#traits.setXYZW(slot, beacon.phase, beacon.flame, beacon.baked ? 1 : 0, 0)
    this.#places.needsUpdate = this.#colors.needsUpdate = this.#traits.needsUpdate = true
    this.#resize()
  }

  update() {
    const count = this.#beacons.length
    this.halos.visible = this.pools.visible = count > 0
    const traits = this.#traits.array as Float32Array
    let changed = false
    for (let i = 0; i < count; i++) {
      const beacon = this.#beacons[i]
      if (beacon.baked) continue
      const at = i * 4 + 2
      if (Math.abs(traits[at] - beacon.share) < 0.003) continue
      traits[at] = beacon.share
      changed = true
    }
    if (changed) this.#traits.needsUpdate = true
  }
}
