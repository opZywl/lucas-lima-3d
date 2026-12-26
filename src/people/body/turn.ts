export type Mat = Float64Array

export const mat = (): Mat => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1])

export const mul = (out: Mat, a: Mat, b: Mat) => {
  const a0 = a[0]
  const a1 = a[1]
  const a2 = a[2]
  const a3 = a[3]
  const a4 = a[4]
  const a5 = a[5]
  const a6 = a[6]
  const a7 = a[7]
  const a8 = a[8]
  const b0 = b[0]
  const b1 = b[1]
  const b2 = b[2]
  const b3 = b[3]
  const b4 = b[4]
  const b5 = b[5]
  const b6 = b[6]
  const b7 = b[7]
  const b8 = b[8]
  out[0] = a0 * b0 + a1 * b3 + a2 * b6
  out[1] = a0 * b1 + a1 * b4 + a2 * b7
  out[2] = a0 * b2 + a1 * b5 + a2 * b8
  out[3] = a3 * b0 + a4 * b3 + a5 * b6
  out[4] = a3 * b1 + a4 * b4 + a5 * b7
  out[5] = a3 * b2 + a4 * b5 + a5 * b8
  out[6] = a6 * b0 + a7 * b3 + a8 * b6
  out[7] = a6 * b1 + a7 * b4 + a8 * b7
  out[8] = a6 * b2 + a7 * b5 + a8 * b8
  return out
}

export const copy = (out: Mat, a: Mat) => {
  for (let i = 0; i < 9; i++) out[i] = a[i]
  return out
}

export const bow = (out: Mat, by: ArrayLike<number>) => {
  const pitch = by[0]
  const yaw = by[1]
  const roll = by[2]
  const cx = Math.cos(pitch)
  const sx = -Math.sin(pitch)
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cz = Math.cos(roll)
  const sz = -Math.sin(roll)
  out[0] = cy * cz + sy * sx * sz
  out[1] = -cy * sz + sy * sx * cz
  out[2] = sy * cx
  out[3] = cx * sz
  out[4] = cx * cz
  out[5] = -sx
  out[6] = -sy * cz + cy * sx * sz
  out[7] = sy * sz + cy * sx * cz
  out[8] = cy * cx
  return out
}

export const flipSide = (m: Mat) => {
  m[1] = -m[1]
  m[2] = -m[2]
  m[3] = -m[3]
  m[6] = -m[6]
  return m
}

export const tidy = (m: Mat) => {
  let n = 1 / (Math.sqrt(m[0] * m[0] + m[3] * m[3] + m[6] * m[6]) || 1)
  m[0] *= n
  m[3] *= n
  m[6] *= n
  const d = m[0] * m[1] + m[3] * m[4] + m[6] * m[7]
  m[1] -= m[0] * d
  m[4] -= m[3] * d
  m[7] -= m[6] * d
  n = 1 / (Math.sqrt(m[1] * m[1] + m[4] * m[4] + m[7] * m[7]) || 1)
  m[1] *= n
  m[4] *= n
  m[7] *= n
  m[2] = m[3] * m[7] - m[6] * m[4]
  m[5] = m[6] * m[1] - m[0] * m[7]
  m[8] = m[0] * m[4] - m[3] * m[1]
  return m
}

export const lean = (out: Mat, a: Mat, b: Mat, t: number) => {
  for (let i = 0; i < 9; i++) out[i] = a[i] + (b[i] - a[i]) * t
  return tidy(out)
}
