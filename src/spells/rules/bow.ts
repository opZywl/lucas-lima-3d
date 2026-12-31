import type { Vec3Like } from '../../types.ts'

export interface Bend {
  x: number
  y: number
  z: number
  w: number
}

export function bowed(px: number, py: number, pz: number, { x, y, z, w: tall }: Bend, out: Vec3Like) {
  const u = Math.min(1.25, Math.max(-0.3, py / tall))
  const bow = Math.hypot(x + 1e-5, y)
  const wx = (x + 1e-5) / bow
  const wz = y / bow
  const lean = bow * u * u
  const s = Math.sin(lean)
  const c = Math.cos(lean)
  const turn = z * u
  const qx = px * Math.cos(turn) - pz * Math.sin(turn)
  const qz = px * Math.sin(turn) + pz * Math.cos(turn)
  const u3 = u * u * u
  const two = bow * bow
  const along = tall * ((bow * u3) / 3 - (two * bow * u3 * u3 * u) / 42)
  const up = tall * (u - (two * u3 * u * u) / 10 + (two * two * u3 * u3 * u3) / 216)
  const fore = qx * wx + qz * wz
  const aside = qz * wx - qx * wz
  const far = along + fore * c
  out.x = wx * far - wz * aside
  out.y = up - fore * s
  out.z = wz * far + wx * aside
  return out
}
