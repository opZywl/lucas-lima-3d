import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Vector3 } from 'three'
import { Events } from '../src/core/events.ts'
import { Vehicle } from '../src/physics/vehicle.ts'
import { decodeHeights } from '../src/terrain/heights.ts'
import { riverLevel } from '../src/water/flow.ts'
import { flooded } from '../src/water/meres.ts'
import { bodiesOf, type SolidPack } from '../src/physics/solids.ts'
import { Physics, type DynamicSpec, type StaticSpec } from '../src/physics/world.ts'
import type { Ground, Surface } from '../src/types.ts'
import type { BiomeData } from '../src/biomes/data.ts'
import { createCarState } from './fisica.rig.ts'

const root = new URL('../', import.meta.url)
const file = (path: string) => readFileSync(new URL(path, root))

export const REGIONS = JSON.parse(file('public/assets/biomes/index.json').toString()) as string[]

interface Layout {
  samples: number
  height: { min: number; max: number }
  lake: { x: number; z: number; rx: number; rz: number; level: number }
  meres: { name: string; level: number; shore: [number, number][] }[]
  river: [number, number, number, number][]
  roads: Record<string, { points: number[][]; width: number; surface: string }>
}

export const layout = JSON.parse(file('shared/layout.json').toString()) as Layout

const HALF = 512
const CELLS = 512
const DRY = -Infinity
const PAVING: Surface[] = ['asphalt', 'dirt', 'stone']

const decode = () => {
  let bytes: Uint8Array = file('public/assets/terrain/relief.bin')
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes)
  const { samples, height, lake } = layout
  const heights = decodeHeights(bytes, samples, height.min, height.max)
  for (let j = 0; j < samples; j++)
    for (let i = 0; i < samples; i++) if (Math.hypot((i - HALF - lake.x) / lake.rx, (j - HALF - lake.z) / lake.rz) < 1.02) heights[j * samples + i] = Math.max(heights[j * samples + i], lake.level)
  return heights
}

const heightOf = (heights: Float32Array) => {
  const n = layout.samples
  return (x: number, z: number) => {
    const px = x + HALF
    const pz = z + HALF
    if (!(px >= 0 && pz >= 0 && px < n - 1 && pz < n - 1)) return layout.height.min
    const ix = Math.floor(px)
    const iz = Math.floor(pz)
    const fx = px - ix
    const fz = pz - iz
    const at = iz * n + ix
    return (heights[at] * (1 - fx) + heights[at + 1] * fx) * (1 - fz) + (heights[at + n] * (1 - fx) + heights[at + n + 1] * fx) * fz
  }
}

export const readHeights = () => heightOf(decode())

const grown = (parts: any[], scale: number) =>
  parts.map((part) => ({
    ...part,
    at: part.at?.map((v: number) => v * scale),
    half: part.half?.map((v: number) => v * scale),
    radius: part.radius && part.radius * scale,
    height: part.height && part.height * scale,
    points: part.points?.map((v: number) => v * scale)
  }))

export interface IslandOptions {
  regions?: string[]
  loose?: boolean
  solids?: boolean
  surface?: (x: number, z: number) => Surface | null
}

export const createIsland = async ({ regions = REGIONS, loose = false, solids = true, surface }: IslandOptions = {}) => {
  const heights = decode()
  const n = layout.samples
  const water = new Float32Array(CELLS * CELLS).fill(DRY)
  const roads = new Uint8Array(CELLS * CELLS)
  const cellOf = (x: number, z: number) => {
    const i = Math.floor((x + HALF) / 2)
    const j = Math.floor((z + HALF) / 2)
    return i < 0 || j < 0 || i >= CELLS || j >= CELLS ? -1 : j * CELLS + i
  }
  const stamp = (x: number, z: number, radius: number, write: (at: number) => void) => {
    const low = (v: number) => Math.max(0, Math.floor((v - radius + HALF) / 2))
    const high = (v: number) => Math.min(CELLS - 1, Math.ceil((v + radius + HALF) / 2))
    for (let j = low(z); j <= high(z); j++) for (let i = low(x); i <= high(x); i++) if (((i + 0.5) * 2 - HALF - x) ** 2 + ((j + 0.5) * 2 - HALF - z) ** 2 <= radius * radius) write(j * CELLS + i)
  }
  for (const [x, y, z, width] of layout.river) if (y > 0.05) stamp(x, z, width + 1.6, (at) => (water[at] = Math.max(water[at], y)))
  flooded(layout.meres, 2, (x, z, level) => (water[cellOf(x, z)] = level))
  for (const road of Object.values(layout.roads)) for (const [x, , z] of road.points) stamp(x, z, road.width / 2 + 0.2, (at) => roads[at] !== 1 && (roads[at] = 1 + PAVING.indexOf(road.surface as Surface)))
  const height = heightOf(heights)
  const river = riverLevel(layout)
  const ground: Ground = {
    height,
    normal: (x, z, out = new Vector3() as never) => out.set(height(x - 0.6, z) - height(x + 0.6, z), 1.2, height(x, z - 0.6) - height(x, z + 0.6)).normalize(),
    water(x, z) {
      const at = cellOf(x, z)
      if (at < 0) return 0
      if (water[at] > DRY) {
        const flow = river(x, z)
        return flow > DRY ? flow : water[at]
      }
      return height(x, z) < 0.35 ? 0 : DRY
    },
    surface(x, z) {
      const { lake } = layout
      if (Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz) < 0.96) return 'ice'
      const at = cellOf(x, z)
      const lane = at < 0 ? 0 : roads[at]
      return surface?.(x, z) ?? (lane ? PAVING[lane - 1] : z < -180 ? 'snow' : height(x, z) < 6 ? 'sand' : 'grass')
    }
  }
  const events = new Events()
  const physics = await Physics.create({ ground, events })
  physics.setTerrain({ heights, columns: n, rows: n, sizeX: 1024, sizeZ: 1024 })
  physics.roads = Object.values(layout.roads).map(({ points }) => points)
  const statics: StaticSpec[] = []
  const owners: { region: string; index: number; spec: StaticSpec; handle: number }[] = []
  const made = JSON.parse(file('src/physics/solids.json').toString()) as Record<string, SolidPack>
  for (const id of regions) {
    const path = new URL(`public/assets/biomes/${id}.json`, root)
    if (!existsSync(path)) continue
    const data = JSON.parse(readFileSync(path).toString())
    const colliders = (data.colliders ?? []) as StaticSpec[]
    if (solids) statics.push(...bodiesOf(data, made))
    else {
      const handles = physics.addStatics(colliders)
      colliders.forEach((spec, index) => owners.push({ region: id, index, spec, handle: handles[index] }))
      statics.push(...colliders)
    }
    if (!loose) continue
    for (const [name, body] of Object.entries<any>(data.bodies ?? {})) {
      const parts = Array.isArray(body.parts) && body.parts.length ? body.parts : [body]
      const rows = (data.loose ?? []).filter((row: any) => row.proto === name)
      physics.addDynamics(
        rows.map((row: any, i: number): DynamicSpec => {
          const scale = row.scale || 1
          const { impact = 'wood', friction, restitution, sinkRatio } = body
          return { id: `${id}/${name}/${i}`, mass: Math.max(0.05, (body.mass || 1) * scale ** 3), impact, at: row.at, yaw: row.yaw, parts: grown(parts, scale), friction, restitution, sinkRatio, sleeping: true }
        })
      )
    }
  }
  if (solids) physics.addStatics(statics)
  const state = createCarState()
  const vehicle = new Vehicle(physics, state)
  return { physics, vehicle, state, events, ground, statics, owners }
}

export type Island = Awaited<ReturnType<typeof createIsland>>
