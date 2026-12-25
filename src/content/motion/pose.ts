export function writePose(out: Float32Array, seat: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, scale: number) {
  const a = Math.cos(pitch)
  const b = Math.sin(pitch)
  const c = Math.cos(yaw)
  const d = Math.sin(yaw)
  const e = Math.cos(roll)
  const f = Math.sin(roll)
  const ce = c * e
  const cf = c * f
  const de = d * e
  const df = d * f
  out[seat] = (ce + df * b) * scale
  out[seat + 1] = a * f * scale
  out[seat + 2] = (cf * b - de) * scale
  out[seat + 3] = 0
  out[seat + 4] = (de * b - cf) * scale
  out[seat + 5] = a * e * scale
  out[seat + 6] = (df + ce * b) * scale
  out[seat + 7] = 0
  out[seat + 8] = a * d * scale
  out[seat + 9] = -b * scale
  out[seat + 10] = a * c * scale
  out[seat + 11] = 0
  out[seat + 12] = x
  out[seat + 13] = y
  out[seat + 14] = z
  out[seat + 15] = 1
}

export function poseTurn(yaw: number, pitch: number, roll: number, out: { x: number; y: number; z: number; w: number }) {
  const c1 = Math.cos(pitch / 2)
  const c2 = Math.cos(yaw / 2)
  const c3 = Math.cos(roll / 2)
  const s1 = Math.sin(pitch / 2)
  const s2 = Math.sin(yaw / 2)
  const s3 = Math.sin(roll / 2)
  out.x = s1 * c2 * c3 + c1 * s2 * s3
  out.y = c1 * s2 * c3 - s1 * c2 * s3
  out.z = c1 * c2 * s3 - s1 * s2 * c3
  out.w = c1 * c2 * c3 + s1 * s2 * s3
  return out
}
