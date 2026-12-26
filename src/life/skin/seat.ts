import { Vector3 } from 'three/webgpu'
import type { Body, Leg } from './body.ts'

export type Fold = 'under' | 'ahead'

const target = new Vector3()
const turned = new Vector3()
const AXIS = new Vector3(1, 0, 0)

const place = (body: Body, leg: Leg, x: number, ankleY: number, ankleZ: number, pitch: number, splay: number, yaw = 0) => {
  turned.copy(leg.foot).applyAxisAngle(AXIS, pitch)
  target.set(leg.rest.x * x, ankleY + turned.y, ankleZ + turned.z)
  body.reach(leg, target, pitch, splay, yaw)
}

const soleAngle = (leg: Leg, pitch: number, ankle: number) => {
  for (let i = 0; i < 30; i++) {
    turned.copy(leg.foot).applyAxisAngle(AXIS, pitch)
    const gap = ankle + turned.y
    if (Math.abs(gap - 0.004) < 0.002) break
    pitch += gap > 0.004 ? -0.04 : 0.04
  }
  return pitch
}

export const foldFront = (body: Body, leg: Leg, fold: Fold, forward = 0, spread = 1) => {
  const shoulder = body.wp[leg.bones[0]]
  const size = leg.foot.length()
  const [, lower] = leg.lengths
  if (fold === 'under') {
    turned.copy(leg.foot).applyAxisAngle(AXIS, -1.62)
    return place(body, leg, 0.92 * spread, Math.max(size * 0.26, 0.012 - turned.y), shoulder.z - lower * (0.42 + forward), -1.62, 0.35)
  }
  const ankle = Math.min(size * 0.55, shoulder.y * 0.7)
  place(body, leg, 0.96 * spread, ankle, shoulder.z - lower * (0.9 + forward), soleAngle(leg, 0.7, ankle), 0.45)
}

export const foldHind = (body: Body, leg: Leg, back = 0.5, spread = 1.15, pitch = 1.25, heel = 0) => {
  const hip = body.wp[leg.bones[0]]
  const size = leg.foot.length()
  const ankle = Math.max(size * 0.17, heel)
  place(body, leg, spread, ankle, hip.z + leg.lengths[1] * back, soleAngle(leg, pitch, ankle), 0.55)
}

export const straight = (body: Body, leg: Leg, z: number, lift = 0) => {
  target.copy(leg.rest)
  target.z = z
  target.y += lift
  body.reach(leg, target, 0)
}

export const shoulderSlack = (body: Body, leg: Leg) => {
  const shoulder = body.wp[leg.bones[0]]
  const [a, b] = leg.lengths
  return a + b + (leg.rest.y - leg.foot.y) - shoulder.y
}
