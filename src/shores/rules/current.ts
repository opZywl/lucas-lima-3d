import type { Flow } from '../../physics/water.ts'

export const EDGE = 560
export const RING = 600
export const HAVEN = { x: -606, z: -40, calm: 95, reach: 140 }
const FULL = 42

export const pull = (distance: number) => {
  const over = distance - EDGE
  return over <= 0 ? 0 : Math.min(FULL, 8 * (over / 40) ** 1.6)
}

const outside = (x: number, z: number) => {
  const share = (Math.hypot(x - HAVEN.x, z - HAVEN.z) - HAVEN.calm) / (HAVEN.reach - HAVEN.calm)
  return share <= 0 ? 0 : share >= 1 ? 1 : share * share * (3 - 2 * share)
}

export const adrift = (x: number, z: number) => (outside(x, z) < 1 ? 0 : Math.hypot(x, z))

export const withRing = (inner: Flow | null): Flow => (x, z, out) => {
  inner?.(x, z, out)
  const far = x * x + z * z
  if (far <= EDGE * EDGE) return
  const distance = Math.sqrt(far)
  const speed = pull(distance) * outside(x, z)
  out.x -= (x / distance) * speed
  out.z -= (z / distance) * speed
}
