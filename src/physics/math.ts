export interface Vec {
  x: number
  y: number
  z: number
}

export interface Quat extends Vec {
  w: number
}

export const vec = (x = 0, y = 0, z = 0): Vec => ({ x, y, z })
export const quat = (x = 0, y = 0, z = 0, w = 1): Quat => ({ x, y, z, w })

export const clamp = (value: number, low: number, high: number) => (value < low ? low : value > high ? high : value)
export const unit = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const approach = (value: number, target: number, step: number) => (value < target ? Math.min(value + step, target) : Math.max(value - step, target))
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

export const grow = <T extends Float32Array | Uint32Array | Uint8Array | Int32Array>(old: T, size: number): T => {
  const next = new (old.constructor as any)(size) as T
  next.set(old as any)
  return next
}

export const turnBy = (v: Vec, q: Quat, out: Vec) => {
  const x = 2 * (q.y * v.z - q.z * v.y)
  const y = 2 * (q.z * v.x - q.x * v.z)
  const z = 2 * (q.x * v.y - q.y * v.x)
  out.x = v.x + q.w * x + q.y * z - q.z * y
  out.y = v.y + q.w * y + q.z * x - q.x * z
  out.z = v.z + q.w * z + q.x * y - q.y * x
  return out
}

export const slopeQuat = (yaw: number, normal: Vec, out: Quat = quat()) => {
  const half = 1 + normal.y
  const length = Math.sqrt(half * half + normal.x * normal.x + normal.z * normal.z) || 1
  const tx = normal.z / length
  const tz = -normal.x / length
  const tw = half / length
  const s = Math.sin(yaw / 2)
  const c = Math.cos(yaw / 2)
  out.x = tx * c - tz * s
  out.y = tw * s
  out.z = tz * c + tx * s
  out.w = tw * c
  return out
}
