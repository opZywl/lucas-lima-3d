import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { shape } from '../src/blast/forms.ts'
import { GIRTH, laneGap, problemsOf, slopeAt } from '../src/blast/rules.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))

export const layout = read('shared/layout.json')

const heights = (() => {
  const raw = fs.readFileSync(path.join(root, 'public/assets/terrain/height.bin'))
  const bytes = raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw
  const n = layout.samples
  const count = n * n
  const codes = new Uint16Array(count)
  for (let i = 0; i < count; i++) codes[i] = bytes[i] | (bytes[i + count] << 8)
  const out = new Float32Array(count)
  const { min, max } = layout.height
  for (let z = 0; z < n; z++) {
    const row = z * n
    if (z) codes[row] = (codes[row] + codes[row - n]) & 0xffff
    for (let x = 1; x < n; x++) codes[row + x] = (codes[row + x] + codes[row + x - 1]) & 0xffff
    for (let x = 0; x < n; x++) out[row + x] = min + (codes[row + x] * (max - min)) / 65535
  }
  return out
})()

const height = (x, z) => {
  const n = layout.samples
  const px = x + layout.size / 2
  const pz = z + layout.size / 2
  if (px < 0 || pz < 0 || px >= n - 1 || pz >= n - 1) return layout.height.min
  const ix = Math.floor(px)
  const iz = Math.floor(pz)
  const fx = px - ix
  const fz = pz - iz
  const at = iz * n + ix
  return (heights[at] * (1 - fx) + heights[at + 1] * fx) * (1 - fz) + (heights[at + n] * (1 - fx) + heights[at + n + 1] * fx) * fz
}

const river = layout.river.filter(([, y]) => y > 0.05)
const wet = (x, z) => {
  if (height(x, z) < 0.7) return true
  const { lake } = layout
  if (Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz) < 1.06) return true
  return river.some(([rx, , rz, width]) => Math.hypot(x - rx, z - rz) < width + 3)
}

const yawOf = (q) => (q ? Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[0] * q[0])) : 0)

const blocks = []
const people = []
const spawns = [[0, 62], [0, -282], [20, 276], [-282, 8]]
const ids = read('public/assets/biomes/index.json')
for (const id of ids) {
  const data = read(`public/assets/biomes/${id}.json`)
  for (const c of data.colliders) {
    const at = c.at ?? [0, 0, 0]
    if (c.shape === 'cylinder' || c.shape === 'ball') {
      const tall = c.shape === 'ball' ? c.radius : c.height / 2
      blocks.push({ x: at[0], z: at[2], low: at[1] - tall, high: at[1] + tall, yaw: 0, halfX: c.radius, halfZ: c.radius, round: true })
    } else if (c.shape === 'box') {
      const q = c.quat ?? [0, 0, 0, 1]
      const lean = Math.abs(2 * (q[1] * q[2] - q[0] * q[3])) + Math.abs(2 * (q[0] * q[1] + q[2] * q[3]))
      const [a, b, d] = c.half
      const rise = b + lean * Math.max(a, d)
      blocks.push({ x: at[0], z: at[2], low: at[1] - rise, high: at[1] + rise, yaw: yawOf(q), halfX: a + lean * b, halfZ: d + lean * b, round: false })
    } else {
      const low = [Infinity, Infinity, Infinity]
      const high = [-Infinity, -Infinity, -Infinity]
      for (let i = 0; i < c.points.length; i++) {
        low[i % 3] = Math.min(low[i % 3], c.points[i] + at[i % 3])
        high[i % 3] = Math.max(high[i % 3], c.points[i] + at[i % 3])
      }
      const wide = Math.max(high[0] - low[0], high[2] - low[2])
      if (wide < 40) blocks.push({ x: (low[0] + high[0]) / 2, z: (low[2] + high[2]) / 2, low: low[1], high: high[1], yaw: 0, halfX: (high[0] - low[0]) / 2, halfZ: (high[2] - low[2]) / 2, round: false })
    }
  }
  for (const loose of data.loose ?? []) blocks.push({ x: loose.at[0], z: loose.at[2], low: loose.at[1] - 0.5, high: loose.at[1] + 2, yaw: 0, halfX: 1, halfZ: 1, round: true })
  for (const prop of data.props ?? []) blocks.push({ x: prop.at[0], z: prop.at[2], low: prop.at[1] - 0.5, high: prop.at[1] + 2, yaw: 0, halfX: 1.4, halfZ: 1.4, round: true })
  for (const spot of data.spots ?? []) people.push([spot.at[0], spot.at[2]])
  for (const point of data.points ?? []) if (point.name === 'animal' || point.name === 'spark') people.push([point.at[0], point.at[2]])
  for (const point of data.points ?? []) if (point.name === 'spawn') spawns.push([point.at[0], point.at[2]])
  for (const walk of data.walks ?? [])
    for (let i = 0; i < walk.path.length; i++) {
      const a = walk.path[i]
      const b = walk.path[i + 1] ?? (walk.loop ? walk.path[0] : a)
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)
      for (let k = 0; k <= steps; k++) people.push([a[0] + ((b[0] - a[0]) * k) / (steps || 1), a[1] + ((b[1] - a[1]) * k) / (steps || 1)])
    }
  for (const mover of data.movers ?? []) if (mover.path) for (const p of mover.path) people.push([p[0], p[p.length - 1]])
}
people.push([9, 46], [8.6, 43.4])
for (let k = -16; k <= 16; k += 2) people.push([k, 22.5 + (k * k) / 140])

const trunks = (() => {
  const info = read('public/assets/terrain/plants.json')
  const bytes = fs.readFileSync(path.join(root, 'public/assets/terrain/plants.bin'))
  const out = []
  let at = 0
  for (const [name, count] of info.species) {
    const thick = /^(fir|araucaria|leafy|birch|palm)/.test(name) ? 0.75 : /bush/.test(name) ? 0.35 : 0
    for (let i = 0; i < count; i++, at += 8) if (thick) out.push([(bytes.readUInt16LE(at) / 65535 - 0.5) * info.size, (bytes.readUInt16LE(at + 2) / 65535 - 0.5) * info.size, thick])
  }
  for (const id of ids) for (const [name, list] of Object.entries(read(`public/assets/biomes/${id}.json`).plants ?? {})) if (/fir|araucaria|leafy|birch|palm|ipe|tree|oak|pine/.test(name)) for (const p of list) out.push([p[0], p[2], 1])
  return out
})()

const lanes = Object.values(layout.roads).map(({ width, points }) => ({ width, points }))

const bucket = (list, x, z, reach) => list.filter((item) => Math.abs((item.x ?? item[0]) - x) < reach && Math.abs((item.z ?? item[1]) - z) < reach)

export const factsNear = (x, z) => ({
  height,
  wet,
  spawns,
  lanes: lanes.map(({ width, points }) => ({ width, points: near(points, x, z) })).filter(({ points }) => points.length > 1),
  blocks: blocks.filter((b) => Math.abs(b.x - x) < 45 + b.halfX && Math.abs(b.z - z) < 45 + b.halfZ),
  people: bucket(people, x, z, 45),
  trunks: bucket(trunks, x, z, 45)
})

const near = (points, x, z) => {
  let first = -1
  let last = -1
  points.forEach((p, i) => {
    if (Math.abs(p[0] - x) > 45 || Math.abs(p[2] - z) > 45) return
    if (first < 0) first = i
    last = i
  })
  return first < 0 ? [] : points.slice(Math.max(0, first - 1), last + 2)
}

const walkOf = (name) => {
  const { points, width } = layout.roads[name]
  const run = [0]
  for (let i = 1; i < points.length; i++) run.push(run[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]))
  const at = (s) => {
    let i = 1
    while (i < run.length - 1 && run[i] < s) i++
    const t = (s - run[i - 1]) / (run[i] - run[i - 1] || 1)
    const a = points[i - 1]
    const b = points[i]
    const length = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1
    return { x: a[0] + (b[0] - a[0]) * t, z: a[2] + (b[2] - a[2]) * t, dx: (b[0] - a[0]) / length, dz: (b[2] - a[2]) / length }
  }
  return { length: run[run.length - 1], width, at }
}

export const bendsOf = (name, reach = 14) => {
  const walk = walkOf(name)
  const found = []
  for (let s = 30; s < walk.length - 30; s += 4) {
    const a = walk.at(s - reach)
    const b = walk.at(s + reach)
    found.push({ s, turn: Math.asin(Math.max(-1, Math.min(1, a.dx * b.dz - a.dz * b.dx))) })
  }
  const out = []
  for (const bend of found.sort((p, q) => Math.abs(q.turn) - Math.abs(p.turn))) if (out.every((known) => Math.abs(known.s - bend.s) > 70)) out.push(bend)
  return out
}

const seats = []
const sets = []
const taken = []

const settle = (kind, list) => {
  const spots = list.map(({ x, z, up, yaw }) => ({ kind, x, y: 0, z, yaw, up }))
  const { rest } = GIRTH[kind]
  const ground = spots.filter((s) => s.up < 0.01)
  const floor = spots.length > 1 && spots.some((s) => s.up > 0.01) ? ground.reduce((sum, s) => sum + height(s.x, s.z), 0) / ground.length : null
  for (const s of spots) s.y = (floor ?? height(s.x, s.z)) + s.up + rest + 0.02
  return spots
}

const faults = (kind, spots, facts, piled) => {
  const found = new Set()
  for (const s of spots) {
    if (s.up < 0.01) for (const problem of problemsOf(s, facts)) found.add(problem)
    if (piled && s.up < 0.01 && slopeAt(s.x, s.z, height) > 0.1) found.add('tilted')
    if (taken.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 3.4)) found.add('crowded')
  }
  return [...found]
}

const lay = (kind, form, count, gap, x, z, yaw) => {
  const ahead = [-Math.sin(yaw), -Math.cos(yaw)]
  const side = [Math.cos(yaw), -Math.sin(yaw)]
  return shape(form, kind, count, gap).map((o) => ({ x: x + side[0] * o.side + ahead[0] * o.ahead, z: z + side[1] * o.side + ahead[1] * o.ahead, up: o.up, yaw: yaw + o.turn }))
}

const accept = (name, kind, spots) => {
  const set = sets.length
  sets.push(name)
  for (const s of spots) {
    const seat = { kind, x: +s.x.toFixed(2), y: +s.y.toFixed(3), z: +s.z.toFixed(2), yaw: +(((s.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toFixed(3), set }
    seats.push(seat)
    taken.push(seat)
  }
}

const place = ({ name, kind, form = 'single', count = 1, gap = 0, near: [x0, z0], yaw = 0, reach = 14, hug = null }) => {
  const facts = factsNear(x0, z0)
  let least = null
  for (let r = 0; r <= reach; r += 0.8)
    for (let k = 0; k < (r ? Math.ceil(r * 5) : 1); k++) {
      const a = (k / Math.ceil(r * 5 || 1)) * Math.PI * 2
      const x = x0 + Math.cos(a) * r
      const z = z0 + Math.sin(a) * r
      if (hug !== null) {
        const gapHere = laneGap(x, z, facts.lanes)
        if (gapHere < hug - 0.45 || gapHere > hug + 0.45) continue
      }
      const spots = settle(kind, lay(kind, form, count, gap, x, z, yaw))
      const wrong = faults(kind, spots, facts, spots.some((s) => s.up > 0.01))
      if (!wrong.length) {
        accept(name, kind, spots)
        return
      }
      if (!least || wrong.length < least.length) least = wrong
    }
  console.log(`sem lugar: ${name} (${least})`)
}

const curve = ({ name, road, bend, kind, count, step = 2.6, edge = 0.15, shift = 0 }) => {
  const walk = walkOf(road)
  const bends = bendsOf(road)
  const { s, turn } = bends[bend]
  const outer = turn > 0 ? 1 : -1
  let least = null
  for (let slide = 0; slide <= 60; slide += 2)
    for (const way of slide ? [1, -1] : [1])
      for (const side of [outer, -outer])
        for (const wide of [edge, edge + 0.6, edge + 1.2]) {
          const list = Array.from({ length: count }, (_, k) => {
            const p = walk.at(Math.max(4, Math.min(walk.length - 4, s + shift + slide * way + (k - (count - 1) / 2) * step)))
            const away = (walk.width / 2 + wide) * side
            return { x: p.x + p.dz * away, z: p.z - p.dx * away, up: 0, yaw: Math.atan2(-p.dx, -p.dz) + ((k * 0.618) % 1) * 0.6 }
          })
          const spots = settle(kind, list)
          const wrong = faults(kind, spots, factsNear(spots[0].x, spots[0].z), false)
          if (!wrong.length) {
            accept(name, kind, spots)
            return
          }
          if (!least || wrong.length < least.length) least = wrong
        }
  console.log(`sem lugar: ${name} (${least})`)
}

const ramps = ids.flatMap((id) => (read(`public/assets/biomes/${id}.json`).points ?? []).filter((p) => p.name === 'ramp'))
const beforeRamp = (index, kind, back = 7.5, side = 0) => {
  const ramp = ramps[index]
  const x = ramp.at[0] + Math.sin(ramp.yaw) * back + Math.cos(ramp.yaw) * side
  const z = ramp.at[2] + Math.cos(ramp.yaw) * back - Math.sin(ramp.yaw) * side
  place({ name: `ramp ${index}`, kind, near: [x, z], reach: 5, yaw: ramp.yaw })
}

const plan = () => {
  place({ name: 'plaza stairs', kind: 'crate', form: 'stairs', count: 3, near: [-62, 72], yaw: Math.PI / 4 })
  place({ name: 'plaza wall', kind: 'crate', form: 'wall', count: 4, gap: 2, near: [88, -34], yaw: 0.3 })
  place({ name: 'plaza row', kind: 'bomb', form: 'row', count: 4, gap: 1.3, near: [12, -100], yaw: 0, reach: 20 })
  place({ name: 'plaza keg a', kind: 'keg', near: [-98, 14] })
  place({ name: 'plaza keg b', kind: 'keg', near: [99, 13] })
  place({ name: 'plaza bomb a', kind: 'bomb', near: [26, 66] })
  place({ name: 'plaza bomb b', kind: 'bomb', near: [-34, 84] })
  place({ name: 'plaza bomb c', kind: 'bomb', near: [-52, -66] })
  place({ name: 'plaza bomb d', kind: 'bomb', near: [10, 104] })

  place({ name: 'village heap', kind: 'bauble', form: 'heap', count: 3, near: [26, -286], reach: 26 })
  place({ name: 'village row', kind: 'bauble', form: 'row', count: 4, gap: 1.2, near: [-12, -262], yaw: 0, reach: 22 })
  place({ name: 'village snowman a', kind: 'snowman', near: [-34, -290], reach: 20, yaw: 2.6 })
  place({ name: 'village snowman b', kind: 'snowman', near: [44, -326], reach: 24, yaw: 1.4 })
  place({ name: 'village snowman c', kind: 'snowman', near: [-50, -346], reach: 24, yaw: 0.6 })
  place({ name: 'village snowman d', kind: 'snowman', near: [14, -388], reach: 24, yaw: 0.1 })
  place({ name: 'village snowman e', kind: 'snowman', near: [-104, -340], reach: 24, yaw: 3 })

  place({ name: 'beach heap', kind: 'melon', form: 'heap', count: 3, near: [-30, 300], reach: 30 })
  place({ name: 'beach stairs', kind: 'keg', form: 'stairs', count: 3, near: [78, 290], yaw: 1.5, reach: 26 })
  place({ name: 'beach melon a', kind: 'melon', near: [44, 322], reach: 24 })
  place({ name: 'beach melon b', kind: 'melon', near: [-92, 300], reach: 24 })
  place({ name: 'beach melon c', kind: 'melon', near: [130, 300], reach: 24 })
  place({ name: 'lighthouse', kind: 'keg', near: [232, 318], reach: 16 })

  place({ name: 'highland kegs', kind: 'keg', form: 'stairs', count: 3, near: [-284, 44], yaw: 0.6, reach: 24 })
  place({ name: 'highland pile', kind: 'crate', form: 'pile', count: 2, near: [-346, 34], yaw: 0.2, reach: 26 })
  place({ name: 'highland bomb a', kind: 'bomb', near: [-282, -34], reach: 20 })
  place({ name: 'summit', kind: 'bomb', near: [-446, -101], reach: 14 })
  curve({ name: 'summit bend a', road: 'summit', bend: 0, kind: 'keg', count: 1, edge: 0.4 })
  curve({ name: 'summit bend b', road: 'summit', bend: 2, kind: 'bomb', count: 2, edge: 0.4 })

  curve({ name: 'east bend a', road: 'ring_e', bend: 0, kind: 'bomb', count: 4 })
  curve({ name: 'east bend b', road: 'ring_e', bend: 1, kind: 'crate', count: 4, step: 3 })
  curve({ name: 'east bend c', road: 'ring_e', bend: 3, kind: 'bomb', count: 3 })
  curve({ name: 'north west bend', road: 'ring_nw', bend: 0, kind: 'bauble', count: 4 })
  curve({ name: 'south west bend', road: 'ring_sw', bend: 0, kind: 'keg', count: 3, step: 3 })
  curve({ name: 'east road', road: 'east', bend: 0, kind: 'bomb', count: 2 })
  curve({ name: 'south road', road: 'south', bend: 0, kind: 'crate', count: 2, step: 3 })
  curve({ name: 'beach road', road: 'beach', bend: 0, kind: 'melon', count: 4 })
  ramps.forEach((ramp, index) => {
    if (ramp.length) beforeRamp(index, ramp.index % 2 ? 'keg' : 'bomb')
  })
}

const draw = async () => {
  const { default: sharp } = await import('sharp')
  const half = layout.size / 2
  const scale = 1.6
  const at = (x, z) => `${((x + half) * scale).toFixed(1)},${((z + half) * scale).toFixed(1)}`
  const tones = { bomb: '#7040ff', keg: '#ff2020', crate: '#ff9000', bauble: '#ff40c0', snowman: '#ffffff', melon: '#30e030' }
  const lines = lanes.map(({ width, points }) => `<polyline points="${points.map((p) => at(p[0], p[2])).join(' ')}" fill="none" stroke="#555" stroke-width="${width * scale}"/>`)
  const walls = blocks.map((b) => (b.round ? `<circle cx="${(b.x + half) * scale}" cy="${(b.z + half) * scale}" r="${b.halfX * scale}" fill="#a33" fill-opacity=".5"/>` : `<rect x="${(b.x + half - b.halfX) * scale}" y="${(b.z + half - b.halfZ) * scale}" width="${b.halfX * 2 * scale}" height="${b.halfZ * 2 * scale}" fill="#a33" fill-opacity=".5" transform="rotate(${(-b.yaw * 180) / Math.PI} ${(b.x + half) * scale} ${(b.z + half) * scale})"/>`))
  const dots = seats.map((s) => `<circle cx="${(s.x + half) * scale}" cy="${(s.z + half) * scale}" r="4" fill="${tones[s.kind]}" stroke="#000"/>`)
  const names = sets.map((name, k) => {
    const s = seats.find((seat) => seat.set === k)
    return `<text x="${(s.x + half) * scale + 7}" y="${(s.z + half) * scale + 4}" font-size="13" fill="#000" font-family="Arial">${name}</text>`
  })
  const side = Math.round(layout.size * scale)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">${lines.join('')}${walls.join('')}${dots.join('')}${names.join('')}</svg>`
  fs.mkdirSync(path.join(root, 'notes/bombas'), { recursive: true })
  await sharp(path.join(root, 'public/assets/terrain/map.webp')).resize(side, side, { fit: 'fill' }).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 80 }).toFile(path.join(root, 'notes/bombas/mapa.jpg'))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  plan()
  const count = {}
  for (const seat of seats) count[seat.kind] = (count[seat.kind] ?? 0) + 1
  fs.writeFileSync(path.join(root, 'shared/blast.json'), `${JSON.stringify({ sets, seats: seats.map(({ kind, x, y, z, yaw, set }) => [kind, x, y, z, yaw, set]) })}\n`)
  console.log(seats.length, 'bombas em', sets.length, 'grupos', count)
  if (process.argv.includes('--map')) await draw()
}
