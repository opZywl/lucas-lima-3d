import type { ToyName } from './toys.ts'

export interface Gate {
  x: number
  z: number
  dx: number
  dz: number
  half: number
}

const EAST = -70
const WEST = -130
const MIDDLE = 420
const TURN = 21
const STRAIGHT = EAST - WEST
const ARC = Math.PI * TURN
export const LOOP = STRAIGHT * 2 + ARC * 2
const GATES = 8
const WIDE = 4.7
const SWERVE = [0, 0, -5.5, 5.5, 0, 0, 5.5, -5.5, 0]

export const track = (distance: number, out: { x: number; z: number; dx: number; dz: number }) => {
  let s = ((distance % LOOP) + LOOP) % LOOP
  const bend = (x: number, a: number) => {
    out.x = x + Math.cos(a) * TURN
    out.z = MIDDLE + Math.sin(a) * TURN
    out.dx = -Math.sin(a)
    out.dz = Math.cos(a)
    return out
  }
  const run = (x: number, z: number, way: number) => {
    out.x = x
    out.z = z
    out.dx = way
    out.dz = 0
    return out
  }
  if (s < ARC / 2) return bend(EAST, s / TURN)
  s -= ARC / 2
  if (s < STRAIGHT) return run(EAST - s, MIDDLE + TURN, -1)
  s -= STRAIGHT
  if (s < ARC) return bend(WEST, Math.PI / 2 + s / TURN)
  s -= ARC
  if (s < STRAIGHT) return run(WEST + s, MIDDLE - TURN, 1)
  s -= STRAIGHT
  return bend(EAST, Math.PI * 1.5 + s / TURN)
}

const gateAt = (k: number): Gate => {
  const spot = track((LOOP * k) / (GATES + 1), { x: 0, z: 0, dx: 0, dz: 0 })
  const aside = SWERVE[k]
  return { x: spot.x - spot.dz * aside, z: spot.z + spot.dx * aside, dx: spot.dx, dz: spot.dz, half: WIDE }
}

export const ARCH = gateAt(0)
export const PAIRS: readonly Gate[] = Array.from({ length: GATES }, (_, k) => gateAt(k + 1))

export const heading = (dx: number, dz: number) => Math.atan2(-dx, -dz)

export interface Leap {
  x: number
  z: number
  yaw: number
  hoop: readonly [number, number]
}

export const AFTER = 11.6
const leap = (x: number, z: number, yaw: number): Leap => ({ x, z, yaw, hoop: [x - Math.sin(yaw) * AFTER, z - Math.cos(yaw) * AFTER] })

export const LEAPS: readonly Leap[] = [leap(58, 423, -Math.PI / 2), leap(114, 440, Math.PI / 2)]

export const PARK = { x: 8, z: 446 }
export const BEAST = { x: 6, z: 407, yaw: 0.35 }

export const GUESTS: readonly { toy: ToyName; x: number; z: number; yaw: number }[] = [
  { toy: 'tumbler', x: -4.5, z: -8, yaw: 0.2 },
  { toy: 'tumbler', x: 10.5, z: -5, yaw: -0.4 },
  { toy: 'tumbler', x: 2.5, z: 11.5, yaw: 0.8 },
  { toy: 'ball', x: -11, z: 1, yaw: 0 },
  { toy: 'ball', x: 9, z: 9.5, yaw: 0 },
  { toy: 'donut', x: 4, z: -12.5, yaw: 0.3 },
  { toy: 'donut', x: -10, z: 11, yaw: 1.2 },
  { toy: 'donut', x: 17, z: 2, yaw: 2 },
  { toy: 'roller', x: -13, z: -9, yaw: 0.7 },
  { toy: 'roller', x: -4, z: 18, yaw: -0.3 },
  { toy: 'roller', x: 17, z: -11, yaw: -0.8 }
].map((item) => ({ ...item, toy: item.toy as ToyName, x: PARK.x + item.x, z: PARK.z + item.z }))
