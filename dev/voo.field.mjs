import { writeFileSync } from 'node:fs'
import { inside, openAir, pointsOf, signature } from './voo.air.mjs'

const { Route } = await import('../src/wings/sky/route.ts')
const { seeded, wrapAngle } = await import('../src/wings/math.ts')
const { DRAFTS, FINE, blinds, docks, drops, weaveRide } = await import('./voo.ride.mjs')
const air = await openAir({ fine: FINE })
const { layout, floor, free, woods } = air
const road = (name) => layout.roads[name].points
const say = (...words) => console.log(...words)

const beside = (points, side, up, every = 9) => {
  const out = []
  let run = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(points.length - 1, i + 1)]
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
    run += i ? Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]) : every
    if (run < every && i < points.length - 1) continue
    run = 0
    out.push([points[i][0] - ((b[2] - a[2]) / long) * side, points[i][1] + up, points[i][2] + ((b[0] - a[0]) / long) * side])
  }
  return out
}
const row = road('row').slice(4, -4)

const PLANS = {
  moon: { room: 1.7, soft: 14, hold: [[214.9, 34.6, 31.5], [280.8, 73.5, 110.6]], points: [[243, 33, 4], [229, 34, 19], [214.9, 34.6, 31.5], [201, 35, 44], [192, 36, 62], [190, 38, 88], [201, 42, 114], [221, 50, 133], [244, 60, 140], [264, 68, 128], [280.8, 73.5, 110.6], [300, 80, 94], [321, 76, 80], [334, 64, 60], [331, 54, 32], [316, 47, 6], [299, 45, -20], [282, 45, -42], [262, 46, -54], [242, 45, -46], [232, 42, -24], [240, 37, -8]] },
  bridge: { room: 1.6, soft: 10, points: [[254, 34, -36], [260, 33, -8], [266, 34, 22], [275, 37, 48], [283, 42, 70], [294, 50, 84], [306, 54, 80], [308, 50, 62], [301, 43, 42], [292, 38, 18], [284, 35, -10], [275, 36, -36], [264, 37, -48]] },
  pair: { room: 2, soft: 0, points: Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8 + 0.2).map((a) => [195 + Math.cos(a) * 9, 22.4 + Math.sin(a * 2) * 0.8, 49 + Math.sin(a) * 9 + Math.sign(Math.sin(a)) * 11]) },
  learner: { room: 1.2, soft: 6, points: [[206, 21, 13], [218, 22, 18], [231, 24, 18], [240, 24, 8], [240, 25, -6], [231, 27, -17], [222, 29, -26], [213, 30, -24], [210, 28, -12], [203, 25, -2]] },
  tag: { room: 1.1, soft: 3, points: [[248, 29, -84], [256, 30, -88], [265, 31, -86], [271, 31, -79], [270, 30, -69], [263, 29, -64], [254, 28.5, -65], [248, 28.5, -73]] },
  out: { room: 1.5, soft: 8, points: [...beside(row, 2.2, 11), [303, 35, 6], [292, 34, 13], [272, 33, 10], [248, 32, 3], [226, 31, 5], [213, 30, 10]] },
  home: { room: 1.5, soft: 8, points: [...beside(row, -2.4, 15).reverse(), [204, 34, 12], [216, 34, 19], [234, 34, 15], [256, 35, 9], [280, 36, 12], [298, 37, 11]] },
  owlA: { room: 1.3, soft: 10, points: [[262, 58, -20], [236, 52, 4], [219, 46, 34], [201, 44, 58], [196, 46, 92], [214, 54, 126], [243, 66, 146], [264, 74, 132], [275.5, 70, 104], [270, 68, 76], [276, 62, 40], [274, 58, 6]] },
  owlB: { room: 1.3, soft: 10, points: [[300, 66, 52], [281, 62, 32], [262, 57, 24], [240, 50, 22], [221.5, 41, 27], [206, 38, 36], [190, 40, 40], [177, 44, 26], [182, 50, 6], [204, 52, -16], [236, 54, -34], [270, 56, -30], [298, 62, 6]] }
}

const blocked = (route, room) => {
  const bad = []
  const p = [0, 0, 0]
  const n = Math.ceil(route.length / 1.2)
  for (let i = 0; i < n; i++) {
    route.at((route.length * i) / n, p)
    if (!free(p[0], p[1], p[2], room) || inside(woods, p[0], p[2])) bad.push([...p])
  }
  return bad
}
const even = (points, gap) => {
  const route = new Route(points, true, 1)
  const n = Math.max(8, Math.round(route.length / gap))
  return Array.from({ length: n }, (_, i) => route.at((route.length * i) / n, [0, 0, 0]))
}
const relax = (name, { points, room, soft, hold = [] }) => {
  let list = even(points, Math.min(9, new Route(points, true, 1).length / 12))
  const n = list.length
  const pins = hold.map((spot) => [spot, list.reduce((best, q, i) => (Math.hypot(...q.map((v, k) => v - spot[k])) < Math.hypot(...list[best].map((v, k) => v - spot[k])) ? i : best), 0)])
  for (let round = 0; round < 400; round++) {
    if (round < soft) list = list.map((q, i) => q.map((v, k) => v + 0.5 * ((list[(i + n - 1) % n][k] + list[(i + 1) % n][k]) / 2 - v)))
    for (const [spot, i] of pins) list[i] = [...spot]
    for (let pass = 0; pass < 6; pass++) for (let i = 0; i < n; i++) for (const j of [(i + 1) % n, (i + n - 1) % n]) {
      const run = Math.hypot(list[j][0] - list[i][0], list[j][2] - list[i][2]) * 0.44
      if (list[i][1] < list[j][1] - run) list[i][1] = list[j][1] - run
    }
    const route = new Route(list, true, 2)
    if (round < soft) continue
    const bad = blocked(route, room)
    if (!bad.length) return { list, route, round }
    const lift = new Set()
    for (const p of bad) lift.add(list.reduce((best, q, i) => (Math.hypot(q[0] - p[0], q[2] - p[2]) < Math.hypot(list[best][0] - p[0], list[best][2] - p[2]) ? i : best), 0))
    for (const i of lift) list[i][1] += 0.5
  }
  throw new Error(`${name}: sem caminho livre perto de ${blocked(new Route(list, true, 2), room)[0].map(Math.round)}`)
}

const round2 = (v) => Math.round(v * 100) / 100
const ways = {}
for (const [name, plan] of Object.entries(PLANS)) {
  const { list, route, round } = relax(name, plan)
  const p = [0, 0, 0]
  const q = [0, 0, 0]
  let steep = 0
  let least = Infinity
  let low = Infinity
  for (let s = 0; s < route.length; s += 2) {
    route.at(s, p)
    route.at(s + 2, q)
    steep = Math.max(steep, Math.abs(q[1] - p[1]) / Math.hypot(q[0] - p[0], q[2] - p[2]))
    const a = Math.atan2(q[0] - p[0], q[2] - p[2])
    route.at(s + 4, p)
    const b = Math.atan2(p[0] - q[0], p[2] - q[2])
    least = Math.min(least, 2 / Math.max(1e-3, Math.abs(wrapAngle(b - a))))
    low = Math.min(low, q[1] - floor(q[0], q[2]))
  }
  ways[name] = { room: plan.room, points: list.map((spot) => spot.map(round2)) }
  say(name.padEnd(8), 'metros', route.length.toFixed(0), 'subiu', round, 'rampa', steep.toFixed(2), 'curva', least.toFixed(1), 'altura minima', low.toFixed(1), 'pontos', list.length)
}

const perches = pointsOf('perch').filter(({ kind }) => kind === 'owl').map(({ at, yaw, pack }) => ({ pack, at: at.map(round2), yaw: round2(yaw) }))
const dice = seeded(77)
const links = []
const STEP = [0, 10, -10, 20, -20].flatMap((swing) => [2.4, 4.6, 7.5, 12, 18].map((up) => [up, swing]))
const fits = (points) => {
  const route = new Route(points, false, 1.5)
  const p = [0, 0, 0]
  for (let s = 0; s < route.length; s += 0.8) {
    const room = Math.min(0.95, 0.12 + Math.min(s, route.length - s) * 0.3)
    route.at(s, p)
    if (!free(p[0], p[1], p[2], room, 31, 0.6) && Math.min(s, route.length - s) > 1.6) return false
  }
  return true
}
const TURNS = [0, 0.7, -0.7, 1.4, -1.4]
const exits = ([x, y, z], yaw) => TURNS.map((turn) => {
  const [s, c] = [Math.sin(yaw + turn), Math.cos(yaw + turn)]
  return [[x - s * 1.7, y + 1.5, z - c * 1.7], [x - s * 4.6, y + 3.1, z - c * 4.6]]
}).filter((pair) => fits([[x, y + 0.7, z], ...pair]))
const ends = perches.map((perch) => {
  const ahead = exits(perch.at, perch.yaw)
  const behind = exits(perch.at, perch.yaw + Math.PI)
  if (ahead.length > 1 || behind.length <= ahead.length) return ahead
  perch.yaw = round2(wrapAngle(perch.yaw + Math.PI))
  say('virado:', perch.pack, perch.at.join(','))
  return behind
})
const linked = (i, j) => links.some((l) => l[0] === i && l[1] === j)
const fly = (i, j) => {
  const a = perches[i].at
  const b = perches[j].at
  const away = Math.hypot(b[0] - a[0], b[2] - a[2])
  const heading = (from, to, list) => [...list].sort((u, v) => Math.hypot(u[1][0] - to[0], u[1][2] - to[2]) - Math.hypot(v[1][0] - to[0], v[1][2] - to[2])).slice(0, 2)
  for (const [out1, out2] of heading(a, b, ends[i])) for (const [in1, in2] of heading(b, a, ends[j])) for (const [up, swing] of STEP) {
    const high = Math.max(a[1], b[1]) + up + away * 0.04
    const wide = Math.hypot(in2[0] - out2[0], in2[2] - out2[2]) || 1
    const mid = (t) => [out2[0] + (in2[0] - out2[0]) * t - ((in2[2] - out2[2]) / wide) * swing, high, out2[2] + (in2[2] - out2[2]) * t + ((in2[0] - out2[0]) / wide) * swing]
    const points = [[a[0], a[1] + 0.7, a[2]], out1, out2, ...(away > 30 ? [mid(0.33), mid(0.67)] : [mid(0.5)]), in2, in1, [b[0], b[1] + 0.7, b[2]]]
    if (!fits(points)) continue
    links.push([i, j, ...points.slice(1, -1).flat().map((v) => Math.round(v * 10) / 10)])
    return true
  }
  return false
}
const reach = (i, least, most) => perches.map((b, j) => ({ j, away: Math.hypot(b.at[0] - perches[i].at[0], b.at[2] - perches[i].at[2]), luck: dice() })).filter(({ j, away }) => j !== i && away > least && away < most).sort((u, v) => u.luck * (30 + u.away) - v.luck * (30 + v.away))
for (let i = 0; i < perches.length; i++) {
  let kept = 0
  if (ends[i].length) for (const { j } of reach(i, 11, 130)) if (kept < 3 && ends[j].length && fly(i, j)) kept++
  if (!kept) say('sem voo:', i, perches[i].pack, perches[i].at.join(','), 'saidas', ends[i].length)
}
for (let j = 0; j < perches.length; j++) {
  if (!ends[j].length || links.filter((l) => l[1] === j).length > 1) continue
  let kept = 0
  for (const { j: i } of reach(j, 11, 130)) if (kept < 2 && ends[i].length && !linked(i, j) && fly(i, j)) kept++
}
const lonely = perches.map((_, i) => i).filter((i) => !links.some((l) => l[1] === i))
say('poleiros', perches.length, 'voos', links.length, 'aonde ninguem chega', lonely.length, lonely.map((i) => perches[i].at.map(Math.round).join(',')).join(' | '))
const rides = {}
for (const id of Object.keys(DRAFTS)) {
  const made = weaveRide(id, air, say)
  if (!made) {
    say(id, 'sem ponto de tapete no pacote')
    continue
  }
  const { course, list, round } = made
  if (made.bad?.length) throw new Error(`${id}: o tapete bate perto de ${made.bad[0].at.map(Math.round)} (${made.bad[0].kind})`)
  const { from, to } = DRAFTS[id]
  const blind = blinds(air, course)
  rides[id] = { from, to, points: list.map((p) => p.slice(0, 3).map(round2)), drops: drops(air, course), gates: course.gates.length ? [[course.at(course.gates[0], {}).x, course.at(course.gates[0], {}).z].map(round2)] : [] }
  say(id.padEnd(8), 'metros', course.length.toFixed(0), 'segundos', course.time.toFixed(1), 'subiu', round, 'pulos', JSON.stringify(rides[id].drops), 'camera tapada', (blind.bad.length * 0.1).toFixed(1), 's, corre', blind.turn.toFixed(0), 'm/s')
}
const out = { made: signature(), ways, perches: perches.map(({ pack, at, yaw }) => [pack, ...at, yaw]), links, docks: docks(), rides }
const text = JSON.stringify(out)
if (!process.argv.includes('--dry')) writeFileSync(new URL('../src/skies/ways.json', import.meta.url), text)
say('ways.json', (text.length / 1024).toFixed(1), 'KB', out.made)
