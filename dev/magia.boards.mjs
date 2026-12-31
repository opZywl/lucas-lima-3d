import './happenings.hook.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { FIGURES } from '../src/spells/draw/signs.ts'
import { lay } from '../src/happenings/rules/tracing.ts'
import { layout } from './fisica.island.ts'

const { openStage } = await import('./happenings.rig.ts')
const file = (path) => readFileSync(new URL(`../public/assets/${path}`, import.meta.url))
const stage = await openStage({ biome: 'mistico', seed: 3, extra: async (world) => {
  world.engine.ctx.assets = { json: async (path) => JSON.parse(file(path).toString()), binary: async (path) => new Uint8Array(file(path)).buffer }
  world.regions = { points: () => [] }
} })
const { happenings, ground, physics } = stage
const { kit } = happenings

const [X0, X1, Z0, Z1] = [136, 368, -214, 204]
const [w, h] = [X1 - X0 + 1, Z1 - Z0 + 1]
const TURNS = 8
const GAP = 14
const ROAD = 26
const WIDE = 2.4
const SAFE = 9
const STEEP = 0.78
const ROOM = 15
const SHORT = 24
const LONG = 62
const APART = 15
const LEAST = 0.88
const at = (x, z) => Math.round(z - Z0) * w + Math.round(x - X0)
const inside = (x, z) => x >= X0 && x <= X1 && z >= Z0 && z <= Z1

const free = new Float32Array(w * h).fill(NaN)
for (let j = 0; j < h; j++)
  for (let i = 0; i < w; i++) {
    const [x, z] = [X0 + i, Z0 + j]
    if (i % 16 === 0) Object.assign(physics.focus, { x, y: ground.height(x, z), z })
    free[j * w + i] = kit.free(x, z, 1.1, 7)
  }

const disc = (radius) => {
  const cells = []
  const reach = Math.ceil(radius)
  for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) if (Math.hypot(a, b) <= radius) cells.push([a, b])
  return cells
}
const [beside, round, about] = [WIDE, SAFE, ROOM].map(disc)

const wide = new Uint8Array(w * h)
for (let j = 3; j < h - 3; j++)
  for (let i = 3; i < w - 3; i++) {
    const y = free[j * w + i]
    wide[j * w + i] = !Number.isNaN(y) && beside.every(([a, b]) => Math.abs(free[(j + b) * w + i + a] - y) < 1.6) ? 1 : 0
  }

const safe = new Uint8Array(w * h).fill(1)
for (let j = 0; j < h; j++)
  for (let i = 0; i < w; i++) {
    const [x, z] = [X0 + i, Z0 + j]
    if (ground.water(x, z) <= ground.height(x, z) + 0.1 && ground.normal(x, z).y > STEEP) continue
    for (const [a, b] of round) if (i + a >= 0 && j + b >= 0 && i + a < w && j + b < h) safe[(j + b) * w + i + a] = 0
  }

const reached = new Uint8Array(w * h)
const line = []
for (const road of Object.values(layout.roads))
  for (let i = 1; i < road.points.length; i++) {
    const [a, b] = [road.points[i - 1], road.points[i]]
    const long = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]))
    for (let k = 0; k <= long; k++) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * k) / long, a[2] + ((b[2] - a[2]) * k) / long]
      if (inside(x, z) && wide[at(x, z)] && !reached[at(x, z)]) (reached[at(x, z)] = 1), line.push(at(x, z))
    }
  }
const roads = line.map((cell) => [X0 + (cell % w), Z0 + Math.floor(cell / w)])
for (let n = 0; n < line.length; n++)
  for (const step of [1, -1, w, -w]) {
    const next = line[n] + step
    if (reached[next] || !wide[next] || Math.abs(free[next] - free[line[n]]) > 0.6) continue
    reached[next] = 1
    line.push(next)
  }

const floor = (x, z) => (inside(x, z) ? free[at(x, z)] : NaN)
const judge = (figure, x, z, yaw) => {
  const beads = lay(FIGURES[figure], { x, z }, yaw, floor)
  if (!beads) return null
  let open = 0
  for (const bead of beads) {
    if (!safe[at(bead.x, bead.z)]) return null
    open += reached[at(bead.x, bead.z)]
  }
  return open / beads.length
}
const best = (figure, x, z) => {
  let [share, turn] = [0, 0]
  for (let k = 0; k < (figure === 'circle' ? 1 : TURNS); k++) {
    const yaw = (k / TURNS) * Math.PI
    const now = judge(figure, x, z, yaw) ?? 0
    if (now > share) [share, turn] = [now, yaw]
  }
  return { share, turn }
}

const room = (x, z) => {
  let open = 0
  for (const [a, b] of about) if (inside(x + a, z + b)) open += reached[at(x + a, z + b)]
  return open / about.length
}

const spots = {}
for (const figure of Object.keys(FIGURES)) {
  spots[figure] = []
  for (let z = Z0 + 10; z < Z1 - 10; z += 2)
    for (let x = X0 + 10; x < X1 - 10; x += 2) {
      const { share, turn } = best(figure, x, z)
      if (share < LEAST) continue
      const road = roads.reduce((least, [a, b]) => Math.min(least, Math.hypot(a - x, b - z)), Infinity)
      if (road <= ROAD) spots[figure].push({ x, z, turn, worth: room(x, z) + share * 0.5 - road * 0.006 })
    }
  spots[figure].sort((a, b) => b.worth - a.worth)
}

const drive = new Float32Array(w * h)
const queue = new Int32Array(w * h)
const measure = ({ x, z }) => {
  drive.fill(Infinity)
  let [head, tail] = [0, 0]
  for (let r = 0; r < 9 && !tail; r++)
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (reached[at(x + a, z + b)] && drive[at(x + a, z + b)]) (drive[at(x + a, z + b)] = 0), (queue[tail++] = at(x + a, z + b))
  while (head < tail) {
    const cell = queue[head++]
    for (const step of [1, -1, w, -w]) {
      const next = cell + step
      if (!reached[next] || drive[next] < Infinity || Math.abs(free[next] - free[cell]) > 0.6) continue
      drive[next] = drive[cell] + 1
      queue[tail++] = next
    }
  }
}
const follow = (figure, from, before) => {
  measure(from)
  let [pick, most] = [null, -Infinity]
  for (const spot of spots[figure]) {
    const way = drive[at(spot.x, spot.z)]
    if (!(way >= SHORT && way <= LONG) || before.some(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < APART)) continue
    const worth = spot.worth - way * 0.012
    if (worth > most) [pick, most] = [{ ...spot, way }, worth]
  }
  return pick
}

const lessons = []
for (const circle of spots.circle) {
  if (lessons.some(([{ x, z }]) => Math.hypot(x - circle.x, z - circle.z) < GAP)) continue
  const eight = follow('eight', circle, [circle])
  const braces = eight && follow('braces', eight, [circle, eight])
  if (braces) lessons.push([circle, eight, braces])
}
const near = roads.map(([x, z]) => Math.min(...lessons.map(([one]) => Math.hypot(one.x - x, one.z - z)))).sort((a, b) => a - b)
console.log('lugares', Object.entries(spots).map(([figure, list]) => `${figure} ${list.length}`).join(' '), 'aulas', lessons.length, 'da estrada ate a primeira (mediana / 75% / 90%)', [0.5, 0.75, 0.9].map((k) => near[Math.floor(near.length * k)].toFixed(0)).join(' / '))
for (const [a, b, c] of lessons) console.log(`${a.x},${a.z} (${a.worth.toFixed(2)}) -> ${b.way} m ${b.x},${b.z} (${b.worth.toFixed(2)}) -> ${c.way} m ${c.x},${c.z} (${c.worth.toFixed(2)})`)
console.log('livres', [...free].filter((y) => !Number.isNaN(y)).length, 'folgadas', wide.reduce((a, b) => a + b, 0), 'alcancadas', line.length, 'de', w * h)
for (let z = Z0; z < Z1; z += 10) {
  let row = ''
  for (let x = X0; x < X1; x += 5) {
    const hit = [0, 1, 2].filter((n) => lessons.some((lesson) => Math.abs(lesson[n].x - x) < 2.6 && Math.abs(lesson[n].z - z) < 5.1))
    row += hit.length ? (hit.length > 1 ? '*' : '123'[hit[0]]) : roads.some(([a, b]) => Math.abs(a - x) < 2.6 && Math.abs(b - z) < 5.1) ? '=' : reached[at(x, z)] ? '.' : ' '
  }
  console.log(String(z).padStart(5), row)
}
if (process.argv.includes('--write')) {
  const rows = lessons.map((lesson) => `  ${JSON.stringify(lesson.map(({ x, z, turn }) => [x, z, Number(turn.toFixed(2))]))}`)
  writeFileSync(new URL('../public/assets/spells/boards.json', import.meta.url), `[\n${rows.join(',\n')}\n]\n`)
  console.log('gravado')
}
process.exit(0)
