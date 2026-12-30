import { readFileSync } from 'node:fs'
import { EXITS } from '../src/shores/rules/exits.ts'

const root = new URL('../', import.meta.url)
const RECORD = 8
const BACK = 7.7
const EYE = 3.4
const STEEP = 0.46
const CAR = 0.12
const EDGE = 0.4
const SAME = 0.2
const LEAVES = 0.85
const TRUNK = 0.15
const BEYOND = 140
const BALLOON = { tall: 24, wide: 10, near: 38, sky: 3 }
const SIDES = { penhasco: [0.38, 0.92], noroeste: [0.87, -0.5] }

const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))

export const SIGHTS = {
  sanctuary: { look: [-606, -40], tall: 78, wide: 110, near: 120, far: 150, side: [0.62, 0.78] },
  lair: { look: [250, -317], base: 84, tall: 48, wide: 44, near: 150, far: 190, fixed: { x: 118, z: -240, yaw: -0.763 } },
  'place windmill': { look: [-76, -65], tall: 25, wide: 9, near: 36, side: [0.86, 0.51] },
  'place clock': { look: [40, -92], tall: 20, wide: 8, near: 33, side: [-0.2, 0.98] },
  'place belltower': { look: [22, -367], tall: 26, wide: 9, near: 36, side: [-0.4, 0.92] },
  'place rink': { look: [-86, -371], tall: 4, wide: 22, near: 27 },
  'place lookout': { look: [432, 2], tall: 14, wide: 12, near: 26 },
  'place sawmill': { look: [-231, -16], tall: 9, wide: 12, near: 22, side: [0.87, 0.5] },
  'place cave': { look: [-366, -21], tall: 6, wide: 10, near: 19 },
  'place waterfall': { look: [-274, -187], tall: 13, wide: 12, near: 44, side: [-0.4, 0.92] },
  ...Object.fromEntries(EXITS.map(({ id, dock }) => [`door ${id}`, { look: [...dock], ...BALLOON, side: SIDES[id] }]))
}

const plantsOf = (packs, species) =>
  Object.values(packs).flatMap(({ plants = {} }) =>
    Object.entries(plants).flatMap(([name, rows]) => {
      const { kind, height, crownRadius } = species[name] ?? {}
      return kind === 'tree' || kind === 'bush' ? rows.map(([x, , z, , scale = 1]) => ({ x, z, kind, tall: height * scale, wide: crownRadius * scale })) : []
    })
  )

const wildOf = (trunks, species) => {
  const { size, species: kinds } = read('public/assets/terrain/plants.json')
  const bytes = readFileSync(new URL('public/assets/terrain/plants.bin', root))
  const cells = new Set()
  for (let i = 0; i < trunks.length; i += 2) cells.add(`${Math.round(trunks[i] / SAME)} ${Math.round(trunks[i + 1] / SAME)}`)
  const stands = (x, z) => {
    const [a, b] = [Math.round(x / SAME), Math.round(z / SAME)]
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (cells.has(`${a + i} ${b + j}`)) return true
    return false
  }
  const out = []
  let at = 0
  for (const [name, count] of kinds) {
    const { kind, height, crownRadius } = species[name]
    for (let i = 0; i < count; i++, at += RECORD) {
      if (kind !== 'tree' && kind !== 'bush') continue
      const x = (bytes.readUInt16LE(at) / 65535 - 0.5) * size
      const z = (bytes.readUInt16LE(at + 2) / 65535 - 0.5) * size
      const scale = bytes[at + 5] / 128
      if (kind === 'bush' || stands(x, z)) out.push({ x, z, kind, tall: height * scale, wide: crownRadius * scale })
    }
  }
  return out
}

export const createSight = ({ physics, ground }, packs, species, trunks) => {
  const green = [...plantsOf(packs, species), ...wildOf(trunks, species)].map((one) => ({ ...one, base: ground.height(one.x, one.z) }))
  const trees = green.filter(({ kind }) => kind === 'tree')
  const bushes = green.filter(({ kind }) => kind === 'bush')
  const open = (from, to) => physics.clearance(from, to) * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)

  return (spot, target) => {
    const { x, z, yaw, afloat } = spot
    const [lx, lz] = target.look
    const floor = spot.y ?? (afloat ? 0 : ground.height(x, z))
    const base = target.base ?? Math.max(0, ground.height(lx, lz))
    const eye = { x: x + Math.sin(yaw) * BACK, y: floor + EYE, z: z + Math.cos(yaw) * BACK }
    const [dx, dz] = [lx - eye.x, lz - eye.z]
    const away = Math.hypot(dx, dz)
    const near = trees.filter((tree) => {
      const along = ((tree.x - eye.x) * dx + (tree.z - eye.z) * dz) / away
      return along > 0.5 && along < away - target.wide * 0.4 && Math.abs((tree.x - eye.x) * dz - (tree.z - eye.z) * dx) / away < target.wide * 0.5 + tree.wide
    })
    let seen = 0
    let all = 0
    for (const share of [-0.32, 0, 0.32]) for (const [up, weight] of [[0.35, 0.7], [0.62, 1], [0.9, 1.3]]) {
      all += weight
      const point = { x: lx - (dz / away) * share * target.wide, y: base + target.tall * up, z: lz + (dx / away) * share * target.wide }
      const [px, pz] = [point.x - eye.x, point.z - eye.z]
      const flat = Math.hypot(px, pz)
      const turn = Math.atan2(-px, -pz) - yaw
      const beside = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
      const rise = (point.y - eye.y) / flat
      if (beside > EDGE || rise > STEEP || (beside < CAR && rise < 0.12)) continue
      const reach = Math.hypot(flat, point.y - eye.y)
      if (open(eye, point) < reach - target.wide * 0.62 - 1.5) continue
      const veiled = near.some((tree) => {
        const along = ((tree.x - eye.x) * px + (tree.z - eye.z) * pz) / flat
        if (along < 0.5 || along > flat - target.wide * 0.4) return false
        const aside = Math.abs((tree.x - eye.x) * pz - (tree.z - eye.z) * px) / flat
        const height = eye.y + rise * along
        return aside < tree.wide * LEAVES && height < tree.base + tree.tall && height > tree.base + tree.tall * TRUNK
      })
      if (!veiled) seen += weight
    }
    const past = (up) => {
      const from = { x: lx + (dx / away) * target.wide * 0.7, y: base + target.tall * up, z: lz + (dz / away) * target.wide * 0.7 }
      const lift = ((from.y - eye.y) / away) * BEYOND
      return open(from, { x: from.x + (dx / away) * BEYOND, y: from.y + lift, z: from.z + (dz / away) * BEYOND }) / BEYOND
    }
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)]
    const thorns = afloat ? 0 : bushes.filter((bush) => {
      const along = Math.max(-5, Math.min(9, (bush.x - x) * fx + (bush.z - z) * fz))
      return Math.hypot(bush.x - x - fx * along, bush.z - z - fz * along) < bush.wide + 1
    }).length
    const sky = Math.min(1, (past(0.62) + past(0.9)) / 2)
    return { seen: seen / all, thorns, sky, cost: (1 - seen / all) * 14 + thorns * 0.8 + (1 - sky) * (target.sky ?? 0.6) }
  }
}
