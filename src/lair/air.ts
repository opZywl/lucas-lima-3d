import * as THREE from 'three/webgpu'
import { Fn, If, attribute, cross, length, mix, normalize, sin, smoothstep, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { uTime } from '../core/uniforms'
import { MIDDLE } from './plan.ts'
import type { Dials } from './skin.ts'

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1]
] as const
const EYE = { u: 14.7, y: 116.4, v: 19 } as const
const FLAME = 0
const HALO = 1

type Triple = readonly [number, number, number]

export interface Air {
  geometry: THREE.BufferGeometry
  eyes: number
}

export function createAir(): Air {
  const seat: number[] = []
  const corner: number[] = []
  const quirk: number[] = []
  const card = (kind: number, [u, y, v]: Triple, wide: number, high: number, gain: number, seed: number) => {
    for (const [a, b] of CORNERS) {
      seat.push(u, y - MIDDLE, v)
      corner.push(a, b, kind, seed)
      quirk.push(wide, high, gain, 0)
    }
  }
  for (const side of [-1, 1]) {
    card(FLAME, [side * EYE.u, EYE.y, EYE.v], 8.6, 7.6, 1, side * 1.7 + 3)
    card(HALO, [side * EYE.u, EYE.y, EYE.v + 10], 23, 20, 0.34, 0)
  }
  const count = corner.length / 16
  const index: number[] = []
  for (let i = 0; i < count; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seat), 3))
  geometry.setAttribute('corner', new THREE.BufferAttribute(new Float32Array(corner), 4))
  geometry.setAttribute('quirk', new THREE.BufferAttribute(new Float32Array(quirk), 4))
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 20), 60)
  return { geometry, eyes: 4 * 6 }
}

export function airSkin(dials: Dials) {
  const seat: any = attribute('position', 'vec3')
  const corner: any = attribute('corner', 'vec4')
  const quirk: any = attribute('quirk', 'vec4')
  const look: any = varyingProperty('vec4', 'v_look')
  const own: any = varyingProperty('float', 'v_own')
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
  material.forceSinglePass = true
  material.positionNode = Fn(() => {
    const kind = corner.z
    const p = seat.toVar()
    const ahead: any = normalize((dials.eye as any).sub(p)).toVar()
    const far: any = length((dials.eye as any).sub(p)).toVar()
    const right: any = normalize(vec3(ahead.z, 0, ahead.x.negate())).toVar()
    const up = cross(ahead, right)
    const strength = quirk.z.mul(dials.eyes).toVar()
    If(kind.lessThan(0.5), () => {
      p.addAssign(ahead.mul(2))
      strength.mulAssign(mix(0.75, 1.5, smoothstep(90, 420, far)))
    }).Else(() => {
      p.addAssign(ahead.mul(12))
      strength.mulAssign(smoothstep(40, 380, far))
    })
    p.addAssign(right.mul(corner.x.mul(quirk.x))).addAssign(up.mul(corner.y.mul(quirk.y)))
    look.assign(vec4(corner.xy, kind, corner.w))
    own.assign(strength)
    return p
  })() as any
  material.colorNode = Fn(() => {
    const spot = look.xy
    const out = vec3(0).toVar()
    If(look.z.lessThan(0.5), () => {
      const lick = sin(spot.x.mul(5).add(sin(spot.y.mul(3).sub(uTime.mul(1.1)).add(look.w)).mul(1.2))).mul(sin(spot.y.mul(4.4).sub(uTime.mul(1.6)).add(look.w.mul(3))))
      const heat = smoothstep(1, 0.08, length(spot.mul(vec2(1, 1.06))).add(lick.mul(0.09))).toVar()
      out.assign(mix(vec3(0.02, 0.3, 0.9), vec3(0.16, 1.5, 1.6), heat).mul(heat.mul(heat)).add(vec3(0.95, 1.25, 1.1).mul(smoothstep(0.62, 1, heat))))
    }).Else(() => {
      const near = length(spot).oneMinus().max(0)
      out.assign(vec3(0.1, 0.85, 1).mul(near.mul(near).mul(near.mul(0.6).add(0.4))))
    })
    return vec4(out.mul(own), 1)
  })() as any
  return material
}
