import { readFileSync, writeFileSync } from 'node:fs'
import './santuario.hook.mjs'
import { readTrees } from './balao.ceiling.mjs'
const { LIFT } = await import('../src/shores/rules/exits.ts')
const { Climb } = await import('../src/shores/rules/climb.ts')
const { Flight, HOOK } = await import('../src/shores/rules/flight.ts')
const { CENTRE, MIDDLE, SPAN, inward, outward } = await import('../src/lair/plan.ts')
const { clearPeak } = await import('../src/lair/woods.ts')
const { openCrate } = await import('../src/sanctuary/crate.ts')

const root = new URL('../', import.meta.url)
const BALL = 10.1
const RADIUS = 4.45

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const near = (q, a, b, c) => {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(q, a)
  const d1 = dot(ab, ap), d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return a
  const bp = sub(q, b), d3 = dot(ab, bp), d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return b
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return a.map((v, k) => v + (ab[k] * d1) / (d1 - d3))
  const cp = sub(q, c), d5 = dot(ab, cp), d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return c
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return a.map((v, k) => v + (ac[k] * d2) / (d2 - d6))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return b.map((v, k) => v + ((c[k] - v) * (d4 - d3)) / (d4 - d3 + d5 - d6))
  const s = 1 / (va + vb + vc)
  return a.map((v, k) => v + ab[k] * vb * s + ac[k] * vc * s)
}

export const openRock = async () => {
  const raw = readFileSync(new URL('public/assets/lair/near.bin', root))
  const { meshes } = await openCrate(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), CENTRE)
  const faces = Object.values(meshes).flatMap(({ geometry, ranges }) => {
    const at = geometry.getAttribute('position')
    const list = geometry.getIndex().array
    const spot = (i) => [at.getX(i) * SPAN, at.getY(i) * SPAN + MIDDLE, at.getZ(i) * SPAN]
    return Array.from({ length: (ranges.open?.[1] ?? list.length) / 3 }, (_, i) => {
      const corners = [0, 1, 2].map((k) => spot(list[i * 3 + k]))
      return { corners, low: [0, 1, 2].map((k) => Math.min(...corners.map((c) => c[k]))), high: [0, 1, 2].map((k) => Math.max(...corners.map((c) => c[k]))) }
    })
  })
  const gap = (q) => {
    let least = Infinity
    for (const { corners, low, high } of faces) {
      if (low[0] - q[0] > least || q[0] - high[0] > least || low[1] - q[1] > least || q[1] - high[1] > least || low[2] - q[2] > least || q[2] - high[2] > least) continue
      const at = near(q, ...corners)
      least = Math.min(least, Math.hypot(q[0] - at[0], q[1] - at[1], q[2] - at[2]))
    }
    return least
  }
  const sees = (from, to) => {
    const way = sub(to, from)
    return !faces.some(({ corners: [a, b, c], low, high }) => {
      if ([0, 1, 2].some((k) => low[k] > Math.max(from[k], to[k]) || high[k] < Math.min(from[k], to[k]))) return false
      const [e, f] = [sub(b, a), sub(c, a)]
      const h = [way[1] * f[2] - way[2] * f[1], way[2] * f[0] - way[0] * f[2], way[0] * f[1] - way[1] * f[0]]
      const det = dot(e, h)
      if (Math.abs(det) < 1e-9) return false
      const s = sub(from, a)
      const u = dot(s, h) / det
      const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]]
      const v = dot(way, q) / det
      const t = dot(f, q) / det
      return u >= 0 && v >= 0 && u + v <= 1 && t > 1e-3 && t < 1
    })
  }
  return { gap, sees }
}

export const standing = (ground) => {
  const rows = readTrees().filter(({ x, z }) => x > 40 && x < 330 && z > -430 && z < -200)
  const placed = { arvore: Float32Array.from(rows.flatMap(({ x, z, tall }) => [x, ground.height(x, z), z, 0, tall, 1])) }
  clearPeak(placed, { arvore: { kind: 'tree', height: 1 } })
  const list = placed.arvore
  const wide = new Map(rows.map((tree) => [`${tree.x.toFixed(2)} ${tree.z.toFixed(2)}`, tree.wide]))
  return Array.from({ length: list.length / 6 }, (_, i) => {
    const [x, base, z, , tall] = list.subarray(i * 6, i * 6 + 5)
    return { x, z, base, tall, wide: wide.get(`${x.toFixed(2)} ${z.toFixed(2)}`) ?? 2.6 }
  })
}

export const openPath = async (ground) => {
  const route = new Climb(LIFT)
  const rock = await openRock()
  const trees = standing(ground)
  return {
    route,
    rock,
    trees,
    ride(up, { turnAt = Infinity, still = false, every = 12, each } = {}) {
      const from = route.at(up ? 0 : route.length, { x: 0, y: 0, z: 0 })
      const yaw = up ? LIFT.sea : LIFT.yaw
      const flight = new Flight(route, up, from, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, still)
      const at = { x: 0, y: 0, z: 0 }
      const turn = { x: 0, y: 0, z: 0, w: 1 }
      const least = { car: 99, ball: 99, floor: 99, wood: 99 }
      let last = null
      let fastest = 0
      let clock = 0
      while (flight.carry(1 / 60, at, turn)) {
        if (flight.time - HOOK > turnAt && !flight.turned) flight.back(null)
        const speed = last ? Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z) * 60 : 0
        fastest = Math.max(fastest, speed)
        last = { ...at }
        if (clock++ % every) continue
        const [u, v] = inward(at.x, at.z)
        const upX = 2 * (turn.x * turn.y - turn.z * turn.w)
        const upY = 1 - 2 * (turn.x * turn.x + turn.z * turn.z)
        const upZ = 2 * (turn.y * turn.z + turn.x * turn.w)
        const ball = [at.x + upX * BALL, at.y + upY * BALL, at.z + upZ * BALL]
        const [bu, bv] = inward(ball[0], ball[2])
        const now = {
          car: rock.gap([u, at.y + 1, v]) - 2.5,
          ball: rock.gap([bu, ball[1], bv]) - RADIUS,
          floor: at.y - ground.height(at.x, at.z),
          wood: Math.min(...trees.map((tree) => Math.max(Math.hypot(tree.x - ball[0], tree.z - ball[2]) - tree.wide - RADIUS, ball[1] - 5 - tree.base - tree.tall)))
        }
        const home = Math.min(Math.hypot(at.x - LIFT.pad[0], at.y - LIFT.pad[1], at.z - LIFT.pad[2]), Math.hypot(at.x - LIFT.base.pad[0], at.y - LIFT.base.pad[1], at.z - LIFT.base.pad[2]))
        if (home > 5) for (const key of Object.keys(least)) least[key] = Math.min(least[key], now[key])
        each?.({ time: flight.time, u, y: at.y, v, speed, turn, ball, now })
      }
      return { flight, least, fastest, last }
    }
  }
}

const FOOT = [-114.3, 144]
const DESIGN = [
  [FOOT[0], 36.46, FOOT[1]], [FOOT[0], 40, FOOT[1]], [FOOT[0], 46, FOOT[1]], [-108.5, 53, 142.6], [-96, 60, 138.5], [-79.5, 67, 130],
  [-63.5, 75.5, 117.5], [-51, 85, 101.5], [-41.5, 94.5, 84.5], [-33.5, 102.5, 68], [-26.5, 108.8, 54], [-19.5, 112, 43], [-11, 113, 40.5],
  [-1, 113, 43], [9, 112.5, 41.5], [17, 109.5, 43.5], [21.5, 103, 49.5], [21.2, 95.5, 52], [20.2, 89, 52], [20.2, 86, 52], [20.2, 84.3, 52]
]

export const write = () => {
  const file = new URL('src/shores/rules/exits.ts', root)
  const text = readFileSync(file, 'utf8')
  const rows = DESIGN.map(([u, y, v]) => { const [x, z] = outward(u, v); return `[${x.toFixed(2)}, ${y}, ${z.toFixed(2)}]` }).join(', ')
  const at = text.indexOf('export const LIFT')
  const head = text.slice(0, at)
  writeFileSync(file, head + text.slice(at).replace(/knots: \[.*\],\n/, `knots: [${rows}],\n`))
}

if (process.argv.includes('--write')) {
  write()
  process.exit(0)
}

if (process.argv[1]?.endsWith('lair.lift.mjs')) {
  const { createIsland } = await import('./fisica.island.ts')
  const { route, ride } = await openPath((await createIsland({ regions: [], solids: false })).ground)
  console.log('comprimento', route.length.toFixed(1), 'tempo', route.time)
  for (const up of [true, false]) {
    console.log(up ? 'SOBE' : 'DESCE')
    const { flight, least, fastest } = ride(up, {
      every: 30,
      each: ({ time, u, y, v, speed, turn, now }) => {
        const facing = (Math.atan2(2 * (turn.x * turn.z + turn.y * turn.w), 1 - 2 * (turn.x * turn.x + turn.y * turn.y)) * 180) / Math.PI
        console.log(time.toFixed(1).padStart(5), 'u', u.toFixed(1).padStart(6), 'y', y.toFixed(1).padStart(6), 'v', v.toFixed(1).padStart(6), 'vel', speed.toFixed(1).padStart(5), 'yaw', facing.toFixed(0).padStart(5), Object.entries(now).map(([key, value]) => `${key} ${value.toFixed(1)}`).join(' '))
      }
    })
    console.log('  menor folga', JSON.stringify(Object.fromEntries(Object.entries(least).map(([k, v]) => [k, +v.toFixed(1)]))), 'rapido', fastest.toFixed(0), 'total', flight.total.toFixed(1) + ' s', flight.state)
  }
  process.exit(0)
}
