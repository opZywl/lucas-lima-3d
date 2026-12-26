export interface Spot3 {
  x: number
  y: number
  z: number
}

export interface Pose {
  position: Spot3
  quaternion: { x: number; y: number; z: number; w: number }
}

const HALF = { x: 0.95, y: 0.86, z: 2.12 }
const MIDDLE = 0.98

export function gapToCar(car: Pose, x: number, y: number, z: number): number {
  const { position: p, quaternion: q } = car
  const vx = x - p.x
  const vy = y - p.y
  const vz = z - p.z
  const qx = -q.x
  const qy = -q.y
  const qz = -q.z
  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)
  const lx = vx + q.w * tx + (qy * tz - qz * ty)
  const ly = vy + q.w * ty + (qz * tx - qx * tz) - MIDDLE
  const lz = vz + q.w * tz + (qx * ty - qy * tx)
  const ox = Math.max(0, Math.abs(lx) - HALF.x)
  const oy = Math.max(0, Math.abs(ly) - HALF.y)
  const oz = Math.max(0, Math.abs(lz) - HALF.z)
  return Math.sqrt(ox * ox + oy * oy + oz * oz)
}

export const flatGap = (a: Spot3, x: number, z: number) => Math.hypot(a.x - x, a.z - z)
