import { readFileSync } from 'node:fs'
import { createIsland, REGIONS } from './fisica.island.ts'
import { EXITS, LIFT as CABLE } from '../src/shores/rules/exits.ts'
import { BEACH } from '../src/shores/rules/doors.ts'
import { withRing } from '../src/shores/rules/current.ts'
import { GROUND, OFFSETS, Ways, cellOf, isSea } from '../src/ui/map/ways.ts'
import { SIGHTS } from './mapa.mira.mjs'
import { toys } from './mapa.quadro.mjs'

const root = new URL('../', import.meta.url)
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const DT = 1 / 60
const HOLD = { throttle: 0, brake: 0, steer: 0, handbrake: 1, boost: false }
const LIFT = 0.3
const ROOM = 1.7
export const VIEW = 7.5
const NEARBY = 30
const TAIL = 2.4
const VEIL = 3
const DRIFT = 0.4
const WHEEL = [0.9, 1.45]
const STEEP = 0.25
const LAND = new Set([GROUND.asphalt, GROUND.dirt, GROUND.open, GROUND.sand, GROUND.meadow, GROUND.light])

export const CRESTS = [
  { id: 'sanctuary', at: [-606, -40], sea: true },
  { id: 'ilheu', at: [-512, 140], sea: true, near: 76, side: [0.62, 0.78] },
  { id: 'fleet', at: [-545, -189], sea: true, near: 58, side: [0.9, 0.43] },
  { id: 'hunters', at: [-97, -272], near: 27, side: [-0.1, -0.99] },
  { id: 'clash', at: [-185, 500], sea: true, near: 72, side: [0.4, -0.9] },
  { id: 'lair', at: [270, -332] }
]

const SIDES = { treehouses: [1, 0], waterfall: [0.1, 1], 'panel praia 5': [0.3, -0.95], igloo: [0.95, -0.3], whale: [0.8, 0.6], tree: [0, 1], letters: [0, 1], lighthouse: [-0.3, -0.95], arena: [-0.7, -0.7], stage: [0, 1], summit: [0.8, 0.6], shipwreck: [0.3, -0.95], pier: [0, -1] }

const NEAR = { whale: 44, treehouses: 26, waterfall: 20 }
const TURNED = { 'panel praia 5': Math.PI }
const away = (x, z) => [x / Math.hypot(x, z), z / Math.hypot(x, z)]

export const packs = Object.fromEntries(REGIONS.map((id) => [id, read(`public/assets/biomes/${id}.json`)]))
export const places = read('shared/places.json')
const lanes = read('dev/margens.lanes.json')
export const { species } = read('shared/vegetation.json')

export const targets = [
  ...CRESTS,
  ...places.filter(({ id }) => !CRESTS.some((crest) => crest.id === id)).map(({ id, x, z, r, seen }) => ({ id: `place ${id}`, at: [x, z], near: NEAR[id] ?? (seen ? 60 : Math.max(9, r + 4)), sea: !!seen, side: SIDES[id] ?? (seen && away(-x, -z)) })),
  ...REGIONS.flatMap((region) => packs[region].points.filter(({ name }) => name === 'panel').map(({ at, yaw }, i) => ({ id: `panel ${region} ${i}`, at: [at[0], at[2]], near: 6, stand: yaw + (TURNED[`panel ${region} ${i}`] ?? 0), side: region === 'natal' ? away(at[0], at[2] + 330) : SIDES[`panel ${region} ${i}`] }))),
  ...[...EXITS, CABLE].map(({ id, dock, land }) => ({ id: `door ${id}`, at: [...dock], sea: land === undefined, near: 24 })),
  ...lanes.filter(({ big }) => big).map(({ id, mouth, up }) => {
    const [a, b] = [up[0], up[3]]
    const run = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [dx, dz] = [(b[0] - a[0]) / run, (b[1] - a[1]) / run]
    return { id: `door ramp ${id}`, at: [mouth[0], mouth[2]], sea: true, near: 24, fixed: { x: mouth[0] - dx * 22, z: mouth[2] - dz * 22, yaw: Math.atan2(-dx, -dz) } }
  }),
  { id: 'door beach', at: [BEACH.x, BEACH.z], sea: true, near: 28, side: [0, 1] }
].map((target) => ({ ...target, ...SIGHTS[target.id] }))

const flood = (ways, start, want) => {
  const seen = new Uint8Array(ways.cells.length)
  const open = [start]
  seen[start] = 1
  while (open.length) {
    const cell = open.pop()
    for (let step = 0; step < 8; step++) {
      if (!ways.open(cell, step)) continue
      const next = cell + OFFSETS[step]
      if (seen[next] || !want(ways.kind(next))) continue
      seen[next] = 1
      open.push(next)
    }
  }
  return seen
}

export const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z))
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle))

export const createJudge = async (wild = [], crowd = []) => {
  const { physics, vehicle, state, ground } = await createIsland({ loose: true })
  const ways = new Ways(readFileSync(new URL('public/assets/terrain/map_ways.bin', root)))
  const land = flood(ways, cellOf(0, 62), (kind) => !isSea(kind))
  const sea = flood(ways, cellOf(0, 430), isSea)
  const trunks = Object.values(packs).flatMap(({ plants = {} }) => Object.entries(plants).flatMap(([name, rows]) => (species[name]?.kind === 'tree' ? rows.map((row) => [row[0], row[2]]) : [])))
  for (let i = 0; i < wild.length; i += 2) trunks.push([wild[i], wild[i + 1]])
  const loose = [...Object.values(packs).flatMap((pack) => (pack.loose ?? []).map(({ at }) => [at[0], at[2]])), ...toys.map(({ x, z }) => [x, z])]
  const folk = crowd.map(({ x, z }) => [x, z])
  const rails = Object.values(packs).flatMap(({ movers }) => movers.filter(({ kind, points, solid }) => kind === 'path' && points && !solid).flatMap(({ points }) => points.map((point) => [point[0], point[2]])))
  const turn = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
  const ahead = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)]
  const beside = (list, { x, z, yaw }, half) => {
    const [fx, fz] = ahead(yaw)
    let least = Infinity
    for (const [a, b] of list) {
      if (Math.abs(a - x) > 12 || Math.abs(b - z) > 12) continue
      const along = Math.max(-half, Math.min(half, (a - x) * fx + (b - z) * fz))
      least = Math.min(least, Math.hypot(a - x - fx * along, b - z - fz * along))
    }
    return least
  }
  const free = ({ x, z, yaw }, y, shift, half) => {
    const [fx, fz] = ahead(yaw)
    return !physics.occupied({ x: x + fx * shift, y, z: z + fz * shift }, turn(yaw), half)
  }

  const ring = withRing(null)
  const drift = (x, z) => {
    const flow = { x: 0, z: 0 }
    ring(x, z, flow)
    return Math.hypot(flow.x, flow.z)
  }

  const open = (from, to) => physics.clearance(from, to) * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)

  const deck = (x, z) => {
    const soil = ground.height(x, z)
    const dry = soil > 0.4
    for (const lift of dry ? [2.8, 4.4] : [6, 8, 10, 14]) {
      const top = dry ? soil + lift : lift
      const fall = open({ x, y: top, z }, { x, y: soil - 2, z })
      if (fall < ROOM) continue
      const floor = top - fall
      return floor > (dry ? soil + 0.2 : 0.6) ? floor : undefined
    }
    return undefined
  }

  const look = (x, z) => {
    const { focus } = physics
    if (Math.hypot(focus.x - x, focus.z - z) < NEARBY) return
    Object.assign(focus, { x, y: ground.height(x, z), z })
    physics.attend(1)
    physics.cast({ x, y: 90, z }, { x: 0, y: -1, z: 0 }, 1, 'solid')
  }

  const tilt = ({ x, z, yaw, y, afloat }) => {
    if (afloat || y !== undefined) return 0
    const [fx, fz] = ahead(yaw)
    const at = (side, along) => ground.height(x + fx * along - fz * side, z + fz * along + fx * side)
    const [a, b, c, d] = [at(-WHEEL[0], WHEEL[1]), at(WHEEL[0], WHEEL[1]), at(-WHEEL[0], -WHEEL[1]), at(WHEEL[0], -WHEEL[1])]
    const lean = Math.hypot((a + b - c - d) / 4 / WHEEL[1], (a + c - b - d) / 4 / WHEEL[0])
    return lean + Math.max(0, Math.abs(at(0, 0) - (a + b + c + d) / 4) - 0.1) + Math.abs(a + d - b - c) / 4
  }

  const still = (spot, target) => {
    const { x, z, yaw, afloat } = spot
    look(x, z)
    const wrong = []
    const cell = cellOf(x, z)
    const floor = spot.y ?? ground.height(x, z)
    const facing = Math.abs(wrap(yawTo(x, z, ...(target.look ?? target.at)) - yaw))
    if (target.stand === undefined && facing > 0.6) wrong.push(`olha para o lado ${facing.toFixed(2)}`)
    if (Math.hypot(target.at[0] - x, target.at[1] - z) > (target.far ?? 95)) wrong.push('longe')
    if (afloat) {
      if (!sea[cell]) wrong.push('fora do mar aberto')
      if (ground.height(x, z) > -1) wrong.push('raso')
      if (drift(x, z) > DRIFT) wrong.push('corrente')
      for (const shift of [-6, 0, 6]) if (!free(spot, 0.9, shift, { x: 2.4, y: 0.7, z: 3.4 })) wrong.push(`pedra a ${shift} m`)
      return wrong
    }
    if (!land[cell]) wrong.push('sem caminho')
    if (!LAND.has(ways.kind(cell))) wrong.push(`chao ${ways.kind(cell)}`)
    if (floor < 0.6 || ground.water(x, z) > floor - 0.1) wrong.push('molhado')
    if (tilt(spot) > STEEP) wrong.push('ladeira')
    if (!free(spot, floor + 1.25, 0, { x: 1.35, y: 0.75, z: 2.5 })) wrong.push('dentro de algo')
    if (beside(trunks, spot, 2) < 2.2) wrong.push('arvore')
    if (beside(loose, spot, 2) < 2) wrong.push('coisa solta')
    if (beside(rails, spot, 2) < 3.6) wrong.push('trilho')
    if (target.stand === undefined && beside(folk, spot, 2) < 2) wrong.push('gente')
    return wrong
  }

  const alive = (spot) => {
    const wrong = []
    const base = spot.y ?? (spot.afloat ? 0 : ground.height(spot.x, spot.z))
    const begin = () => vehicle.respawn({ ...spot, y: base + LIFT })
    begin()
    const run = (input, seconds) => {
      for (let t = 0; t < seconds; t += DT) {
        vehicle.setInput(input)
        physics.update(DT)
      }
      return { ...state.position }
    }
    const rest = run(HOLD, 1.1)
    const gap = Math.hypot(rest.x - spot.x, rest.z - spot.z)
    if (Math.abs(rest.y - base) > (spot.afloat ? 1.6 : 0.7)) wrong.push(`cai ${(base - rest.y).toFixed(1)} m`)
    if (gap > (spot.afloat ? 3 : 0.7)) wrong.push(`escorrega ${gap.toFixed(1)} m`)
    if (1 - 2 * (state.quaternion.x ** 2 + state.quaternion.z ** 2) < 0.9) wrong.push('tomba')
    if (!!state.afloat !== !!spot.afloat) wrong.push(spot.afloat ? 'nao boia' : 'caiu na agua')
    const go = run({ ...HOLD, handbrake: 0, throttle: 1 }, 1.7)
    if (Math.hypot(go.x - rest.x, go.z - rest.z) > 3.5) return wrong
    begin()
    run(HOLD, 0.5)
    const back = run({ ...HOLD, handbrake: 0, brake: 1 }, 2.4)
    if (Math.hypot(back.x - spot.x, back.z - spot.z) < 3.5) wrong.push('preso')
    return wrong
  }

  const behind = (spot) => {
    const { x, z, y, yaw, afloat } = spot
    look(x, z)
    const floor = y ?? (afloat ? 0 : ground.height(x, z))
    const [fx, fz] = ahead(yaw)
    let least = VIEW
    for (const side of [-1.4, 0, 1.4]) for (const up of [2.6, 4]) least = Math.min(least, open({ x: x - fz * side * 0.4, y: floor + 1.9, z: z + fx * side * 0.4 }, { x: x - fx * VIEW - fz * side, y: floor + up, z: z - fz * VIEW + fx * side }))
    return least - (free(spot, floor + 2.1, -(TAIL + VIEW) / 2, { x: 0.6, y: 1, z: (VIEW - TAIL) / 2 }) ? 0 : VEIL)
  }

  const comfort = (spot, target) => {
    const { x, z, yaw, afloat } = spot
    const floor = spot.y ?? Math.max(0, ground.height(x, z))
    const away = Math.hypot(target.look[0] - x, target.look[1] - z)
    const aside = target.side ? 1 - ((x - target.look[0]) * target.side[0] + (z - target.look[1]) * target.side[1]) / Math.max(1, away * Math.hypot(...target.side)) : 0
    const roomy = afloat || free(spot, floor + 1.25, 0, { x: 2.1, y: 0.7, z: 3.4 })
    return aside * 6 + tilt(spot) ** 2 * 45 + (afloat ? 0 : [0, 0, 0.3, 0.3, 0.7, 1, 2][Math.min(6, ways.kind(cellOf(x, z)))]) + (roomy ? 0 : 2) + (VIEW - behind(spot)) * 1.3
  }

  const beauty = (spot, target) => {
    const { x, z, yaw, afloat } = spot
    const floor = spot.y ?? Math.max(0, ground.height(x, z))
    const kind = ways.kind(cellOf(x, z))
    const away = Math.hypot(target.at[0] - x, target.at[1] - z)
    const sight = open({ x, y: floor + 2, z }, { x: target.at[0], y: Math.max(0, ground.height(...target.at)) + 3, z: target.at[1] })
    const roomy = afloat || free(spot, floor + 1.25, 0, { x: 2.1, y: 0.7, z: 3.4 })
    const aside = target.side ? 1 - ((x - target.at[0]) * target.side[0] + (z - target.at[1]) * target.side[1]) / Math.max(1, away) : 0
    return aside * 4 + tilt(spot) ** 2 * 45 + Math.abs(away - target.near) * 0.22 + (afloat ? 0 : [0, 0, 0.6, 0.8, 1.4, 2, 4][Math.min(6, kind)]) + (roomy ? 0 : 3) + (VIEW - behind(spot)) * 1.3 + Math.max(0, Math.min(away - 5, 14) - sight) * 0.55
  }

  return { physics, ground, ways, land, sea, deck, still, behind, alive, beauty, comfort, tilt, judge: (spot, target) => { const wrong = still(spot, target); return wrong.length ? wrong : alive(spot) } }
}
