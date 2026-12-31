export const lay = (data: Float32Array, start: number, bone: number, joints: ArrayLike<number>, x: number, y: number, z: number, q: ArrayLike<number>, sx: number, sy = sx, sz = sx) => {
  const i = start + bone * 12
  const j = bone * 3
  const qx = q[0]
  const qy = q[1]
  const qz = q[2]
  const qw = q[3]
  const jx = joints[j]
  const jy = joints[j + 1]
  const jz = joints[j + 2]
  data[i] = (1 - 2 * (qy * qy + qz * qz)) * sx
  data[i + 1] = 2 * (qx * qy - qw * qz) * sy
  data[i + 2] = 2 * (qx * qz + qw * qy) * sz
  data[i + 4] = 2 * (qx * qy + qw * qz) * sx
  data[i + 5] = (1 - 2 * (qx * qx + qz * qz)) * sy
  data[i + 6] = 2 * (qy * qz - qw * qx) * sz
  data[i + 8] = 2 * (qx * qz - qw * qy) * sx
  data[i + 9] = 2 * (qy * qz + qw * qx) * sy
  data[i + 10] = (1 - 2 * (qx * qx + qy * qy)) * sz
  data[i + 3] = x - data[i] * jx - data[i + 1] * jy - data[i + 2] * jz
  data[i + 7] = y - data[i + 4] * jx - data[i + 5] * jy - data[i + 6] * jz
  data[i + 11] = z - data[i + 8] * jx - data[i + 9] * jy - data[i + 10] * jz
}
