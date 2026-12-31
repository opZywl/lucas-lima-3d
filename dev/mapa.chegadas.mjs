import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTown } from './gente.town.mjs'
import { fence } from './mapa.cercas.mjs'
import { VIEW, createJudge, packs, species, targets, yawTo } from './mapa.juiz.mjs'
import { createSight, greenOf } from './mapa.mira.mjs'
import { createStage } from './mapa.quadro.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined)
const raw = path.resolve(root, args[0]?.startsWith('--') ? 'notes/mapa/cru' : (args[0] ?? 'notes/mapa/cru'))
const only = flag('so') && new RegExp(flag('so'))
const goal = flag('para') ?? 'shared/arrivals.json'
let trunks = []
if (only) trunks = new Float32Array(Uint8Array.from(readFileSync(path.join(raw, 'troncos.bin'))).buffer)
else if (existsSync(path.join(raw, 'grade.bin'))) {
  trunks = new Float32Array(Uint8Array.from(readFileSync(path.join(raw, 'troncos.bin'))).buffer)
  const { bytes, shut, found } = await fence(readFileSync(path.join(raw, 'grade.bin')), trunks)
  writeFileSync(path.join(root, 'public/assets/terrain/map_ways.bin'), bytes)
  console.log(`map_ways.bin ${(bytes.length / 1000).toFixed(0)} KB, ${shut} passagens fechadas, ${found} abertas`)
  if (args.includes('--cercas')) process.exit(0)
}

const TURNS = [0, 0.5, -0.5, 1, -1, 1.57, -1.57, 2.4, -2.4, 3.14]
const RINGS = [0.72, 0.8, 0.9, 1, 1.12, 1.26, 1.42]
const ASIDE = 0.24
const { homes } = await createTown({ capacity: 1 })
const crowd = homes.list.filter(({ route }) => !route)
const judge = await createJudge(trunks, crowd)
const sight = createSight(judge, packs, species, trunks)
const round = (value, unit) => Math.round(value / unit) * unit
const tidy = ({ x, z, yaw, y, afloat }) => ({ x: +round(x, 0.1).toFixed(1), z: +round(z, 0.1).toFixed(1), ...(y === undefined ? {} : { y: +y.toFixed(2) }), yaw: +yaw.toFixed(3), ...(afloat ? { afloat: true } : {}) })
const options = (target) => {
  const [tx, tz] = target.at
  const list = []
  const add = (x, z, yaw) => list.push(tidy({ x, z, yaw, y: target.sea ? undefined : judge.deck(x, z), afloat: target.sea }))
  if (target.fixed) add(target.fixed.x, target.fixed.z, target.fixed.yaw)
  if (target.stand !== undefined) for (const turn of TURNS) add(tx, tz, target.stand + turn)
  const first = list.splice(0)
  const reach = target.sea ? [0.7, 0.85, 1, 1.15, 1.3] : [0.6, 0.75, 0.9, 1, 1.15, 1.35, 1.6, 2, 2.6]
  for (const share of reach) for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * Math.PI * 2
    const x = tx + Math.cos(angle) * target.near * share
    const z = tz + Math.sin(angle) * target.near * share
    add(x, z, yawTo(x, z, tx, tz))
  }
  return { first, rest: list }
}

const vistas = (target) => {
  const [tx, tz] = target.look
  const list = []
  for (const share of RINGS) for (let i = 0; i < 48; i++) for (const aside of [ASIDE, -ASIDE]) {
    const angle = (i / 48) * Math.PI * 2
    const x = tx + Math.cos(angle) * target.near * share
    const z = tz + Math.sin(angle) * target.near * share
    const spot = tidy({ x, z, yaw: yawTo(x, z, tx, tz) + aside, y: target.sea ? undefined : judge.deck(x, z), afloat: target.sea })
    if (!judge.still(spot, target).length) list.push({ spot, cost: sight(spot, target).cost + judge.beauty(spot, { ...target, at: target.look }) })
  }
  list.sort((a, b) => a.cost - b.cost)
  if (target.fixed) {
    const { x, z, yaw } = target.fixed
    const spot = tidy({ x, z, yaw, y: target.sea ? undefined : judge.deck(x, z), afloat: target.sea })
    if (!judge.still(spot, target).length) list.unshift({ spot, cost: 0 })
  }
  return list
}

const kept = JSON.parse(readFileSync(path.join(root, 'shared/arrivals.json'), 'utf8'))
const LENS = [0.6, 0.74, 0.9, 1.08, 1.3, 1.55, 1.9]
const STEPS = 40
const TILT = 0.24
const TILTS = [0.12, 0.24, 0.36, 0.48]
const WIDE = [0.24, 0.48]
const POOL = 12
const BEST = 5
const LAST = 16
const HARD = 5
const MESH = 2.5
const CLINGS = 1.08
const stage = createStage(judge, packs, greenOf(judge.ground, packs, species, trunks), { crowd })
const floorOf = ({ x, z, y, afloat }) => y ?? (afloat ? 0 : judge.ground.height(x, z))

const framed = (target) => {
  const [tx, tz] = target.look
  const { floor, top } = stage.choose(target)
  const look = [tx, +(floor + (top - floor) * 0.9).toFixed(1), tz]
  const near = Math.max(12, Math.max(target.wide / 1.05, (top - floor - 2.75) / 0.4) - 7.7)
  const bounds = { ...target, far: target.far ?? Math.max(95, near * 1.7) }
  const tried = new Set()
  const at = (x, z, aside) => ({ aside, spot: tidy({ x, z, yaw: yawTo(x, z, tx, tz) + aside, y: judge.deck(x, z) }) })
  const around = (angle, far, aside) => at(tx + Math.cos(angle) * far, tz + Math.sin(angle) * far, aside)
  const totalOf = (one, quick) => {
    const view = stage.judge(one.spot, floorOf(one.spot), look, quick)
    return { ...one, view, cost: stage.costOf(view) + one.comfort }
  }
  const rank = (list, keep) => {
    const fresh = list.filter(({ spot }) => {
      const key = `${spot.x} ${spot.z} ${spot.yaw}`
      if (tried.has(key)) return false
      tried.add(key)
      return !judge.still(spot, bounds).length
    })
    const out = []
    for (const one of fresh.map((each) => ({ ...each, comfort: judge.comfort(each.spot, target) })).sort((a, b) => a.comfort - b.comfort)) {
      if (out.length === keep && one.comfort >= out[keep - 1].cost) break
      out.push(totalOf(one, true))
      out.sort((a, b) => a.cost - b.cost)
      out.length = Math.min(out.length, keep)
    }
    return out
  }
  const merge = (...lists) => lists.flat().sort((a, b) => a.cost - b.cost)
  const pinned = target.fixed && { aside: 0, spot: tidy(target.fixed), comfort: 0 }
  if (pinned && !judge.judge(pinned.spot, bounds).length) return { look, count: 1, found: totalOf(pinned, false) }
  let found = rank(LENS.flatMap((share, ring) => Array.from({ length: STEPS }, (_, i) => around((i / STEPS) * Math.PI * 2, near * share, (i + ring) % 2 ? TILT : -TILT))), POOL)
  if (!found.length || found[0].cost > HARD) {
    const reach = Math.min(near * 2.2, 60)
    const mesh = []
    for (let z = -reach; z <= reach; z += MESH) for (let x = -reach; x <= reach; x += MESH) if (Math.hypot(x, z) < reach && Math.hypot(x, z) > target.wide / 2 + 3) for (const wide of WIDE) for (const aside of [wide, -wide]) mesh.push(at(tx + x, tz + z, aside))
    found = merge(found, rank(mesh, POOL))
  }
  const finer = (list, step) => list.flatMap(({ spot }) => {
    const [dx, dz] = [spot.x - tx, spot.z - tz]
    const [far, angle] = [Math.hypot(dx, dz), Math.atan2(dz, dx)]
    return [-step, 0, step].flatMap((turn) => [1 - step, 1, 1 + step].flatMap((grow) => TILTS.flatMap((wide) => [wide, -wide].map((aside) => around(angle + turn, far * grow, aside)))))
  })
  const old = kept.find(({ id }) => id === target.id)
  if (old) found = merge(found, rank([{ aside: 0, spot: tidy(old) }], 1))
  found = merge(found, rank(finer(found.slice(0, BEST), 0.07), POOL))
  found = merge(found, rank(finer(found.slice(0, 3), 0.03), POOL))
  const best = merge(found.slice(0, LAST).map((one) => totalOf(one, false))).find(({ spot }) => !judge.alive(spot).length)
  const still = old && !judge.still(old, bounds).length && !judge.alive(old).length ? totalOf({ aside: 0, spot: tidy(old), comfort: judge.comfort(old, target) }, false) : null
  return { look, count: tried.size, found: still && best && still.cost < best.cost * CLINGS + 0.3 ? still : best }
}

const topOf = ({ look: [x, z], base, tall }) => [x, +((base ?? Math.max(0, judge.ground.height(x, z))) + tall * 0.9).toFixed(1), z]

const out = []
const bad = []
for (const target of targets) {
  if (only && !only.test(target.id)) {
    const one = kept.find(({ id }) => id === target.id)
    if (one) out.push(one)
    continue
  }
  if (target.look && !target.own) {
    const { look, count, found } = framed(target)
    if (!found) bad.push(`${target.id}: ${count} candidatos`)
    else {
      const { spot, view, cost } = found
      const { x, z } = kept.find(({ id }) => id === target.id) ?? {}
      out.push({ id: target.id, at: target.at.map((v) => +v.toFixed(1)), ...spot, look })
      console.log(target.id.padEnd(22), `${spot.x} ${spot.z}`.padEnd(14), `visto ${view.seen.toFixed(2)} alto ${view.tall.toFixed(2)} largo ${view.wide.toFixed(2)} meio ${view.middle.toFixed(2)} estorvo ${view.junk.toFixed(3)} nitido ${view.clear.toFixed(2)} custo ${cost.toFixed(2)} de ${count}${x === spot.x && z === spot.z ? ' (fica)' : ''}`)
    }
    continue
  }
  if (target.look) {
    const best = vistas(target).find(({ spot }) => !judge.alive(spot).length)?.spot
    if (best) out.push({ id: target.id, at: target.at.map((v) => +v.toFixed(1)), ...best, look: topOf(target) })
    else bad.push(target.id)
    continue
  }
  const { first, rest } = options(target)
  const roomy = first.map((spot, order) => ({ spot, cost: order * 0.5 + (VIEW - judge.behind(spot)) * 1.3 })).sort((a, b) => a.cost - b.cost)
  let best = roomy.find(({ spot }) => !judge.judge(spot, target).length)?.spot ?? null
  if (!best) {
    const open = rest.filter((spot) => !judge.still(spot, target).length).map((spot) => ({ spot, cost: judge.beauty(spot, target) })).sort((a, b) => a.cost - b.cost)
    best = open.find(({ spot }) => !judge.alive(spot).length)?.spot ?? null
    if (!best) bad.push(`${target.id}: ${open.length} candidatos, ${first.length ? judge.judge(first[0], target).join(', ') : ''}`)
  }
  if (best) out.push({ id: target.id, at: target.at.map((v) => +v.toFixed(1)), ...best })
}
writeFileSync(path.join(root, goal), `[\n${out.map((one) => `  ${JSON.stringify(one)}`).join(',\n')}\n]\n`)
console.log(`${out.length} de ${targets.length} chegadas`, bad.length ? `\nsem lugar:\n${bad.join('\n')}` : '')
process.exit(0)
