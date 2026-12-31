import type { Line, Spot } from './line.ts'
import { TRAIN, type CarKind } from './timetable.ts'

export interface Pose extends Spot {
  yaw: number
  pitch: number
  roll: number
}

export const AXLES: Record<CarKind, readonly [front: number, rear: number]> = {
  engine: [2.3, 2.3],
  tender: [0.95, 0.95],
  wagon: [3.1, 3.1],
  coach: [2.95, 2.95],
  diner: [2.95, 2.95],
  lounge: [2.95, 2.95],
  last: [2.95, 1.25]
}

const LEAN = 0.0085
const MOST = 0.045
const SWING = 0.007
const HOP = 0.012

const front: Spot = { x: 0, y: 0, z: 0 }
const rear: Spot = { x: 0, y: 0, z: 0 }

export const blankPose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 })

export const middleOf = (index: number) => TRAIN[index].nose + TRAIN[index].long / 2

export function poseOf<T extends Pose>(line: Line, s: number, speed: number, index: number, out: T): T {
  const [ahead, behind] = AXLES[TRAIN[index].kind]
  const middle = s - middleOf(index)
  line.at(middle + ahead, front)
  line.at(middle - behind, rear)
  const dx = front.x - rear.x
  const dy = front.y - rear.y
  const dz = front.z - rear.z
  const share = behind / (ahead + behind)
  const alive = Math.min(1, speed / 6)
  out.x = rear.x + dx * share
  out.y = rear.y + dy * share + Math.abs(Math.sin(middle * 0.5027)) ** 6 * HOP * alive
  out.z = rear.z + dz * share
  out.yaw = Math.atan2(-dx, -dz)
  out.pitch = Math.atan2(dy, Math.hypot(dx, dz))
  const push = -line.bend(middle, 4) * speed * speed * LEAN
  out.roll = Math.max(-MOST, Math.min(MOST, push)) + Math.sin(middle * 0.41 + index * 1.7) * SWING * alive
  return out
}

export function inside(pose: Pose, x: number, y: number, z: number, out: Spot) {
  const c = Math.cos(pose.yaw)
  const s = Math.sin(pose.yaw)
  const dx = x - pose.x
  const dz = z - pose.z
  out.x = dx * c - dz * s
  out.y = y - pose.y
  out.z = dx * s + dz * c
  return out
}

export function outside(pose: Pose, x: number, y: number, z: number, out: Spot) {
  const c = Math.cos(pose.yaw)
  const s = Math.sin(pose.yaw)
  const flat = z * Math.cos(pose.pitch) + y * Math.sin(pose.pitch)
  out.x = pose.x + x * c + flat * s
  out.y = pose.y + y * Math.cos(pose.pitch) - z * Math.sin(pose.pitch)
  out.z = pose.z - x * s + flat * c
  return out
}
