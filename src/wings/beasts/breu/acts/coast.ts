import type { Quarry } from '../../../../hunt/pact.ts'
import { clamp, ease, wrapAngle } from '../../../math.ts'
import { M, type Self } from '../self.ts'

const TURNS = [0.35, 0.75, 1.15, 1.6]
const HANDS = [-1, 1]
const SPAN = 15 * M
const LIFT = 7 * M
const ROOM = 14 * M + 2
const DEEP = 6 * M
const CLOSE = 62
const FULL = 105

export interface Vantage {
  x: number
  y: number
  z: number
  hand: number
}

export interface Wanted {
  readonly late: number
  readonly share: readonly number[]
  readonly least: number
  readonly most: number
  readonly heights: readonly number[]
}

export const STRIKE: Wanted = { late: 1.7, share: [0.22, 0.31, 0.4], least: 28, most: 72, heights: [12, 20, 27, 34] }
export const PROUD: Wanted = { late: 1.4, share: [0.38, 0.47, 0.56], least: 40, most: 120, heights: [18, 26, 33] }

export function vantage(me: Self, target: Quarry, { late, share, least, most, heights }: Wanted, out: Vantage) {
  const { realm, field, car } = me
  const { camera } = realm.ctx
  const { position: eye } = camera
  const wide = Math.atan(1 / camera.projectionMatrix.elements[0])
  const tx = target.x + target.vx * late
  const tz = target.z + target.vz * late
  const away = Math.hypot(eye.x - tx, eye.z - tz) || 1
  const ux = (eye.x - tx) / away
  const uz = (eye.z - tz) / away
  const own = Math.atan2(ux, uz)
  const { hand: last } = out
  let best = 0
  for (const part of share) {
    const reach = clamp(away * part, least, most)
    for (const turn of TURNS) for (const hand of HANDS) {
      const c = Math.cos(turn) * reach
      const s = Math.sin(turn) * reach * hand
      const x = tx + ux * c - uz * s
      const z = tz + uz * c + ux * s
      if (field.floor(x, z) > 0 || Math.hypot(x - car.position.x, z - car.position.z) < CLOSE) continue
      const flat = Math.hypot(x - eye.x, z - eye.z)
      if (flat < CLOSE) continue
      const lean = Math.atan2(eye.x - x, eye.z - z)
      const seen = 1 - ease(wide * 0.55, wide, Math.abs(wrapAngle(lean - realm.view)) + SPAN / flat)
      if (seen < 0.05) continue
      const apart = ease(0.02, 0.12, Math.abs(wrapAngle(lean - own)))
      for (const y of heights) {
        if (field.hits(x, y, z, ROOM, DEEP)) continue
        const frame = seen * (1 - ease(0.24, 0.4, (y + LIFT - eye.y) / flat))
        const hope = frame * (1.7 * clamp(FULL / flat, 0.3, 1.2) + 0.6 * apart) + (hand === last ? 0 : 0.35) + me.random() * 0.2
        if (hope + 2.2 <= best) continue
        const rx = Math.cos(lean) * SPAN
        const rz = -Math.sin(lean) * SPAN
        const clear = (realm.clear(x, y + 2, z) ? 1 : 0) + (realm.clear(x + rx, y + LIFT, z + rz) ? 0.6 : 0) + (realm.clear(x - rx, y + LIFT, z - rz) ? 0.6 : 0)
        if (hope + clear <= best || !realm.views(x, y + 1, z, SPAN)) continue
        best = hope + clear
        out.x = x
        out.y = y
        out.z = z
        out.hand = hand
      }
    }
  }
  return best > 0
}
