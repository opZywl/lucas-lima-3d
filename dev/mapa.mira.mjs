import { readFileSync } from 'node:fs'
import { EXITS, LIFT } from '../src/shores/rules/exits.ts'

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
const SPOTS = { lair: { x: 52, z: -327.5, yaw: -1.624 } }

const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))

export const SIGHTS = {
  sanctuary: { look: [-606, -40], tall: 78, wide: 110, near: 60, far: 150, side: [0.62, 0.78], own: true, fixed: { x: -502, z: -36, yaw: 1.77 } },
  lair: { look: [250, -317], base: 84, tall: 48, wide: 44, near: 150, far: 190, fixed: { x: 84, z: -322.2, yaw: -1.42 }, own: true },
  'place letters': { look: [-0.5, 36.6], wide: 27, tall: 4, side: [0, 1] },
  'place monument': { look: [0, 0], wide: 18, side: [0, 1] },
  'place gallery': { look: [33.5, 0], wide: 20, tall: 12, side: [-1, 0] },
  'place links': { look: [-33.5, 0], wide: 20, tall: 12, side: [1, 0] },
  'place cafe': { look: [-46.8, 51], wide: 16, side: [1, -0.4] },
  'place noticeboard': { look: [42.9, 47], wide: 11, side: [-0.67, -0.74] },
  'place fountain': { look: [46, -45], wide: 11, far: 14, side: [-0.5, 0.86] },
  'place hotspring': { look: [-46, -44], wide: 11, far: 13, side: [1, -0.1] },
  'place windmill': { look: [-78, -66], wide: 15, side: [0.86, 0.51] },
  'place clock': { look: [40, -93], wide: 13, side: [-0.2, 0.98] },
  'place tree': { look: [0, -330], wide: 19, side: [0, 1] },
  'place market': { look: [-27, -340], wide: 20, tall: 9, side: [1, 0.2] },
  'place station': { look: [69.5, -352], wide: 27, side: [-1, 0.3] },
  'place rink': { look: [-78, -370], wide: 46, tall: 7, flat: true, fixed: { x: -96, z: -384, yaw: -2.112 } },
  'place bowling': { look: [31, -296], wide: 24, tall: 7, flat: true, far: 14, fixed: { x: 13, z: -299.5, yaw: -1.403 } },
  'place belltower': { look: [22, -367], wide: 13, side: [-0.4, 0.92] },
  'place hall': { look: [-24, -374], wide: 28, side: [0.5, 0.86] },
  'place igloo': { look: [-23.6, -286], wide: 9, tall: 6, side: [0.35, 0.94] },
  'place coveredbridge': { look: [-233, -276], base: 38, wide: 28, side: [-1, 0.3] },
  'place northtunnel': { look: [4.6, -186.5], wide: 20, side: [0.26, 0.97] },
  'place startline': { look: [-60, 274], wide: 17, side: [1, 0] },
  'place pier': { look: [71, 398], base: 5, wide: 24, tall: 14, side: [0, -1] },
  'place arena': { look: [143, 325], wide: 26, tall: 6, flat: true, side: [-1, 0] },
  'place pitch': { look: [-14.8, 326], wide: 10, side: [-1, 0] },
  'place stage': { look: [-70, 303], wide: 12, side: [0, 1] },
  'place rockarch': { look: [-128, 269], wide: 38, side: [1, 0] },
  'place shipwreck': { look: [-98.5, 338], wide: 20 },
  'place lighthouse': { look: [240, 342], wide: 12 },
  'place lookout': { look: [424, 4], base: 31, wide: 34 },
  'place southtunnel': { look: [-5, 169.5], wide: 20, side: [-0.3, -0.95] },
  'place stonebridge': { look: [-207, 226], base: 1, wide: 32 },
  'place longhouse': { look: [-355, 3], wide: 36, side: [0.8, 0.6] },
  'place mill': { look: [-350.5, -47], wide: 17, side: [0.63, 0.77] },
  'place sawmill': { look: [-231, -15.5], base: 20, wide: 17, far: 36, side: [0.87, 0.5] },
  'place capybaras': { look: [-270.5, -21.5], wide: 13, tall: 5, flat: true },
  'place cave': { look: [-363.8, -20.5], wide: 9, tall: 7, side: [0.8, 0.6] },
  'place treehouses': { look: [-282, -52], wide: 22 },
  'place camp': { look: [-295, 70], wide: 26, tall: 9 },
  'place waterfall': { look: [-273.7, -189.5], base: 19, tall: 16, wide: 18, side: [0, 1] },
  'place halfway': { look: [-385, -71], wide: 15 },
  'place summit': { look: [-455, -108], wide: 24, side: [0, 1] },
  'place westbridge': { look: [-224, 0], base: 23, wide: 26, side: [1, 0] },
  'place nightarch': { look: [150, 3], wide: 26, tall: 20, side: [-1, 0] },
  'place mages': { look: [180, -20], wide: 36, tall: 26, side: [0, 1] },
  'place street': { look: [216, -52], wide: 20, side: [-0.4, 0.92] },
  'place mirrors': { look: [259, -41], wide: 20, side: [-1, -0.2] },
  'place nightstation': { look: [243, -87], wide: 18, fixed: { x: 249, z: -73.5, yaw: 0.178 } },
  'place carpets': { look: [222, 19], wide: 16, flat: true, fixed: { x: 220, z: 12.5, yaw: -2.603 } },
  'place starbridge': { look: [268, 35], wide: 26, side: [-0.58, -0.81] },
  'place vesper': { look: [290, 98], base: 31, wide: 26, tall: 30, side: [-0.3, -0.95], far: 105 },
  'place roost': { look: [258, 119], base: 31, wide: 14, tall: 22, fixed: { x: 292.5, z: 102.5, yaw: 1.897 } },
  'place griffin': { look: [317, 100], base: 31, wide: 18, tall: 14, fixed: { x: 300, z: 110, yaw: -1.439 } },
  'place alva': { look: [331, -82], wide: 40, tall: 26, side: [0.9, 0.44] },
  'place vanished': { look: [252, -109], wide: 18, side: [0.1, 1] },
  'place hut': { look: [271, -143], wide: 14, fixed: { x: 262, z: -144.5, yaw: -1.336 } },
  'place den': { look: [219, -184], wide: 18, side: [0.85, 0.52] },
  ...Object.fromEntries([...EXITS, LIFT].map(({ id, dock, land }) => [`door ${id}`, { look: [...dock], base: land, ...BALLOON, side: SIDES[id], fixed: SPOTS[id], own: true }]))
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

export const greenOf = (ground, packs, species, trunks) => [...plantsOf(packs, species), ...wildOf(trunks, species)].map((one) => ({ ...one, base: ground.height(one.x, one.z) }))

export const createSight = ({ physics, ground }, packs, species, trunks) => {
  const green = greenOf(ground, packs, species, trunks)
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
