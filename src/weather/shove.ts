import * as THREE from 'three/webgpu'
import { clamp, dot, exp, float, length, max, smoothstep, step, vec3 } from './tsl'
import { sharedArray, uCar, uCarVelocity } from '../core/uniforms'

const ROOM = 4
const PACE = 46
const SPREAD = 3.4

export interface Shove {
  x: number
  y: number
  z: number
  born: number
  reach: number
}

const slots = Array.from({ length: ROOM }, () => new THREE.Vector4(0, 0, -1e4, 1))
const uShoves = sharedArray(slots, 'vec4')

export const shoves: Shove[] = Array.from({ length: ROOM }, () => ({ x: 0, y: 0, z: 0, born: -1e4, reach: 1 }))
let next = 0

export function shoveFrom(at: THREE.Vector3, radius: number, time: number) {
  const reach = Math.max(12, radius * SPREAD)
  const shove = shoves[next]
  shove.x = at.x
  shove.y = at.y
  shove.z = at.z
  shove.born = time
  shove.reach = reach
  slots[next].set(at.x, at.z, time, reach)
  next = (next + 1) % ROOM
}

export const shoveAt = (shove: Shove, x: number, z: number) => {
  const dx = x - shove.x
  const dz = z - shove.z
  const gap = Math.hypot(dx, dz)
  if (gap > shove.reach) return null
  const share = 1 - gap / shove.reach
  return { x: dx / Math.max(gap, 0.3), z: dz / Math.max(gap, 0.3), delay: gap / PACE, power: share * share * (3 - 2 * share) }
}

export const shoved = (point: any, time: any) => {
  let sum: any = vec3(0)
  for (let i = 0; i < ROOM; i++) {
    const slot = (uShoves as any).element(i)
    const away = point.xz.sub(slot.xy).toVar()
    const gap = length(away).max(0.3).toVar()
    const age = time.sub(slot.z).sub(gap.div(PACE)).toVar()
    const strength = smoothstep(slot.w, 0, gap).mul(step(0, age)).mul(exp(age.mul(-1.9))).mul(smoothstep(0, 0.07, age))
    const out = away.div(gap).mul(strength).toVar()
    sum = sum.add(vec3(out.x, strength.mul(0.35), out.y))
  }
  return sum
}

export const draft = (point: any) => {
  const speed = length((uCarVelocity as any).xz).toVar()
  const ahead = (uCarVelocity as any).xz.div(max(speed, 0.01)).toVar()
  const away = point.xz.sub((uCar as any).xz).toVar()
  const along = dot(away, ahead).add(speed.mul(0.16)).toVar()
  const side = away.sub(ahead.mul(dot(away, ahead))).toVar()
  const reach = dot(side, side).add(along.mul(along).mul(0.35))
  const near = exp(reach.mul(-0.028)).mul(smoothstep(3, 20, speed)).mul(clamp(float(1).sub(point.y.sub((uCar as any).y).sub(3).max(0).mul(0.12)), 0, 1)).toVar()
  const out = side.div(length(side).max(0.4))
  const flow = ahead.mul(1.1).add(out.mul(0.9)).mul(near)
  return vec3(flow.x, near.mul(0.12), flow.y)
}

