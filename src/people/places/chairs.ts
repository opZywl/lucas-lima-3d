import type { BiomeData, BodyData, LooseData } from '../../biomes/data.ts'
import { span } from '../mind/dice.ts'
import type { Flat, SeatPlan } from '../types.ts'
import { ahead, toward } from './scout.ts'
import type { Stage } from './stage.ts'

interface Seat {
  high: number
  wide: number
  deep: number
  way: 1 | -1 | 0
}

const LOW = 0.35
const TALL = 0.95
const STEP = 0.34
const LAP = 0.26
const TAKEN = 1.1
const TABLE = 2.8
const FULL = 0.62

const seatOf = ({ parts }: BodyData, scale: number): Seat | null => {
  let seat: Seat | null = null
  for (const { shape, at = [0, 0, 0], half, radius = 0, height = 0 } of parts) {
    const [hx, hy, hz] = shape === 'cylinder' ? [radius, height / 2, radius] : (half ?? [0, 0, 0])
    const high = (at[1] + hy) * scale
    if (high > LOW && high < TALL && Math.min(hx, hz) * scale > 0.3 && Math.abs(at[0]) + Math.abs(at[2]) < 0.2) seat = { high, wide: hx * scale, deep: hz * scale, way: 0 }
  }
  if (!seat) return null
  for (const { at = [0, 0, 0], half } of parts) {
    if (!half || (at[1] + half[1]) * scale < seat.high + 0.2) continue
    if (Math.abs(at[2]) < 0.2 || half[0] < half[2]) return null
    seat.way = at[2] < 0 ? 1 : -1
  }
  return seat
}

const rounds = (rows: readonly LooseData[], from: LooseData): Flat => {
  const set = rows.filter(({ proto, at }) => proto === from.proto && span(at[0] - from.at[0], at[2] - from.at[2]) < TABLE)
  return [set.reduce((sum, { at }) => sum + at[0], 0) / set.length, set.reduce((sum, { at }) => sum + at[2], 0) / set.length]
}

export const seats = (stage: Stage, { id, loose = [], bodies = {} }: BiomeData) => {
  const { scout, cast, luck } = stage
  for (const row of loose) {
    const { proto, at, yaw, scale } = row
    const seat = bodies[proto] && seatOf(bodies[proto], scale)
    if (!seat) continue
    const [x, y, z] = at
    const body = `${id}/${proto}/`
    const mine = cast.spots.filter((spot) => (spot.pose === 'sit' || spot.pose === 'nap' || spot.pose === 'guitar') && span(spot.at[0] - x, spot.at[2] - z) < TAKEN)
    const front = (deep: number) => deep + STEP
    for (const spot of mine) spot.chair = { body, at, front: front(LAP) }
    if (mine.length) continue
    const [cx, cz] = seat.way ? [0, 0] : rounds(loose, row)
    const face = seat.way ? yaw + (seat.way > 0 ? Math.PI : 0) : span(cx - x, cz - z) > 0.4 ? toward(x, z, cx, cz) : yaw
    const places = seat.wide > 0.9 ? (luck() < FULL ? [-0.44, 0.44] : [luck() < 0.5 ? -0.4 : 0.4]) : luck() < 0.8 ? [0] : []
    const lap = seat.way ? Math.max(0, seat.deep - LAP) : 0.06
    for (const place of places) {
      const [px, pz] = ahead(x + Math.cos(face) * place * seat.wide, z - Math.sin(face) * place * seat.wide, face, lap)
      const chair: SeatPlan = { body, at, front: seat.way ? front(LAP) : seat.deep + STEP }
      const [fx, fz] = ahead(px, pz, face, chair.front * (seat.way ? 1 : -1))
      if (!scout.solids.open(fx, y, fz)) continue
      stage.put(px, pz, face, 'sit', { at: [px, y, pz], seat: seat.high, chair })
    }
  }
}
