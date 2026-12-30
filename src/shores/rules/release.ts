import { GRAVITY } from '../../physics/car.ts'
import { PACE } from '../../physics/pace.ts'
import type { Physics } from '../../physics/world.ts'
import { HOOK, type Drop, type Flight } from './flight.ts'
import type { Point, Way } from './route.ts'

const PULL = GRAVITY * PACE * PACE
const FAR = 15
const LOW = 5
const TALL = 90
const DRAG = 0.05
const FAST = 32
const TOSS = 3
const DEEP = 2.4
const ROOM = 5
const SPAN = 3
const STEPS = 7
const SOON = 0.35
const LATE = 0.55
const TURNS = [0, 0.4, -0.4, 0.8, -0.8]
const SLIDE = 13
const WIDE = 1.5
const CREST = 0.6
const RAY = { x: 0, y: 0, z: 0 }
const FROM = { x: 0, y: 0, z: 0 }

type Land = { height(x: number, z: number): number }

const blocked = (physics: Physics, x: number, y: number, z: number, toX: number, toY: number, toZ: number) => {
  RAY.x = toX - x
  RAY.y = toY - y
  RAY.z = toZ - z
  const long = Math.hypot(RAY.x, RAY.y, RAY.z) || 1
  RAY.x /= long
  RAY.y /= long
  RAY.z /= long
  FROM.x = x
  FROM.y = y
  FROM.z = z
  return physics.raycast(FROM, RAY, long, 'solid') !== null
}

const toss = (physics: Physics, ground: Land, { spec, ux, uz }: Way, { x, y, z }: Point, turn: number, out: Drop) => {
  const far = FAR + Math.max(0, y) * DRAG
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const aimX = spec.dock[0] - (ux * c - uz * s) * far
  const aimZ = spec.dock[1] - (ux * s + uz * c) * far
  const level = physics.water.still(aimX, aimZ)
  const over = y - level
  if (!(level > -1e6) || over < LOW || over > TALL) return false
  const time = (TOSS + Math.sqrt(TOSS * TOSS + 2 * PULL * over)) / PULL
  const vx = (aimX - x) / time
  const vz = (aimZ - z) / time
  const speed = Math.hypot(vx, vz)
  if (speed > FAST) return false
  for (let k = 0; k < 9; k++) {
    const reach = k ? ROOM : 0
    const a = (k * Math.PI) / 4
    if (level - ground.height(aimX + Math.cos(a) * reach, aimZ + Math.sin(a) * reach) < DEEP) return false
  }
  const goX = vx / (speed || 1)
  const goZ = vz / (speed || 1)
  let atX = x
  let atY = y
  let atZ = z
  for (let i = 1; i <= STEPS; i++) {
    const t = (time * i) / STEPS
    const toX = x + vx * t
    const toY = y + TOSS * t - (PULL * t * t) / 2
    const toZ = z + vz * t
    if (toY - Math.max(ground.height(toX, toZ), ground.height(toX + goX * SPAN, toZ + goZ * SPAN)) < SPAN && i < STEPS) return false
    if (blocked(physics, atX, atY, atZ, toX, toY, toZ)) return false
    atX = toX
    atY = toY
    atZ = toZ
  }
  for (let side = -1; side <= 1; side++) {
    const nearX = aimX - goZ * WIDE * side
    const nearZ = aimZ + goX * WIDE * side
    if (blocked(physics, nearX, level + CREST, nearZ, nearX + goX * SLIDE, level + CREST, nearZ + goZ * SLIDE)) return false
  }
  out.x = vx
  out.y = TOSS
  out.z = vz
  return true
}

export const fling = (physics: Physics, ground: Land, flight: Flight, from: Point, out: Drop) => {
  if (flight.ends !== 'sea' || flight.route.spec.land !== undefined || flight.time < HOOK + SOON || flight.left < LATE) return false
  for (const turn of TURNS) if (toss(physics, ground, flight.route, from, turn, out)) return true
  return false
}
