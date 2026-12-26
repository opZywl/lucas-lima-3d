import type RAPIER from '@dimforge/rapier3d-compat'
import type { ColliderDesc } from '@dimforge/rapier3d-compat'
import type { ImpactKind, Surface } from '../types.ts'
import { quat, type Quat } from './math.ts'

export type Rapier = typeof RAPIER

export interface ShapeSpec {
  shape: 'box' | 'cylinder' | 'ball' | 'hull' | 'mesh'
  half?: ArrayLike<number>
  radius?: number
  height?: number
  points?: ArrayLike<number>
  indices?: ArrayLike<number>
}

export interface PlacedSpec {
  at: ArrayLike<number>
  yaw?: number
  quat?: ArrayLike<number>
}

export interface StaticSpec extends ShapeSpec, Partial<PlacedSpec> {
  surface: Surface
  friction?: number
  restitution?: number
  slender?: boolean
}

export interface DynamicPart extends ShapeSpec {
  at?: ArrayLike<number>
  yaw?: number
  quat?: ArrayLike<number>
}

export interface DynamicSpec extends Partial<ShapeSpec>, PlacedSpec {
  id: string
  mass: number
  impact: ImpactKind
  parts?: DynamicPart[]
  friction?: number
  restitution?: number
  sleeping?: boolean
  sinkRatio?: number
  damping?: number
}

const floats = (list: ArrayLike<number>) => (list instanceof Float32Array ? list : Float32Array.from(list))
const whole = (list: ArrayLike<number>) => (list instanceof Uint32Array ? list : Uint32Array.from(list))

export const rotationOf = (spec: { yaw?: number; quat?: ArrayLike<number> }, out: Quat) => {
  const { quat, yaw = 0 } = spec
  out.x = quat ? quat[0] : 0
  out.y = quat ? quat[1] : Math.sin(yaw / 2)
  out.z = quat ? quat[2] : 0
  out.w = quat ? quat[3] : Math.cos(yaw / 2)
  return out
}

export const describeShape = (R: Rapier, spec: ShapeSpec, solid = false): ColliderDesc => {
  const { shape, half, radius = 0.5, height = 1, points, indices } = spec
  if (shape === 'box') {
    if (!half) throw new Error('box needs half')
    return R.ColliderDesc.cuboid(half[0], half[1], half[2])
  }
  if (shape === 'ball') return R.ColliderDesc.ball(radius)
  if (shape === 'cylinder') return R.ColliderDesc.cylinder(height / 2, radius)
  if (!points || points.length < 9) throw new Error(`${shape} needs points`)
  if (shape === 'mesh' && !solid) {
    if (!indices) throw new Error('mesh needs indices')
    return R.ColliderDesc.trimesh(floats(points), whole(indices), R.TriMeshFlags.FIX_INTERNAL_EDGES)
  }
  return R.ColliderDesc.convexHull(floats(points)) ?? R.ColliderDesc.convexHull(crate(points))!
}

const crate = (points: ArrayLike<number>) => {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i++) {
    low[i % 3] = Math.min(low[i % 3], points[i] - 0.01)
    high[i % 3] = Math.max(high[i % 3], points[i] + 0.01)
  }
  const corners = new Float32Array(24)
  for (let i = 0; i < 8; i++) for (let axis = 0; axis < 3; axis++) corners[i * 3 + axis] = i & (1 << axis) ? high[axis] : low[axis]
  return corners
}

export const isSlender = ({ shape, half, radius = 0.5 }: ShapeSpec) => {
  if (shape === 'cylinder' || shape === 'ball') return radius < 0.3
  if (shape !== 'box' || !half) return false
  return Math.max(Math.min(half[0], half[1]), Math.min(Math.max(half[0], half[1]), half[2])) < 0.22
}

export const sizeOf = (parts: DynamicPart[], measure: (part: DynamicPart) => number[] = spanOf) => {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const part of parts) {
    const size = measure(part)
    for (let axis = 0; axis < 3; axis++) {
      const at = part.at?.[axis] ?? 0
      low[axis] = Math.min(low[axis], at - size[axis])
      high[axis] = Math.max(high[axis], at + size[axis])
    }
  }
  const [x, height, z] = high.map((value, axis) => value - low[axis])
  return { height, width: Math.min(x, z), foot: low[1] }
}

export const boundsOf = (spec: ShapeSpec): [x: number, y: number, z: number, reach: number] => {
  const { shape, half, radius = 0.5, height = 1, points } = spec
  if (shape === 'box' && half) return [0, 0, 0, Math.hypot(half[0], half[1], half[2])]
  if (shape === 'ball') return [0, 0, 0, radius]
  if (shape === 'cylinder' || !points) return [0, 0, 0, Math.hypot(radius, height / 2)]
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i++) {
    low[i % 3] = Math.min(low[i % 3], points[i])
    high[i % 3] = Math.max(high[i % 3], points[i])
  }
  const at = low.map((value, axis) => (value + high[axis]) / 2)
  return [at[0], at[1], at[2], Math.hypot(high[0] - at[0], high[1] - at[1], high[2] - at[2])]
}

export const extentOf = (spec: ShapeSpec): [number, number, number] => {
  const { shape, half, radius = 0.5, height = 1, points } = spec
  if (shape === 'box' && half) return [half[0], half[1], half[2]]
  if (shape === 'ball') return [radius * 0.8, radius * 0.8, radius * 0.8]
  if (shape === 'cylinder') return [radius * 0.85, height / 2, radius * 0.85]
  const extent: [number, number, number] = [0.05, 0.05, 0.05]
  for (let i = 0; points && i < points.length; i++) extent[i % 3] = Math.max(extent[i % 3], Math.abs(points[i]))
  return extent
}

export const spanOf = (part: ShapeSpec & { yaw?: number; quat?: ArrayLike<number> }): [number, number, number] => {
  const [a, b, c] = extentOf(part)
  if (!part.quat && !part.yaw) return [a, b, c]
  const { x, y, z, w } = rotationOf(part, quat())
  const mix = (i: number, j: number, k: number) => Math.abs(i) * a + Math.abs(j) * b + Math.abs(k) * c
  return [
    mix(1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)),
    mix(2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)),
    mix(2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y))
  ]
}
