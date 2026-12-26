import { GRAVITY } from '../../physics/car.ts'
import { PACE } from '../../physics/pace.ts'
import type { Physics } from '../../physics/world.ts'
import { HOOK, type Drop, type Flight } from './flight.ts'
import type { Point } from './route.ts'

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
const RAY = { x: 0, y: 0, z: 0 }
const FROM = { x: 0, y: 0, z: 0 }

export const fling = (physics: Physics, ground: { height(x: number, z: number): number }, flight: Flight, { x, y, z }: Point, out: Drop) => {
  if (flight.ends !== 'sea' || flight.time < HOOK + SOON || flight.left < LATE) return false
  const { spec, ux, uz } = flight.route
  const far = FAR + Math.max(0, y) * DRAG
  const aimX = spec.dock[0] - ux * far
  const aimZ = spec.dock[1] - uz * far
  const level = physics.water.still(aimX, aimZ)
  const over = y - level
  if (!(level > -1e6) || over < LOW || over > TALL) return false
  const time = (TOSS + Math.sqrt(TOSS * TOSS + 2 * PULL * over)) / PULL
  const vx = (aimX - x) / time
  const vz = (aimZ - z) / time
  if (Math.hypot(vx, vz) > FAST) return false
  for (let k = 0; k < 9; k++) {
    const reach = k ? ROOM : 0
    const a = (k * Math.PI) / 4
    if (level - ground.height(aimX + Math.cos(a) * reach, aimZ + Math.sin(a) * reach) < DEEP) return false
  }
  FROM.x = x
  FROM.y = y
  FROM.z = z
  for (let i = 1; i <= STEPS; i++) {
    const t = (time * i) / STEPS
    const toX = x + vx * t
    const toY = y + TOSS * t - (PULL * t * t) / 2
    const toZ = z + vz * t
    if (toY - Math.max(ground.height(toX, toZ), ground.height(toX + ux * SPAN, toZ + uz * SPAN)) < SPAN && i < STEPS) return false
    RAY.x = toX - FROM.x
    RAY.y = toY - FROM.y
    RAY.z = toZ - FROM.z
    const long = Math.hypot(RAY.x, RAY.y, RAY.z) || 1
    RAY.x /= long
    RAY.y /= long
    RAY.z /= long
    if (physics.raycast(FROM, RAY, long, 'solid') !== null) return false
    FROM.x = toX
    FROM.y = toY
    FROM.z = toZ
  }
  out.x = vx
  out.y = TOSS
  out.z = vz
  return true
}
