import './dragoes.hook.mjs'
import { existsSync, readFileSync } from 'node:fs'

globalThis.self ??= globalThis
const { regionOf, triangles, open, piecesOf } = await import('./fisica.glb.mjs')
const { createIsland, layout } = await import('./fisica.island.ts')
const { readTrees } = await import('./balao.ceiling.mjs')
const { LOOP } = await import('../src/ether/stag/plan.ts')

const root = new URL('../', import.meta.url)
export const PACKS = ['mistico', 'vesper', 'trilhos', 'arcano']
export const here = (name) => existsSync(new URL(`public/assets/biomes/${name}.json`, root))
export const packs = PACKS.filter(here)
export const BOX = { x: 100, z: -240, y: 0, wide: 300, long: 480, tall: 120 }
export const DOME = { x: 331, z: -82, radius: 25, high: 62 }
export const STAG = { radius: 13, high: 62 }
const { x: X, z: Z, wide: W, long: L, tall: T } = BOX
const GRAIN = 0.25

export const inside = (polygon, x, z) => {
  let hit = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[i]
    const [bx, bz] = polygon[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit
  }
  return hit
}
export const toEdge = (polygon, x, z) => {
  let best = Infinity
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[j]
    const [bx, bz] = polygon[i]
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t))
  }
  return best
}

export async function openAir({ soft = true, fine = [] } = {}) {
  const { ground } = await createIsland({ regions: [], solids: false })
  const cells = new Uint8Array(W * L * T)
  const grains = new Set()
  const grain = (x, y, z) => (Math.floor(y / GRAIN) * 4096 + Math.floor((z - Z) / GRAIN)) * 4096 + Math.floor((x - X) / GRAIN)
  const at = (x, y, z) => (Math.floor(y) * L + Math.floor(z - Z)) * W + Math.floor(x - X)
  const holds = (x, y, z) => x >= X && z >= Z && y >= 0 && x < X + W && z < Z + L && y < T
  const mark = (x, y, z, kind) => {
    if (holds(x, y, z)) cells[at(x, y, z)] |= kind
  }
  const column = (x, z, radius, low, high, kind) => {
    for (let dx = -radius; dx <= radius + 0.01; dx += 0.8) for (let dz = -radius; dz <= radius + 0.01; dz += 0.8) if (dx * dx + dz * dz <= (radius + 0.2) ** 2) for (let y = low; y < high + 0.8; y += 0.8) mark(x + dx, Math.min(y, high), z + dz, kind)
  }
  for (const region of ['caminhos', ...packs]) {
    const data = regionOf(region)
    triangles(region, data.instances ?? {}, (kind, name) => name, (c) => {
      const low = Math.min(c[0], c[3], c[6])
      const deep = Math.min(c[2], c[5], c[8])
      if (low > X + W || deep > Z + L || Math.max(c[0], c[3], c[6]) < X || Math.max(c[2], c[5], c[8]) < Z) return
      const long = Math.max(Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]), Math.hypot(c[6] - c[0], c[7] - c[1], c[8] - c[2]), Math.hypot(c[6] - c[3], c[7] - c[4], c[8] - c[5]))
      const n = Math.min(120, Math.max(1, Math.ceil(long / 0.7)))
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n
        const v = j / n
        const w = 1 - u - v
        mark(c[0] * w + c[3] * u + c[6] * v, c[1] * w + c[4] * u + c[7] * v, c[2] * w + c[5] * u + c[8] * v, 1)
      }
      const [west, east, north, south] = [Math.min(c[0], c[3], c[6]), Math.max(c[0], c[3], c[6]), Math.min(c[2], c[5], c[8]), Math.max(c[2], c[5], c[8])]
      if (!fine.some(([x, z, r]) => west < x + r && east > x - r && north < z + r && south > z - r)) return
      const m = Math.min(400, Math.max(1, Math.ceil(long / 0.22)))
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
        const u = i / m
        const v = j / m
        const w = 1 - u - v
        grains.add(grain(c[0] * w + c[3] * u + c[6] * v, c[1] * w + c[4] * u + c[7] * v, c[2] * w + c[5] * u + c[8] * v))
      }
    })
    const boxes = {}
    for (const { gltf } of piecesOf(region).map(open)) {
      for (const node of gltf.nodes) {
        const [kind, name] = node.name?.split('/') ?? []
        if (kind !== 'proto' || node.mesh === undefined) continue
        for (const { attributes } of gltf.meshes[node.mesh].primitives) {
          const { min, max, normalized } = gltf.accessors[attributes.POSITION]
          const box = (boxes[name] ??= [0, Infinity, -Infinity])
          const ends = [0, 1, 2].map((k) => [min[k], max[k]].map((v) => (v / (normalized ? 32767 : 1)) * (node.scale?.[k] ?? 1) + (node.translation?.[k] ?? 0)))
          box[0] = Math.max(box[0], ...ends[0].map(Math.abs), ...ends[2].map(Math.abs))
          box[1] = Math.min(box[1], ...ends[1])
          box[2] = Math.max(box[2], ...ends[1])
        }
      }
    }
    for (const { protos = [], at: spot, points, radius = 0, height = 0, scale = 1, lift = 0, follow } of data.movers ?? []) {
      if (follow === 'water') continue
      const spots = points?.length ? points.map((p) => (Array.isArray(p) ? p : p.at)) : spot && Math.hypot(...spot) > 0.5 ? [spot] : []
      for (const p of spots) {
        if (!Array.isArray(p) || p.length < 3) continue
        for (const name of protos) if (boxes[name]) column(p[0], p[2], Math.min(30, radius + boxes[name][0] * scale), p[1] + boxes[name][1] * scale - height - lift, p[1] + boxes[name][2] * scale + height + lift, 1)
      }
    }
  }
  if (soft) {
    for (const { x, z, tall, wide, trunk } of readTrees()) {
      if (x < X || z < Z || x > X + W || z > Z + L) continue
      const y = ground.height(x, z)
      column(x, z, trunk + 0.2, y, y + tall * 0.5, 2)
      column(x, z, Math.max(0.8, wide * 0.92), y + tall * 0.34, y + tall, 2)
    }
  }
  const rail = layout.rails[0].points
  for (let i = 0; i < rail.length; i++) {
    const [ax, ay, az] = rail[i]
    const [bx, by, bz] = rail[(i + 1) % rail.length]
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6)
    for (let k = 0; k < n; k++) column(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, 1.9, ay + ((by - ay) * k) / n, ay + ((by - ay) * k) / n + 5, 4)
  }
  for (let x = DOME.x - DOME.radius; x <= DOME.x + DOME.radius; x++) for (let z = DOME.z - DOME.radius; z <= DOME.z + DOME.radius; z++) if (Math.hypot(x - DOME.x, z - DOME.z) <= DOME.radius) for (let y = 20; y < DOME.high; y++) mark(x, y, z, 8)
  for (let i = 0; i < LOOP.length; i++) {
    const [ax, az] = LOOP[i]
    const [bx, bz] = LOOP[(i + 1) % LOOP.length]
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3)
    for (let k = 0; k < n; k++) column(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, STAG.radius, 14, STAG.high, 16)
  }
  const floor = (x, z) => {
    const water = ground.water(x, z)
    return Math.max(ground.height(x, z), Number.isFinite(water) ? water : -99)
  }
  const free = (x, y, z, radius, kinds = 31, down = 0) => {
    if (y - floor(x, z) < Math.max(radius * 0.8, down)) return false
    const r = radius + 0.5
    for (let j = Math.floor(y - r); j <= Math.floor(y + r); j++) for (let k = Math.floor(z - r); k <= Math.floor(z + r); k++) for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) {
      if (!holds(i, j, k) || !(cells[at(i, j, k)] & kinds)) continue
      if (Math.hypot(i + 0.5 - x, j + 0.5 - y, k + 0.5 - z) < r) return false
    }
    return true
  }
  const clear = (x, y, z, radius, kinds = 31) => {
    const r = radius + 0.5
    for (let j = Math.floor(y - r); j <= Math.floor(y + r); j++) for (let k = Math.floor(z - r); k <= Math.floor(z + r); k++) for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) {
      if (holds(i, j, k) && cells[at(i, j, k)] & kinds && Math.hypot(i + 0.5 - x, j + 0.5 - y, k + 0.5 - z) < r) return false
    }
    return true
  }
  const bare = (x, y, z, radius) => {
    const r = radius + GRAIN / 2
    const low = (v) => Math.floor((v - r) / GRAIN)
    const high = (v) => Math.floor((v + r) / GRAIN)
    for (let j = low(y); j <= high(y); j++) for (let k = low(z - Z); k <= high(z - Z); k++) for (let i = low(x - X); i <= high(x - X); i++) {
      if (!grains.has((j * 4096 + k) * 4096 + i)) continue
      if (Math.hypot((i + 0.5) * GRAIN + X - x, (j + 0.5) * GRAIN - y, (k + 0.5) * GRAIN + Z - z) < r) return false
    }
    return true
  }
  const top = (x, z, kinds = 31) => {
    for (let y = T - 1; y > 0; y--) if (holds(x, y, z) && cells[at(x, y, z)] & kinds) return y + 1
    return floor(x, z)
  }
  return { ground, floor, free, clear, bare, top, cells, at, holds, woods: layout.woods, layout }
}

export const pointsOf = (name) => packs.flatMap((id) => (regionOf(id).points ?? []).filter((p) => p.name === name).map((p) => ({ ...p, pack: id })))
export const signature = () => {
  const text = JSON.stringify(['perch', 'carpet', 'letterbox', 'broomrack', 'smoke'].map((name) => pointsOf(name).map(({ at, yaw, kind, dock, pack }) => [pack, kind ?? dock ?? '', ...at.map((v) => Math.round(v * 5)), Math.round((yaw ?? 0) * 10)])))
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}
export const readWays = () => JSON.parse(readFileSync(new URL('src/skies/ways.json', root), 'utf8'))
