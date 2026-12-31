import { wrapAngle } from './math.ts'

export const MYSTIC = { west: 134, east: 372, north: -216, south: 208 } as const
export const MARGIN = 25

const WEST = MYSTIC.west - MARGIN
const EAST = MYSTIC.east + MARGIN
const NORTH = MYSTIC.north - MARGIN
const SOUTH = MYSTIC.south + MARGIN
const CORNERS = 4
const WIDE = 6
const KEEN = 26
const ASIDE = 1.5
const NEAR = 40
const LIMIT = 9
const BRAKE = 30
const PUSH = 4
const SEAM = 0.01

type Point = number[] | Float32Array

export const closed = (x: number, z: number, room = 0) => x > WEST - room && x < EAST + room && z > NORTH - room && z < SOUTH + room

export function crosses(ax: number, az: number, bx: number, bz: number, room = 0) {
  let from = 0
  let to = 1
  for (let k = 0; k < 2; k++) {
    const a = k ? az : ax
    const d = (k ? bz : bx) - a
    const low = (k ? NORTH : WEST) - room + SEAM
    const high = (k ? SOUTH : EAST) + room - SEAM
    if (Math.abs(d) < 1e-9) {
      if (a <= low || a >= high) return false
      continue
    }
    const one = (low - a) / d
    const two = (high - a) / d
    from = Math.max(from, Math.min(one, two))
    to = Math.min(to, Math.max(one, two))
    if (from >= to) return false
  }
  return true
}

export const nears = (x: number, z: number, vx: number, vz: number, seconds: number, room = 0) => closed(x, z, room) || crosses(x, z, x + vx * seconds, z + vz * seconds, room)

const wall = { x: 0, z: 0, deep: 0 }

export function nearest(x: number, z: number, room = 0) {
  const west = x - WEST + room
  const east = EAST + room - x
  const north = z - NORTH + room
  const south = SOUTH + room - z
  const deep = Math.min(west, east, north, south)
  wall.deep = deep
  wall.x = deep === west ? -1 : deep === east ? 1 : 0
  wall.z = wall.x ? 0 : deep === north ? -1 : 1
  return wall
}

export function outside(spot: Point, room = 0) {
  if (!closed(spot[0], spot[2], room)) return
  const { x, z, deep } = nearest(spot[0], spot[2], room)
  spot[0] += x * deep
  spot[2] += z * deep
}

const cornerX = (i: number, wide: number) => (i === 0 || i === 3 ? WEST - wide : EAST + wide)
const cornerZ = (i: number, wide: number) => (i < 2 ? NORTH - wide : SOUTH + wide)

export function around(x: number, z: number, yaw: number, goal: Point, room = 0) {
  outside(goal, room)
  if (closed(x, z, room)) {
    const { x: nx, z: nz, deep } = nearest(x, z, room)
    x += nx * deep
    z += nz * deep
  }
  const gx = goal[0]
  const gz = goal[2]
  if (!crosses(x, z, gx, gz, room)) return
  const wide = room + WIDE
  let least = Infinity
  for (let i = 0; i < CORNERS; i++) {
    const cx = cornerX(i, wide)
    const cz = cornerZ(i, wide)
    const long = Math.hypot(cx - x, cz - z)
    if (long < WIDE || crosses(x, z, cx, cz, room)) continue
    let rest = crosses(cx, cz, gx, gz, room) ? Infinity : Math.hypot(gx - cx, gz - cz)
    for (let turn = 1; turn < CORNERS; turn += 2) {
      const nx = cornerX((i + turn) % CORNERS, wide)
      const nz = cornerZ((i + turn) % CORNERS, wide)
      if (!crosses(nx, nz, gx, gz, room)) rest = Math.min(rest, Math.hypot(nx - cx, nz - cz) + Math.hypot(gx - nx, gz - nz))
    }
    const cost = long + rest + KEEN * Math.abs(wrapAngle(Math.atan2(x - cx, z - cz) - yaw))
    if (cost >= least) continue
    least = cost
    goal[0] = cx
    goal[2] = cz
  }
}

export function veer(x: number, z: number, yaw: number, want: number, radius: number) {
  const { x: nx, z: nz, deep } = nearest(x, z)
  if (deep < -2 * radius) return want
  const swing = wrapAngle(want - yaw)
  const inward = wrapAngle(Math.atan2(nx, nz) - yaw)
  const side = Math.sign(swing)
  if (side !== Math.sign(inward) || Math.abs(inward) > Math.abs(swing) || radius * (1 + Math.sin(Math.min(Math.abs(inward), Math.PI / 2))) < -deep) return want
  return wrapAngle(yaw - side * ASIDE)
}

export function fence(spot: Point, velocity: Point, dt: number) {
  const { x, z, deep } = nearest(spot[0], spot[2])
  if (deep < -NEAR) return
  const left = LIMIT - deep
  const into = -(velocity[0] * x + velocity[2] * z)
  const most = left > 0 ? Math.sqrt(2 * BRAKE * left) : PUSH * left
  if (into <= most) return
  const back = into - most
  velocity[0] += x * back
  velocity[2] += z * back
  spot[0] += x * back * dt
  spot[2] += z * back * dt
}
