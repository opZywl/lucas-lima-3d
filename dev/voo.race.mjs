const { Route } = await import('../src/wings/sky/route.ts')
const { LAMPS, lampAt } = await import('../src/skies/brooms/arch.ts')

const HIGH = 3.4
const LOW = 2.2
const TALL = [[0, 0.5], [0.7, 0.45], [1.35, 0.2]]
const WIDE = 1.8
const BROAD = 4.2
const GRAND = 3
const LIFTS = [1.2, 0.8, 0.4]
const APART = 2.6
const GAP = 26
const FIRST = 24
const LAST = 24
const SIZE = 0.4
const HOME = [290.3, 31, 101.2]
const YARD = { x: [274, 322], z: [98, 126], step: 2, up: 2.5, room: 0.8, shy: [303.2, 104.2, 8.5] }
const TOPS = [6.2, 5.8, 5.4, 5, 4.6, 4.2, 3.8]
export const lampsOf = (gate) => Array.from({ length: LAMPS }, (_, i) => lampAt(gate, i))

const course = ({ roads }) => {
  const pick = (name, from, to, every = 4) => {
    const { points } = roads[name]
    const step = Math.sign(to - from) * every
    const out = []
    for (let i = from; step > 0 ? i <= to : i >= to; i += step) out.push([...points[i]])
    return out
  }
  const main = (off, ...xs) => xs.map((x) => {
    const [ax, ay, az] = roads.east.points.reduce((best, p) => (Math.abs(p[2]) < 60 && Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))
    return [ax, ay, az + off]
  })
  return [
    ...main(0, 199, 206, 214, 222, 230, 238),
    ...main(1, 246, 254, 262, 270, 278),
    ...main(0.6, 286),
    [293.5, 21.7, 11.2],
    [298.3, 21.9, 8.2],
    [299.8, 22.1, 2.6],
    ...pick('row', 102, 8),
    [206, 17.1, -0.8],
    [208.3, 17.05, 4.6],
    [213.5, 17.3, 7.4],
    ...main(0, 220, 228, 236, 243),
    [249.2, 19.25, 10.2],
    [253.4, 19.5, 12.6],
    ...pick('castle', 4, 48),
    [290.4, 31, 101.5],
    [291.8, 31, 107],
    [294.6, 31, 112],
    [298.4, 31, 115.6],
    [302.2, 31, 117.2],
    [305.2, 31, 117.8]
  ]
}

const erode = (list, reach, best) => list.map((_, i) => list.slice(Math.max(0, i - reach), i + reach + 1).reduce((a, b) => best(a, b)))
const blur = (list, reach) => list.map((_, i) => {
  const near = list.slice(Math.max(0, i - reach), i + reach + 1)
  return near.reduce((sum, v) => sum + v, 0) / near.length
})
const calm = (list, reach) => blur(erode(list, reach, Math.min), reach)

export function race(air, others = [], say = () => {}) {
  const { layout, free } = air
  const ground = new Route(course(layout), false, 1)
  const n = Math.floor(ground.length)
  const p = [0, 0, 0]
  const a = [0, 0, 0]
  const b = [0, 0, 0]
  const spot = (s) => {
    ground.at(s, p)
    ground.at(s - 1.5, a)
    ground.at(s + 1.5, b)
    return { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(a[0] - b[0], a[2] - b[2]) }
  }
  const crowd = others.flatMap((route) => Array.from({ length: Math.ceil(route.length / 1.5) }, (_, i) => route.at(i * 1.5, [0, 0, 0])))
  const lonely = (x, y, z) => crowd.every(([cx, cy, cz]) => Math.hypot(cx - x, cy - y, cz - z) > APART)
  const stands = Array.from({ length: n + 1 }, (_, s) => spot(s))
  const open = ({ x, y, z, yaw }, up, side) => TALL.every(([more, room]) => free(x + Math.cos(yaw) * side, y + up + more, z - Math.sin(yaw) * side, room))
  const main = (s) => s < 96 || (s > 322 && s < 358)
  const tight = []
  const found = stands.map((at, s) => {
    for (let wide = main(s) ? BROAD : WIDE; wide > 0.3; wide -= 0.3) {
      const sides = [-wide, -wide / 2, 0, wide / 2, wide]
      let spare = null
      for (let up = HIGH; up >= (wide > WIDE + 1e-6 ? GRAND : LOW) - 1e-6; up -= 0.2) {
        if (!sides.every((side) => open(at, up, side))) continue
        spare ??= [up, wide]
        if (sides.every((side) => lonely(at.x + Math.cos(at.yaw) * side, at.y + up + 0.7, at.z - Math.sin(at.yaw) * side))) return [up, wide]
      }
      if (spare && wide < WIDE + 1e-6) return spare
    }
    tight.push(s)
    return [LOW, 0.3]
  })
  if (tight.length) throw new Error(`corrida: sem lugar para as vassouras em ${tight.map((s) => `${s} (${stands[s].x.toFixed(0)}, ${stands[s].z.toFixed(0)})`).join(' | ')}`)
  const up = calm(found.map(([v]) => v), 5)
  const wide = calm(found.map(([, v]) => v), 4)
  const roof = calm(stands.map((at, s) => LIFTS.find((more) => [-1, 0, 1].every((side) => [0.4, more].every((lift) => open(at, up[s] + lift, side * wide[s])))) ?? 0), 4)
  const width = (s) => (main(s) ? 4.6 : 2.9)
  const gates = []
  for (let want = FIRST; ; want += GAP) {
    const end = n - LAST
    const last = want > end - GAP * 0.55
    let best = null
    for (const off of last ? [0, 1, -1, 2, -2, 3, -3] : [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7]) {
      const s = Math.round(last ? end + off : want + off)
      const at = stands[s]
      for (const top of TOPS) for (const half of [width(s), width(s) - 0.4, width(s) - 0.8]) {
        const gate = { ...at, half, top }
        const shut = lampsOf(gate).filter(([x, y, z]) => !free(x, y, z, SIZE)).length
        const score = shut * 10 + Math.abs(off) * 0.4 + (TOPS[0] - top) + (width(s) - half)
        if (!best || score < best.score) best = { ...gate, s, shut, score }
      }
    }
    gates.push(best)
    if (last) break
  }
  const bad = gates.filter(({ shut }) => shut)
  if (bad.length) throw new Error(`corrida: portal dentro de parede em ${bad.map(({ s, shut }) => `${s} (${shut})`).join(' | ')}`)
  const meet = stands.filter((at, s) => !lonely(at.x, at.y + up[s] + 0.7, at.z)).length
  say('corrida', 'metros', n, 'portais', gates.length, 'altura', Math.min(...up).toFixed(1), 'a', Math.max(...up).toFixed(1), 'largura minima', Math.min(...wide).toFixed(1), 'cruza outros em', meet, 'metros')
  const yard = []
  for (let x = YARD.x[0]; x <= YARD.x[1]; x += YARD.step) for (let z = YARD.z[0]; z <= YARD.z[1]; z += YARD.step) {
    if (Math.hypot(x - YARD.shy[0], z - YARD.shy[1]) < YARD.shy[2]) continue
    if (TALL.every(([more]) => free(x, HOME[1] + YARD.up + more, z, YARD.room))) yard.push([x, z])
  }
  if (yard.length < 24) throw new Error(`corrida: so ${yard.length} lugares no patio da chegada`)
  say('patio', yard.length, 'lugares')
  const round = (v) => Math.round(v * 100) / 100
  return {
    points: stands.filter((_, s) => s % 3 === 0 || s === n).map(({ x, y, z }, i) => {
      const s = Math.min(n, i * 3)
      return [x, y, z, up[s], wide[s], roof[s]].map(round)
    }),
    gates: gates.map(({ s, x, y, z, yaw, half, top }) => [s, x, y, z, yaw, half, top].map(round)),
    yard: [HOME[1] + YARD.up, ...yard.flat()]
  }
}
