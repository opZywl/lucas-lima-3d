export const TAU = Math.PI * 2
export const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
export const wrapAngle = (a: number) => a - TAU * Math.floor((a + Math.PI) / TAU)

export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export type Quat = Float32Array | number[]

export function attitude(yaw: number, pitch: number, roll: number, out: Quat, at = 0) {
  const cy = Math.cos(yaw / 2)
  const sy = Math.sin(yaw / 2)
  const cp = Math.cos(pitch / 2)
  const sp = Math.sin(pitch / 2)
  const cr = Math.cos(roll / 2)
  const sr = Math.sin(roll / 2)
  const x = cy * sp
  const y = sy * cp
  const z = -sy * sp
  const w = cy * cp
  out[at] = x * cr + y * sr
  out[at + 1] = y * cr - x * sr
  out[at + 2] = z * cr + w * sr
  out[at + 3] = w * cr - z * sr
}

export function rotate(q: Quat, at: number, x: number, y: number, z: number, out: Quat, to: number) {
  const qx = q[at]
  const qy = q[at + 1]
  const qz = q[at + 2]
  const qw = q[at + 3]
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[to] = x + qw * tx + qy * tz - qz * ty
  out[to + 1] = y + qw * ty + qz * tx - qx * tz
  out[to + 2] = z + qw * tz + qx * ty - qy * tx
}

export const bend = (k: number, from: number, to: number, leave: number, reach: number) =>
  from * (1 + 2 * k) * (1 - k) ** 2 + leave * k * (1 - k) ** 2 + to * k * k * (3 - 2 * k) + reach * k * k * (k - 1)

export function curve(keys: readonly number[], t: number) {
  const last = keys.length - 2
  if (t <= keys[0]) return keys[1]
  if (t >= keys[last]) return keys[last + 1]
  let i = 0
  while (keys[i + 2] <= t) i += 2
  const t0 = keys[i]
  const t1 = keys[i + 2]
  const v0 = keys[i + 1]
  const v1 = keys[i + 3]
  const gap = t1 - t0
  const mid = (v1 - v0) / gap
  const before = i > 0 ? (v0 - keys[i - 1]) / (t0 - keys[i - 2]) : 0
  const after = i + 2 < last ? (keys[i + 5] - v1) / (keys[i + 4] - t1) : 0
  const m0 = i > 0 ? (before * mid <= 0 ? 0 : (2 * before * mid) / (before + mid)) : 0
  const m1 = i + 2 < last ? (after * mid <= 0 ? 0 : (2 * after * mid) / (after + mid)) : 0
  return bend((t - t0) / gap, v0, v1, m0 * gap, m1 * gap)
}
