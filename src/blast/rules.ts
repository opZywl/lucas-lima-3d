export const KINDS = ['bomb', 'keg', 'crate', 'bauble', 'snowman', 'melon'] as const
export type Kind = (typeof KINDS)[number]

export interface Girth {
  radius: number
  rest: number
}

export const GIRTH: Record<Kind, Girth> = {
  bomb: { radius: 0.62, rest: 0.62 },
  keg: { radius: 0.58, rest: 0.66 },
  crate: { radius: 0.6, rest: 0.585 },
  bauble: { radius: 0.6, rest: 0.6 },
  snowman: { radius: 0.62, rest: 0.86 },
  melon: { radius: 0.63, rest: 0.57 }
}

export interface Seat {
  kind: Kind
  x: number
  y: number
  z: number
  yaw: number
}

export interface Lane {
  width: number
  points: number[][]
}

export interface Block {
  x: number
  z: number
  low: number
  high: number
  yaw: number
  halfX: number
  halfZ: number
  round: boolean
}

export interface Facts {
  height(x: number, z: number): number
  wet(x: number, z: number): boolean
  lanes: Lane[]
  blocks: Block[]
  spawns: number[][]
  people: number[][]
  trunks: number[][]
}

export const SPAWN_CLEAR = 12
export const LANE_BITE = 0.5
export const WALL_CLEAR = 0.3
export const PEOPLE_CLEAR = 4
export const STEEP = 0.42

const segmentGap = (x: number, z: number, a: number[], b: number[]) => {
  const ex = b[0] - a[0]
  const ez = b[b.length - 1] - a[a.length - 1]
  const px = x - a[0]
  const pz = z - a[a.length - 1]
  const t = Math.min(1, Math.max(0, (px * ex + pz * ez) / (ex * ex + ez * ez || 1)))
  return Math.hypot(px - ex * t, pz - ez * t)
}

export const pathGap = (x: number, z: number, points: number[][]) => {
  let best = Infinity
  if (points.length === 1) return Math.hypot(x - points[0][0], z - points[0][points[0].length - 1])
  for (let i = 1; i < points.length; i++) best = Math.min(best, segmentGap(x, z, points[i - 1], points[i]))
  return best
}

export const laneGap = (x: number, z: number, lanes: Lane[]) => {
  let best = Infinity
  for (const { width, points } of lanes) best = Math.min(best, pathGap(x, z, points) - width / 2)
  return best
}

export const blockGap = (x: number, z: number, block: Block) => {
  const dx = x - block.x
  const dz = z - block.z
  if (block.round) return Math.hypot(dx, dz) - block.halfX
  const c = Math.cos(block.yaw)
  const s = Math.sin(block.yaw)
  const ax = Math.abs(dx * c - dz * s) - block.halfX
  const az = Math.abs(dx * s + dz * c) - block.halfZ
  return ax > 0 || az > 0 ? Math.hypot(Math.max(ax, 0), Math.max(az, 0)) : Math.max(ax, az)
}

export const slopeAt = (x: number, z: number, height: Facts['height'], reach = 0.8) => Math.hypot(height(x + reach, z) - height(x - reach, z), height(x, z + reach) - height(x, z - reach)) / (2 * reach)

export const problemsOf = (seat: Seat, facts: Facts): string[] => {
  const { x, y, z, kind } = seat
  const { radius, rest } = GIRTH[kind]
  const found: string[] = []
  if (facts.spawns.some((at) => Math.hypot(x - at[0], z - at[1]) < SPAWN_CLEAR)) found.push('spawn')
  if (laneGap(x, z, facts.lanes) < -LANE_BITE) found.push('road')
  if (facts.wet(x, z)) found.push('water')
  if (slopeAt(x, z, facts.height) > STEEP) found.push('steep')
  const foot = y - rest
  if (facts.blocks.some((block) => block.high > foot + 0.05 && block.low < y + rest + 0.4 && blockGap(x, z, block) < radius + WALL_CLEAR)) found.push('wall')
  if (facts.people.some((at) => Math.hypot(x - at[0], z - at[1]) < PEOPLE_CLEAR)) found.push('people')
  if (facts.trunks.some((at) => Math.hypot(x - at[0], z - at[1]) < radius + at[2])) found.push('tree')
  return found
}
