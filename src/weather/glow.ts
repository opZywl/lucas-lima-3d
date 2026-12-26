import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, cameraWorldMatrix, cross, dFdx, dFdy, dot, exp, float, length, max, mix, normalize, positionLocal, positionWorld, screenUV, sin, smoothstep, step, uv, varyingProperty, vec3, vec4 } from './tsl'
import { uTime } from '../core/uniforms'
import { cards, staged, uCalm, uLens, uSteady, veil, viewRight, viewUp, vivid, type Air } from './air'
import type { Lamp } from '../terrain/maps'

const ROOM = 640

export interface Beacon extends Lamp {
  flame: number
  phase: number
}

const flutter = (phase: any, flame: any) => {
  const t = (uTime as any).add(phase)
  const wave = sin(t.mul(2.9)).mul(0.5).add(sin(t.mul(4.7).add(1.3)).mul(0.25)).add(sin(t.mul(1.3).add(4.2)).mul(0.4))
  return wave.mul(0.07).mul(flame).mul(uCalm).add(1)
}

export class Glow {
  readonly halos: THREE.Mesh
  #count = 0
  #places = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #colors = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #traits = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)

  constructor(air: Air) {
    this.halos = this.#makeHalos(air)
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
    const flame = varyingProperty('float', 'haloFlame') as any
    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const towards = (cameraPosition as any).sub(place.xyz).toVar()
      const away = length(towards).toVar()
      const strength = color.w.sqrt()
      const size = strength.mul(0.115).add(0.32).mul(smoothstep(900, 560, away)).add(away.mul(0.0052).mul(smoothstep(20, 160, away)))
      const veiled = smoothstep(1.2, 4.5, away).mul(smoothstep(820, 420, away))
      shine.assign(vec4(vivid(color.rgb, 1.45).mul(flutter(traits.x, traits.y)).mul(strength.mul(0.034).add(0.12)).mul(mix(float(0.8), float(1.9), smoothstep(30, 240, away))).mul(uSteady), veiled))
      flame.assign(traits.y.mul(smoothstep(120, 40, away)))
      const at = place.xyz.add(normalize(towards).mul(mix(float(0.12), size.mul(0.45), traits.y)))
      return at.add(viewRight().mul(positionLocal.x.mul(size))).add(viewUp().mul(positionLocal.y.mul(size)))
    })()
    material.colorNode = (Fn as any)(() => {
      const r = length(uv().mul(2).sub(1)).toVar()
      const core = exp(r.mul(r).mul(-26)).mul(1.7).mul(flame.mul(-0.92).add(1))
      const wide = exp(r.mul(-4.2)).mul(mix(float(0.5), float(0.3), flame))
      const rim = smoothstep(1, 0.4, r)
      return vec4(shine.rgb.mul(core.add(wide)).mul(rim).mul(shine.a), 0)
    })()
    return staged(cards(ROOM, this.#attributes(), 61), material, 'halos', 6)
  }

  #resize() {
    ;(this.halos.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#count
    this.halos.visible = this.#count > 0
  }

  add(beacon: Beacon) {
    if (this.#count >= ROOM) return
    const slot = this.#count++
    this.#places.setXYZW(slot, beacon.at.x, beacon.at.y, beacon.at.z, beacon.reach)
    this.#colors.setXYZW(slot, beacon.color.r, beacon.color.g, beacon.color.b, beacon.power)
    this.#traits.setXYZW(slot, beacon.phase, beacon.flame, 0, 0)
    this.#places.needsUpdate = this.#colors.needsUpdate = this.#traits.needsUpdate = true
    this.#resize()
  }
}
