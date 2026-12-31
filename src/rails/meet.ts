import type { Spot } from './line.ts'
import { inside, type Pose } from './pose.ts'
import { TRAIN, type CarKind } from './timetable.ts'

export interface Meet {
  car: number
  side: number
  nose: boolean
  deck: boolean
}

export const blankMeet = (): Meet => ({ car: -1, side: 1, nose: false, deck: false })

const HALF = 1.5
const DISC = 1.02
const APART = 1.12
const FLOOR = -1.4
const TOPS: Record<CarKind, number> = { engine: 4.05, tender: 3.55, wagon: 1.42, coach: 4.15, diner: 4.15, lounge: 4.15, last: 4.15 }
const spot: Spot = { x: 0, y: 0, z: 0 }

export function meets(poses: readonly Pose[], speed: number, x: number, y: number, z: number, yaw: number, out: Meet) {
  const ax = Math.sin(yaw) * APART
  const az = Math.cos(yaw) * APART
  for (let i = 0; i < poses.length; i++) {
    const pose = poses[i]
    const { kind, long } = TRAIN[i]
    const reach = long / 2 + DISC
    if (Math.abs(pose.x - x) > reach + 4 || Math.abs(pose.z - z) > reach + 4) continue
    const high = y - pose.y
    if (high < FLOOR || high > TOPS[kind] + 0.9) continue
    inside(pose, x, y, z, spot)
    const mx = spot.x
    const mz = spot.z
    if (kind === 'wagon' && high > 0.86) {
      if (high > 2 || Math.abs(mx) > 1.7 || Math.abs(mz) > long / 2 + 0.3) continue
      out.car = i
      out.side = mx < 0 ? -1 : 1
      out.nose = false
      out.deck = true
      return true
    }
    if (high > TOPS[kind]) continue
    const lead = i ? 0 : 0.2 + speed * 0.04
    for (let k = -1; k <= 1; k++) {
      inside(pose, x + ax * k, y, z + az * k, spot)
      if (Math.abs(spot.x) > HALF + DISC || spot.z > reach || spot.z < -reach - lead) continue
      if (i === TRAIN.length - 1 && mz > long / 2 - 0.4) continue
      out.car = i
      out.side = Math.abs(mx) < 0.3 ? 0 : mx < 0 ? -1 : 1
      out.nose = i === 0 && mz < -long / 2 + 1.5 && Math.abs(mx) < HALF + 0.6
      out.deck = false
      return true
    }
  }
  return false
}
