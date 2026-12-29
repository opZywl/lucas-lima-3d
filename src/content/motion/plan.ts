import type { BiomeData, MoverData, Vec3 } from '../../biomes/data'
import { clamp, mashText, num } from '../random.ts'
import { Track, type Point } from './track.ts'
import { Bobber, Drifter, Runner, Spinner, Still, Swinger, Turner, seedOf, type Axis, type Home, type Unit } from './units.ts'

export interface Size {
  low: { x: number; y: number; z: number }
  high: { x: number; y: number; z: number }
  radius: number
  rim?: number
}

export interface Planned {
  unit: Unit
  protos: string[]
  mover: MoverData | null
  group: string
  tint: number
}

const CELL = 72
const LONG = 48
const axisOf = (value: unknown, fallback: Axis): Axis => (value === 'x' || value === 'y' || value === 'z' ? value : fallback)
const isPoint = (value: unknown): value is Point => Array.isArray(value) && value.length > 2
const cellOf = (x: number, z: number) => `${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`

function areaOf({ low, high }: Track) {
  const x = (low[0] + high[0]) / 2
  const z = (low[2] + high[2]) / 2
  return Math.hypot(high[0] - low[0], high[2] - low[2]) / 2 < LONG ? cellOf(x, z) : `far${Math.round(x / 200)}_${Math.round(z / 200)}`
}

const homeOf = (at: Vec3 | number[], yaw: number, scale: number, seed: number): Home => ({ x: num(at[0], 0), y: num(at[1], 0), z: num(at[2], 0), yaw, scale, seed })

function rideOf(mover: MoverData, size: Size, track: Track, scale: number) {
  const long = Math.max(0.2, (size.high.z - size.low.z) * scale)
  const follow = mover.follow === 'water' || mover.follow === 'ground' ? mover.follow : null
  return {
    track,
    speed: num(mover.speed, 2),
    offset: 0,
    half: Math.min(long * 0.34, track.length * 0.2),
    wide: Math.max(0.2, (size.high.x - size.low.x) * scale * 0.36),
    tilt: num(mover.tilt, follow ? 0.06 : 0.04),
    follow: follow as 'water' | 'ground' | null,
    bounce: mover.bounce === true,
    fade: Math.min(8, track.length * 0.12) + long * 0.5,
    loop: track.length,
    rim: follow === 'water' ? (size.rim ?? 0) * scale : 0
  }
}

function convoy(mover: MoverData, sizes: Map<string, Size>, scale: number, seed: number): Planned[] {
  const points = Array.isArray(mover.points) ? mover.points.filter(isPoint) : []
  if (points.length < 2) return []
  const track = new Track(points, typeof mover.closed === 'boolean' ? mover.closed : undefined)
  const { protos } = mover
  const lengths = protos.map((proto) => {
    const size = sizes.get(proto)!
    return (size.high.z - size.low.z) * scale
  })
  const gap = num(mover.gap, 0)
  const step = (i: number) => (gap > 0 ? gap : (lengths[i] + (lengths[i + 1] ?? lengths[i])) / 2 + 0.25)
  let trail = 0
  const places = protos.map((_, i) => {
    const here = trail
    trail += step(i)
    return here
  })
  const consist = places[places.length - 1]
  const lone = protos.length === 1
  const wanted = Math.round(num(mover.count, lone && gap > 0 && track.closed ? track.length / gap : 1))
  const count = clamp(wanted, 1, 400)
  const spaced = lone && gap > 0 && mover.count !== undefined ? gap : track.length / count
  const start = num(mover.phase, seed) * track.length
  const planned: Planned[] = []
  const group = areaOf(track) + (Array.isArray(mover.texts) && mover.texts.length ? `@${mover.name}` : '')
  for (let copy = 0; copy < count; copy++) {
    protos.forEach((proto, i) => {
      const own = (seed * 7.77 + copy * 0.618 + i * 0.217) % 1
      const ride = rideOf(mover, sizes.get(proto)!, track, scale)
      ride.loop = track.length + consist + ride.half * 2 + 0.5
      ride.offset = start - copy * spaced - places[i]
      planned.push({ unit: new Runner(homeOf(points[0] as number[], 0, scale, own), ride), protos: [proto], mover, group, tint: 1 })
    })
  }
  return planned
}

function unitOf(mover: MoverData, home: Home, size: Size): Unit {
  const long = (size.high.z - size.low.z) * 0.36
  const wide = (size.high.x - size.low.x) * 0.36
  switch (mover.kind) {
    case 'swing':
      return new Swinger(home, axisOf(mover.axis, 'x'), clamp(Math.abs(num(mover.angle, 0.12)), 0.002, 1.2), num(mover.period, clamp(2 * Math.sqrt(Math.max(0.05, -size.low.y * home.scale)), 0.7, 5)))
    case 'spin': {
      const axis = axisOf(mover.axis, 'y')
      const speed = num(mover.speed, 0.6)
      return new Spinner(home, axis, speed, axis !== 'y' && Math.abs(speed) < 4 && mover.steady !== true, Array.isArray(mover.waits) ? (mover.waits as number[]) : null)
    }
    case 'bob':
      return new Bobber(home, num(mover.lift, 0.06), num(mover.roll, 0.05), num(mover.period, 3), long, wide, size.rim ?? 0)
    case 'drift':
      return new Drifter(home, num(mover.radius, 6), num(mover.height, 2), num(mover.speed, 0.6), mover.face === true)
    case 'turn':
      return new Turner(home, axisOf(mover.axis, 'z'), Math.max(0.05, num(mover.seconds, 60)), mover.clock === true)
    default:
      return new Still(home)
  }
}

export const wets = (mover: MoverData) => mover.kind === 'bob' || mover.follow === 'water'

export function* planning(data: Pick<BiomeData, 'movers' | 'instances'>, sizes: Map<string, Size>): Generator<Planned[]> {
  const placed = new Set<string>()
  const claimed = new Set<string>()
  const moving = new Set<string>()
  for (const [order, source] of data.movers.entries()) {
    const protos = (Array.isArray(source.protos) ? source.protos : []).filter((name) => sizes.has(name))
    for (const name of protos) moving.add(name)
    if (!protos.length) continue
    const mover: MoverData = { ...source, protos }
    const seed = mashText(`${mover.name}|${order}`)
    const scale = num(mover.scale, 1) || 1
    const special = Array.isArray(mover.texts) && mover.texts.length ? `@${mover.name}` : ''
    if (mover.kind === 'path') {
      yield convoy(mover, sizes, scale, seed)
      continue
    }
    const at = mover.at as number[] | undefined
    if (isPoint(at)) {
      const home = homeOf(at as number[], num(mover.yaw, 0), scale, num(mover.phase, seed) % 1)
      const roomy = protos.map((name) => sizes.get(name)!)
      const size: Size = {
        low: { x: Math.min(...roomy.map((s) => s.low.x)), y: Math.min(...roomy.map((s) => s.low.y)), z: Math.min(...roomy.map((s) => s.low.z)) },
        high: { x: Math.max(...roomy.map((s) => s.high.x)), y: Math.max(...roomy.map((s) => s.high.y)), z: Math.max(...roomy.map((s) => s.high.z)) },
        radius: Math.max(...roomy.map((s) => s.radius)),
        rim: roomy[0].rim
      }
      yield [{ unit: unitOf(mover, home, size), protos, mover, group: cellOf(home.x, home.z) + special, tint: 1 }]
      continue
    }
    for (const proto of new Set(protos)) {
      if (claimed.has(proto)) continue
      claimed.add(proto)
      yield (data.instances[proto] ?? []).map(([x, y, z, yaw, size, tint], i) => {
        const home = homeOf([x, y, z], yaw, size * scale, seedOf(x, z, i))
        placed.add(proto)
        return { unit: unitOf(mover, home, sizes.get(proto)!), protos: [proto], mover, group: cellOf(x, z) + special, tint }
      })
    }
  }
  for (const proto of moving) {
    if (placed.has(proto)) continue
    yield (data.instances[proto] ?? []).map(([x, y, z, yaw, size, tint]) => ({ unit: new Still(homeOf([x, y, z], yaw, size, 0)), protos: [proto], mover: null, group: cellOf(x, z), tint }))
  }
}

export const plan = (...asked: Parameters<typeof planning>): Planned[] => [...planning(...asked)].flat()
