import type { BiomeData, BodyData, PointData } from '../../biomes/data.ts'
import type { BiomeId } from '../../types.ts'
import { dice } from '../mind/dice.ts'
import type { Solids } from '../mind/solids.ts'
import { Finder, pave } from '../mind/trail.ts'
import type { Flat, PeoplePlan, Point, PoseId, SpotPlan } from '../types.ts'
import { surround } from './around.ts'
import { welcome } from './arrival.ts'
import { seats } from './chairs.ts'
import { barred } from './ban.ts'
import { brink } from './brink.ts'
import { attract } from './draws.ts'
import { fill } from './fill.ts'
import { ahead, Scout } from './scout.ts'
import { Stage, type Cast } from './stage.ts'

export interface Wishes {
  chairs?: boolean
  bombs?: readonly Flat[]
}

type Rest = () => Promise<void> | null

const PLACES: Partial<Record<string, BiomeId>> = { lucas: 'lucas', natal: 'natal', praia: 'praia', serra: 'serra', mistico: 'mistico', vesper: 'mistico', arcano: 'mistico' }
const ROOMS: Record<string, number> = { spark: 1.5, panel: 1.5, goal: 2.4, ball: 1.6, parking: 2.6, pins: 5, flag: 0.5, ring: 3 }
const ZONES = new Set(['spin', 'bounce', 'fountain'])
const LANE = 3.2
const RUN = 46
const AFLOAT = new Set<PoseId>(['swim', 'skate', 'fish'])
const SEATED = new Set<PoseId>(['sit', 'roast', 'guitar', 'nap'])
const HUB = new Set<string>(['lucas'])
const BODY = 0.05
const COUNTER = 2
const TOWER = 1.7
const WIDE = 1
const NARROW = 0.45
const GATES = 112
const BATCH = 16

const reach = ({ parts }: BodyData) => Math.max(...parts.map(({ at = [0, 0, 0], half, radius = 0 }) => Math.hypot(at[0], at[2]) + (half ? Math.min(half[0], half[2]) : radius)))

const keep = async (scout: Scout, { id, center, points, movers, loose = [], bodies = {}, walks, spots }: BiomeData, rest: Rest) => {
  for (const [i, point] of points.entries()) {
    if (i % 16 === 0) await rest()
    const [x, , z] = point.at
    if (ROOMS[point.name]) scout.hold(x, z, ROOMS[point.name])
    else if (ZONES.has(point.name) && Number(point.radius ?? 0) > 1) scout.hold(x, z, Number(point.radius) + 0.2)
    else if (point.name === 'key') keys(scout, point)
    else if (point.name === 'ramp') for (let far = -14; far <= 14; far += 4) scout.hold(...ahead(x, z, point.yaw, far), 3)
    else if (point.name === 'spawn') {
      for (let far = -12; far <= RUN; far += 3) scout.hold(...ahead(x, z, point.yaw, far), LANE)
      if (HUB.has(id)) for (let far = -GATES; far <= GATES; far += 3) for (const turn of [0, Math.PI / 2]) scout.hold(...ahead(center[0], center[2], point.yaw + turn, far), LANE)
    }
  }
  await rest()
  for (const { at, solid } of movers) {
    if (!Array.isArray(at) || !Array.isArray(solid)) continue
    const wide = Math.max(...solid.map(({ at: p = [0, 0, 0], half = [0, 0, 0], radius = 0 }) => Math.hypot(...(p as Point)) + Math.max(radius, Math.hypot(half[0], half[2]))))
    scout.hold(at[0], at[2], wide)
  }
  for (const { proto, at, scale } of loose) if (bodies[proto]) scout.hold(at[0], at[2], reach(bodies[proto]) * scale)
  for (const { at } of spots) scout.hold(at[0], at[2], 0.6)
  for (const { path, loop } of walks) {
    await rest()
    for (let i = loop ? 0 : 1; i < path.length; i++) {
      const [ax, az] = path[(i || path.length) - 1]
      const [bx, bz] = path[i]
      const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.6))
      for (let k = 0; k < count; k++) scout.hold(ax + ((bx - ax) * k) / count, az + ((bz - az) * k) / count, 0.8)
    }
  }
}

const keys = (scout: Scout, { at, yaw, half }: PointData) => {
  const long = Array.isArray(half) ? Number(half[1]) : 1
  for (const far of [-0.75, 0, 0.75]) scout.hold(...ahead(at[0], at[2], yaw, long * far), Math.max(0.9, long * 0.3))
}

const level = ({ solids }: Scout, spot: SpotPlan): SpotPlan | null => {
  const [x, y, z] = spot.at
  if (AFLOAT.has(spot.pose) || spot.ride) return { ...spot }
  const land = solids.ground.height(x, z)
  const seated = SEATED.has(spot.pose)
  const px = seated ? x - Math.sin(spot.yaw) * 0.6 : x
  const pz = seated ? z - Math.cos(spot.yaw) * 0.6 : z
  const floor = solids.floor(px, pz, Math.max(y, land) + 0.3)
  const off = floor - y
  if (Math.abs(off) < 0.05 || (seated && Math.abs(off) > 0.7 && land < y + 0.7)) return { ...spot }
  if (land > y + 1.2 && Math.hypot(solids.ground.height(x + 0.5, z) - land, solids.ground.height(x, z + 0.5) - land) > 0.3) return null
  const seat = spot.seat === undefined || spot.seat > 1.3 ? spot.seat : Math.min(0.72, Math.max(0.2, spot.seat - off))
  return { ...spot, at: [x, floor, z], seat }
}

const release = (scout: Scout, spot: SpotPlan): SpotPlan | null => {
  const { solids } = scout
  const [x, y, z] = spot.at
  if (AFLOAT.has(spot.pose) || spot.ride) return spot
  if (SEATED.has(spot.pose) || !solids.hit(x, y, z, BODY)) return spot
  for (let far = 0.15; far < 0.8; far += 0.15) {
    for (let k = 0; k < 12; k++) {
      const [px, pz] = ahead(x, z, spot.yaw + (k * Math.PI) / 6, far)
      const floor = solids.floor(px, pz, y + 0.3)
      if (Math.abs(floor - y) < 0.2 && solids.roomy(px, floor, pz, 0.34)) return { ...spot, at: [px, floor, pz] }
    }
  }
  let deep = 0
  while (deep < 6 && solids.inside(...raised(ahead(x, z, spot.yaw, deep), y + 1))) deep += 0.2
  if (deep <= COUNTER) return { ...spot, stay: true }
  const out = scout.search(x, z, 0.5, 6)
  return out && { ...spot, at: [out[0], scout.floor(...out), out[1]] }
}

const lofty = (solids: Solids, { at: [x, y, z], ride }: SpotPlan) => !ride && y - solids.ground.height(x, z) > TOWER && solids.wet(x, z) < 0

const raised = ([x, z]: Flat, y: number): Point => [x, y, z]

export const furnish = async (plan: PeoplePlan, packs: readonly BiomeData[], solids: Solids, { chairs = false, bombs = [] }: Wishes = {}, rest: Rest = () => null): Promise<PeoplePlan> => {
  const scout = new Scout(solids)
  const finder = new Finder(solids)
  const cast: Cast = { spots: [], walks: plan.walks.filter(({ path }) => !path.some(([x, z]) => barred(x, z))), games: [...(plan.games ?? [])] }
  for (const [i, spot] of plan.spots.entries()) {
    if (i % BATCH === 0) await rest()
    if (barred(spot.at[0], spot.at[2])) continue
    const flat = level(scout, spot)
    const free = flat && release(scout, flat)
    if (free) cast.spots.push(free)
  }
  for (const [x, z] of bombs) scout.hold(x, z, 3)
  for (const pack of packs) {
    await keep(scout, pack, rest)
    await rest()
  }
  for (const [i, pack] of packs.entries()) {
    const biome = PLACES[pack.id]
    if (!biome) continue
    const stage = new Stage(scout, cast, biome, dice(i * 53 + 29))
    if (pack.id === 'natal') brink(stage)
    const spawn = pack.points.find(({ name }) => name === 'spawn')
    stage.pull = 0.72
    if (spawn) welcome(stage, spawn.at, spawn.yaw)
    await rest()
    stage.pull = 0.85
    await attract(stage, pack, rest)
    await rest()
    stage.pull = 0.95
    if (chairs) seats(stage, pack)
    await rest()
    stage.pull = 1
    await surround(stage, pack, rest)
    stage.pull = 1.08
    await fill(stage, pack, rest)
    await rest()
  }
  for (const [i, spot] of cast.spots.entries()) if (lofty(solids, spot)) cast.spots[i] = { ...spot, stay: true }
  return {
    ...plan,
    ...cast,
    floor: (x, z) => scout.floor(x, z),
    open: (x, z, room) => solids.roomy(x, solids.ground.height(x, z), z, room),
    pave: async (path, loop, high) => (await pave(path, loop, high, solids, finder, WIDE, rest)) ?? pave(path, loop, high, solids, finder, NARROW, rest),
    rise: (x, z, y) => solids.floor(x, z, Number.isNaN(y) ? solids.ground.height(x, z) + 0.3 : y)
  }
}
