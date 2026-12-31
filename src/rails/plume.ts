import type { Vec } from '../physics/math.ts'

export const STEP = 0.1
export const STEPS = 30
const DRAG = 1.4
const BODY = 1.7
const FRAME = 0.6
const LARGE = 0.26

export interface Sight {
  readonly lens: readonly Vec[]
  readonly car: readonly Vec[]
}

const row = () => Array.from({ length: STEPS }, (): Vec => ({ x: 0, y: 0, z: 0 }))
const unit = (value: number) => Math.min(1, Math.max(0, value))

export const blankSight = (): Sight => ({ lens: row(), car: row() })

export const girth = (size: number, age: number) => {
  const gone = unit((age - 0.42) / 0.58)
  return size * (1 - Math.exp(-9 * age)) * (1 - gone * gone * (3 - 2 * gone))
}

export const drift = (time: number) => (1 - Math.exp(-DRAG * time)) / DRAG

export function roomFor(from: Vec, vx: number, vy: number, vz: number, size: number, life: number, { lens, car }: Sight) {
  let least = Infinity
  for (let i = 0; i < STEPS; i++) {
    const t = (i + 1) * STEP
    if (t >= life) break
    const gone = drift(t)
    const eye = lens[i]
    const px = from.x + vx * gone - eye.x
    const py = from.y + vy * gone - eye.y
    const pz = from.z + vz * gone - eye.z
    const cx = car[i].x - eye.x
    const cy = car[i].y - eye.y
    const cz = car[i].z - eye.z
    const near = Math.max(0.01, Math.hypot(px, py, pz))
    const far = Math.max(0.01, Math.hypot(cx, cy, cz))
    if (near > far + BODY) continue
    const wide = Math.asin(Math.min(1, girth(size, t / life) / near))
    const apart = Math.acos(Math.min(1, Math.max(-1, (px * cx + py * cy + pz * cz) / (near * far))))
    least = Math.min(least, apart - wide - Math.asin(Math.min(1, BODY / far)))
    if (apart < FRAME) least = Math.min(least, LARGE - wide)
  }
  return least
}
