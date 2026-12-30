import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fence } from './mapa.cercas.mjs'
import { VIEW, createJudge, packs, species, targets, yawTo } from './mapa.juiz.mjs'
import { createSight } from './mapa.mira.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const raw = path.resolve(root, process.argv[2] ?? 'notes/mapa/cru')
let trunks = []
if (existsSync(path.join(raw, 'grade.bin'))) {
  trunks = new Float32Array(Uint8Array.from(readFileSync(path.join(raw, 'troncos.bin'))).buffer)
  const { bytes, shut, found } = await fence(readFileSync(path.join(raw, 'grade.bin')), trunks)
  writeFileSync(path.join(root, 'public/assets/terrain/map_ways.bin'), bytes)
  console.log(`map_ways.bin ${(bytes.length / 1000).toFixed(0)} KB, ${shut} passagens fechadas, ${found} abertas`)
}

const TURNS = [0, 0.5, -0.5, 1, -1, 1.57, -1.57, 2.4, -2.4, 3.14]
const RINGS = [0.72, 0.8, 0.9, 1, 1.12, 1.26, 1.42]
const ASIDE = 0.24
const judge = await createJudge(trunks)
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

const topOf = ({ look: [x, z], base, tall }) => [x, +((base ?? Math.max(0, judge.ground.height(x, z))) + tall * 0.9).toFixed(1), z]

const out = []
const bad = []
for (const target of targets) {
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
writeFileSync(new URL('../shared/arrivals.json', import.meta.url), `[\n${out.map((one) => `  ${JSON.stringify(one)}`).join(',\n')}\n]\n`)
console.log(`${out.length} de ${targets.length} chegadas`, bad.length ? `\nsem lugar:\n${bad.join('\n')}` : '')
process.exit(0)
