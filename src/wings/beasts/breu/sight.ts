import { SIZE } from './body.ts'

const M = SIZE / 8.2

type Point = { x: number; y: number; z: number }

const HULL = [[1.17, 2.15, 2.05], [0.92, 0, 1.42]] as const
const LOAD = { lucas: 3.14, natal: 3.36, praia: 3.14, serra: 2.76, mistico: 3.2 }
const OPEN = -9

export function veil(eye: Point, car: Point, yaw: number, x: number, y: number, z: number, round: number, load: keyof typeof LOAD) {
  const cx = car.x - eye.x
  const cz = car.z - eye.z
  const dx = x - eye.x
  const dz = z - eye.z
  const near = Math.hypot(cx, cz)
  const away = Math.hypot(dx, dz)
  if (near < 2.8 || away < near + 1) return OPEN
  const lean = Math.atan2(dx * cz - dz * cx, dx * cx + dz * cz)
  const broad = Math.atan2(round, away)
  const s = Math.sin(yaw)
  const c = Math.cos(yaw)
  let need = OPEN
  for (const [side, top, long] of HULL) {
    let least = 4
    let most = -4
    let high = OPEN
    for (let i = 0; i < 4; i++) {
      const own = i & 1 ? side : -side
      const back = i & 2 ? long : -long
      const px = cx + c * own + s * back
      const pz = cz - s * own + c * back
      const turn = Math.atan2(px * cz - pz * cx, px * cx + pz * cz)
      least = Math.min(least, turn)
      most = Math.max(most, turn)
      high = Math.max(high, (car.y + (top || LOAD[load]) - eye.y) / Math.max(1, Math.hypot(px, pz)))
    }
    if (lean + broad > least && lean - broad < most) need = Math.max(need, eye.y + high * away - y + round)
  }
  return need
}

export const FACE = 1.25 * M
export const STOOP = { high: 1.8 * M, front: 9.2 * M } as const
export const PROUD = { high: 7.9 * M, front: 8.5 * M } as const
