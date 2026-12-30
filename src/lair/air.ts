import * as THREE from 'three/webgpu'
import { Fn, If, attribute, cross, float, fract, length, mix, normalize, sin, smoothstep, varyingProperty, vec2, vec3, vec4 } from 'three/tsl'
import { uTime } from '../core/uniforms'
import { FLOOR, MIDDLE } from './plan.ts'
import type { Dials } from './skin.ts'

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1]
] as const
const EYE = { u: 14.7, y: 116.4, v: 19 } as const
const [FLAME, HALO, RAY, MOTE, MIST] = [0, 1, 2, 3, 4]
const MOON = [0.1454, 0.1988, 0.9692] as const
const REACH = 46
const RAYS = [
  [-7.5, 3.4, 0.085],
  [-2.6, 2.2, 0.12],
  [1.8, 3.8, 0.1],
  [6.4, 2.4, 0.09]
] as const
const MISTS = [
  [-5, 1.6, 9, 9, 2.6],
  [6, 1.4, 13, 8, 2.3],
  [-9, 1.5, -13, 8, 2.8],
  [9.5, 1.6, -15, 8, 2.8],
  [0.5, 2.4, 3, 7, 3]
] as const
const DUST = 64
const THIN = 1 / 256

type Triple = readonly [number, number, number]

export interface Air {
  geometry: THREE.BufferGeometry
  eyes: number
  all: number
}

export function createAir(): Air {
  const seat: number[] = []
  const corner: number[] = []
  const quirk: number[] = []
  const card = (kind: number, [u, y, v]: Triple, wide: number, high: number, gain: number, seed: number, more = 0) => {
    for (const [a, b] of CORNERS) {
      seat.push(u, y - MIDDLE, v)
      corner.push(a, b, kind, seed)
      quirk.push(wide, high, gain, more)
    }
  }
  for (const side of [-1, 1]) {
    card(FLAME, [side * EYE.u, EYE.y, EYE.v], 8.6, 7.6, 1, side * 1.7 + 3)
    card(HALO, [side * EYE.u, EYE.y, EYE.v + 10], 23, 20, 0.34, 0)
  }
  const eyes = (corner.length / 16) * 6
  RAYS.forEach(([u, wide, gain], i) => card(RAY, [u, FLOOR + 0.2, -4], wide, REACH, gain, i * 1.9))
  MISTS.forEach(([u, up, v, wide, high], i) => card(MIST, [u, FLOOR + up, v], wide, high, 0.07, i * 2.3, i === 4 ? 1 : 0))
  let dice = 7
  const roll = () => ((dice = (dice * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < DUST; i++) card(MOTE, [(roll() - 0.5) * 21, FLOOR + 0.6 + roll() * 7, -14 + roll() * 36], 0.045 + roll() * 0.05, 1, 0.5 + roll() * 0.6, roll() * 40)
  const count = corner.length / 16
  const index: number[] = []
  for (let i = 0; i < count; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seat), 3))
  geometry.setAttribute('corner', new THREE.BufferAttribute(new Float32Array(corner), 4))
  geometry.setAttribute('quirk', new THREE.BufferAttribute(new Float32Array(quirk), 4))
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -15, 14), 66)
  return { geometry, eyes, all: index.length }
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
    const eye = dials.eye as any
    const seed = corner.w
    If(kind.greaterThan(2.5).and(kind.lessThan(3.5)), () => {
      const drift = fract(uTime.mul(0.012).add(seed.mul(0.137)))
      p.addAssign(vec3(sin(uTime.mul(0.21).add(seed)).mul(0.9), drift.sub(0.5).mul(3), sin(uTime.mul(0.17).add(seed.mul(1.7))).mul(1.1)))
    })
    const ahead: any = normalize(eye.sub(p)).toVar()
    const far: any = length(eye.sub(p)).toVar()
    const right: any = normalize(vec3(ahead.z, 0, ahead.x.negate())).toVar()
    const up = cross(ahead, right).toVar()
    const strength = quirk.z.toVar()
    If(kind.lessThan(0.5), () => {
      p.addAssign(ahead.mul(2))
      strength.mulAssign(mix(0.75, 1.5, smoothstep(90, 420, far)).mul(dials.eyes))
    }).ElseIf(kind.lessThan(1.5), () => {
      p.addAssign(ahead.mul(12))
      strength.mulAssign(smoothstep(40, 380, far).mul(dials.eyes))
    }).ElseIf(kind.lessThan(2.5), () => {
      const axis = vec3(...MOON)
      const middle = p.add(axis.mul(quirk.y.mul(0.5)))
      const toward: any = normalize(eye.sub(middle)).toVar()
      right.assign(normalize(cross(axis, toward)))
      up.assign(axis)
      p.addAssign(axis.mul(quirk.y.mul(0.5)))
      strength.mulAssign(smoothstep(0.995, 0.8, axis.dot(toward).abs()).mul(sin(uTime.mul(0.23).add(seed)).mul(0.2).add(0.8)))
    }).ElseIf(kind.greaterThan(3.5), () => {
      p.addAssign(vec3(sin(uTime.mul(0.11).add(seed)).mul(1.4), sin(uTime.mul(0.19).add(seed.mul(2))).mul(0.2), sin(uTime.mul(0.09).add(seed.mul(3))).mul(1.2)))
      strength.mulAssign(smoothstep(2, 12, far).mul(mix(float(1), dials.eyes.mul(1.6), quirk.w)))
    }).Else(() => {
      strength.mulAssign(smoothstep(0.6, 3, far).mul(smoothstep(46, 24, far)).mul(sin(uTime.mul(0.7).add(seed.mul(5))).mul(0.35).add(0.65)))
    })
    const tall = mix(quirk.y, quirk.x, kind.greaterThan(2.5).and(kind.lessThan(3.5)).select(float(1), float(0)))
    const half = kind.greaterThan(1.5).and(kind.lessThan(2.5)).select(tall.mul(0.5), tall)
    p.addAssign(right.mul(corner.x.mul(quirk.x))).addAssign(up.mul(corner.y.mul(half)))
    look.assign(vec4(corner.xy, kind, seed))
    own.assign(strength)
    return p
  })() as any
  material.colorNode = Fn(() => {
    const spot = look.xy
    const kind = look.z
    const out = vec3(0).toVar()
    If(kind.lessThan(0.5), () => {
      const lick = sin(spot.x.mul(5).add(sin(spot.y.mul(3).sub(uTime.mul(1.1)).add(look.w)).mul(1.2))).mul(sin(spot.y.mul(4.4).sub(uTime.mul(1.6)).add(look.w.mul(3))))
      const heat = smoothstep(1, 0.08, length(spot.mul(vec2(1, 1.06))).add(lick.mul(0.09))).toVar()
      out.assign(mix(vec3(0.02, 0.3, 0.9), vec3(0.16, 1.5, 1.6), heat).mul(heat.mul(heat)).add(vec3(0.95, 1.25, 1.1).mul(smoothstep(0.62, 1, heat))))
    }).ElseIf(kind.lessThan(1.5), () => {
      const near = length(spot).oneMinus().max(0)
      out.assign(vec3(0.1, 0.85, 1).mul(near.mul(near).mul(near.mul(0.6).add(0.4))))
    }).ElseIf(kind.lessThan(2.5), () => {
      const across = spot.x.abs().oneMinus()
      const grain = sin(spot.x.mul(6).add(look.w)).mul(sin(spot.x.mul(11).sub(look.w.mul(2)))).mul(0.25).add(0.75)
      out.assign(vec3(0.34, 0.72, 1).mul(across.mul(across).mul(grain).mul(smoothstep(-1, -0.72, spot.y)).mul(smoothstep(1, 0.1, spot.y))))
    }).ElseIf(kind.lessThan(3.5), () => {
      const near = length(spot).oneMinus().max(0)
      out.assign(vec3(0.5, 0.85, 1).mul(near.mul(near).mul(1.6)))
    }).Else(() => {
      const near = length(spot).oneMinus().max(0)
      const curl = sin(spot.x.mul(3.1).add(sin(spot.y.mul(2.3).add(uTime.mul(0.13)).add(look.w)).mul(1.3)).sub(uTime.mul(0.1))).mul(0.35).add(0.65)
      out.assign(vec3(0.3, 0.5, 0.86).mul(near.mul(near.mul(3).oneMinus().mul(-0.5).add(0.5).clamp(0, 1)).mul(curl)))
    })
    return vec4(out.mul(own).div(THIN), THIN)
  })() as any
  return material
}
