import { writeFileSync } from 'node:fs'
import { createIsland, layout, REGIONS } from './fisica.island.ts'
import { regionOf, triangles } from './fisica.glb.mjs'
import { readTrees } from './balao.ceiling.mjs'

const HALF = 820
const WIDE = HALF * 2
const TALL = 128
const FAR = 68
const MOST = 120
const SIDE = 17
const STEP = 8
const FEET = [[1.65, -1.82], [-1.65, -1.82], [1, 1], [-1, 1]]
const PLAZA = {
  leste: [[0, -298], [12, -302], [22, -310], [29, -321], [44, -326], [62, -326]],
  oeste: [[0, -298], [-12, -302], [-22, -310], [-27, -321], [-44, -326], [-62, -326]],
  norte: [[-27, -321], [-27, -340], [-14, -355], [4, -357], [20, -350], [29, -336], [29, -321]],
  estacao: [[44, -326], [54, -340], [52, -356], [34, -352]]
}

const { ground } = await createIsland({ regions: [], solids: false })
const cells = WIDE * WIDE
const top = new Float32Array(cells)
const lofty = new Float32Array(cells)
const land = new Float32Array(cells)
const soft = new Uint8Array(cells)
const owner = new Uint8Array(cells).fill(255)
const full = new Uint32Array(cells * 4)
const moving = []
const rails = []
const at = (x, z) => {
  const a = Math.floor(x + HALF)
  const b = Math.floor(z + HALF)
  return a < 0 || b < 0 || a >= WIDE || b >= WIDE ? -1 : b * WIDE + a
}
const fill = (cell, y) => {
  if (y >= 0 && y < TALL) full[cell * 4 + (y >> 5)] |= 1 << (y & 31)
}
for (let b = 0; b < WIDE; b++) for (let a = 0; a < WIDE; a++) land[b * WIDE + a] = lofty[b * WIDE + a] = top[b * WIDE + a] = Math.max(0, ground.height(a + 0.5 - HALF, b + 0.5 - HALF))

REGIONS.forEach((region, index) => {
  const data = regionOf(region)
  triangles(region, data.instances ?? {}, (kind, name) => name, (c) => {
    const [ux, uy, uz, vx, vy, vz] = [c[3] - c[0], c[4] - c[1], c[5] - c[2], c[6] - c[0], c[7] - c[1], c[8] - c[2]]
    const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(vx - ux, vy - uy, vz - uz))
    const n = Math.min(80, Math.max(1, Math.ceil(long / 0.6)))
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const area = Math.hypot(nx, ny, nz) || 1e-6
    const broad = area / long > 0.4 && Math.abs(ny) / area > 0.3
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n
        const v = j / n
        const cell = at(c[0] + ux * u + vx * v, c[2] + uz * u + vz * v)
        if (cell < 0) continue
        const y = c[1] + uy * u + vy * v
        fill(cell, Math.floor(y))
        if (y > lofty[cell]) lofty[cell] = y
        if (broad && y > top[cell]) {
          top[cell] = y
          owner[cell] = index
        }
      }
  })
  for (const { name, at: spot, points } of data.movers ?? []) {
    const path = (points ?? [spot]).map((p) => (Array.isArray(p) ? p : p?.at)).filter(Array.isArray)
    if (name === 'trem') rails.push(path)
    else if (path.length) moving.push(path)
  }
})
for (const { x, z, tall, wide } of readTrees()) {
  const foot = ground.height(x, z)
  const r = Math.ceil(wide)
  for (let i = -r; i <= r; i++)
    for (let j = -r; j <= r; j++) {
      const cell = at(x + i, z + j)
      if (cell < 0) continue
      if (foot + tall > lofty[cell]) lofty[cell] = foot + tall
      if (foot + tall > top[cell]) {
        top[cell] = foot + tall
        soft[cell] = 1
      }
      const crown = tall * (1 - Math.hypot(i, j) / (wide + 0.8))
      for (let y = Math.floor(foot + tall * 0.2); y < foot + crown; y++) fill(cell, y)
    }
}

const high = (x, z) => {
  const cell = at(x, z)
  return cell < 0 ? 0 : top[cell]
}
const above = (x, z) => {
  const cell = at(x, z)
  return cell < 0 ? 0 : lofty[cell]
}
const loose = (x, z) => soft[at(x, z)] === 1
const near = (x, z, y) => {
  let most = -Infinity
  for (const [i, j] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
    const h = high(x + i, z + j)
    if (Math.abs(h - y) < Math.abs(most - y)) most = h
  }
  return most
}
const open = (ax, ay, az, bx, by, bz) => {
  const long = Math.hypot(bx - ax, by - ay, bz - az)
  const n = Math.ceil(long / 0.7)
  let shut = 0
  for (let k = 4; k < n - 3; k++) {
    const y = ay + ((by - ay) * k) / n
    const cell = at(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)
    if (cell < 0) continue
    if (land[cell] > y) return false
    if (y < TALL && full[cell * 4 + (Math.floor(y) >> 5)] & (1 << (Math.floor(y) & 31)) && ++shut > 1) return false
  }
  return true
}
const swept = (path, x, y, z, wide = path.length > 1 ? 9 : 3) =>
  path.some(([ax, ay, az], i) => {
    const [bx, by, bz] = path[(i + 1) % path.length]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    return Math.abs(ay + (by - ay) * t - y) < 7 && Math.hypot(ax + dx * t - x, az + dz * t - z) < wide
  })

const deck = (x, y, z) => {
  for (const path of rails)
    for (let i = 0; i < path.length; i++) {
      const [ax, ay, az] = path[i]
      const [bx, , bz] = path[(i + 1) % path.length]
      const dx = bx - ax
      const dz = bz - az
      const long = Math.hypot(dx, dz) || 1
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (long * long)))
      if (Math.abs(ay - y) < 2.5 && Math.hypot(ax + dx * t - x, az + dz * t - z) < 0.75) return [dx / long, dz / long]
    }
  return null
}

const routes = Object.entries(layout.roads).map(([name, { points }]) => [name, points])
for (const [name, points] of Object.entries(PLAZA)) {
  const list = []
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, az] = points[i]
    const [bx, bz] = points[i + 1]
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3)
    for (let k = 0; k < n; k++) list.push([ax + ((bx - ax) * k) / n, 0, az + ((bz - az) * k) / n])
  }
  routes.push([name, list.map(([x, , z]) => [x, ground.height(x, z), z])])
}
const lane = []
const ways = []
for (const [name, points] of routes) {
  let last = null
  for (const [x, y, z] of points) {
    if (last && Math.hypot(last[0] - x, last[2] - z) < 5) continue
    last = [x, y, z, name]
    lane.push(last)
  }
  for (const way of [1, -1]) {
    const list = way > 0 ? points : [...points].reverse()
    const frames = []
    let from = null
    list.forEach(([x, y, z], i) => {
      if (from && Math.hypot(from.x - x, from.z - z) < 5) return
      const a = list[Math.max(0, i - 2)]
      const b = list[Math.min(list.length - 1, i + 2)]
      const yaw = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]))
      const slope = (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[2] - a[2]) || 1)
      from = { x, y, z, yaw, slope, ex: x + Math.sin(yaw) * 6.5, ez: z + Math.cos(yaw) * 6.5, ey: y + 3.8 - slope * 4 }
      frames.push(from)
    })
    ways.push(frames)
  }
}
const street = new Uint8Array(cells)
for (const [x, , z] of lane) for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) if (i * i + j * j < 50 && at(x + i, z + j) >= 0) street[at(x + i, z + j)] = 1
const seaLane = []
for (let turn = 0; turn < 360; turn += 1.2) {
  const a = (turn * Math.PI) / 180
  for (const r of [440, 480, 520, 560]) {
    const x = Math.sin(a) * r
    const z = -Math.cos(a) * r
    if (!(z < -420 || x < -470) || high(x, z) > 0.5 || Math.hypot(x + 606, z + 40) < 95) continue
    seaLane.push([x, 0.6, z, 'mar'])
  }
}

const least = (x, z) => {
  let most = 9
  for (const [lx, , lz] of lane) most = Math.min(most, Math.hypot(lx - x, lz - z))
  return most
}
const known = new Map()
const watched = (x, y, z) => {
  const key = `${x},${z}`
  if (known.has(key)) return known.get(key)
  const posts = []
  for (const frames of ways) {
    let run = null
    const close = () => {
      if (run && run.sum >= 0.7) posts.push(run)
      run = null
    }
    frames.forEach((frame, i) => {
      const dx = x - frame.ex
      const dz = z - frame.ez
      const away = Math.hypot(dx, dz)
      if (away > FAR || away < 13) return
      const lean = Math.abs(((Math.atan2(-dx, -dz) - frame.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
      const rise = (y + 1.6 - frame.ey) / away - frame.slope
      if (lean > 0.6 || rise > 0.33 || rise < -0.3 || (lean < 0.13 && rise < -0.01)) return
      if (!open(frame.ex, frame.ey, frame.ez, x, y + 2, z)) return
      if (run && i - run.to > 2) close()
      run ??= { frames, from: i, to: i, sum: 0, list: [] }
      run.to = i
      const weight = 0.45 * Math.min(1.4, 34 / away) * (1 - (0.4 * lean) / 0.6)
      run.sum += weight
      run.list.push({ frame, weight, way: Math.atan2(dx, dz) })
    })
    close()
  }
  posts.sort((p, q) => q.sum - p.sum)
  known.set(key, posts)
  return posts
}

const found = []
const test = (x, z, from, sea, turn) => {
  const cell = at(x, z)
  if (cell < 0 || soft[cell]) return
  const y = top[cell]
  const rail = street[cell] === 1 && y > from[1] + 6 ? deck(x, y, z) : null
  if (street[cell] && !rail) return
  if (Math.hypot(x, z + 330) < 90 && y - land[cell] < 1.2) return
  const up = y - from[1]
  if (up < (sea ? 4 : 2.6) || up > (sea ? 30 : rail ? 20 : 17)) return
  const away = Math.hypot(x - from[0], z - from[2])
  const facing = Math.atan2(x - from[0], z - from[2]) + turn
  const yaw = Math.atan2(Math.sin(facing), Math.cos(facing))
  const s = Math.sin(yaw)
  const c = Math.cos(yaw)
  if (rail && Math.abs(rail[0] * s + rail[1] * c) > 0.3) return
  const feet = rail ? [-0.5, -0.5, 0, 0] : []
  let rough = 0
  for (const [out, along] of rail ? [] : FEET) {
    const fx = x + c * out + s * along
    const fz = z + c * along - s * out
    if (loose(fx, fz)) return
    const drop = y - near(fx, fz, y - (along < 0 ? 0.5 : -0.2))
    if (along < 0 ? drop < -0.6 || drop > 2.1 : drop < -1.6 || drop > 1.75) return
    feet.push(+(-drop).toFixed(2))
    rough += Math.abs(drop)
  }
  if (Math.abs(feet[0] - feet[1]) > 1.05 || Math.abs(feet[2] - feet[3]) > 1.05) return
  const tilt = Math.max(0, Math.min(0.8, (feet[2] + feet[3] - feet[0] - feet[1]) / 5.6))
  for (let i = -5; i <= 5; i++)
    for (let j = -6; j <= 5; j++) {
      const d = Math.hypot(i, j)
      if (d > (rail ? 4.2 : 5.6)) continue
      if (above(x + c * i + s * j, z + c * j - s * i) > y + Math.max(0, tilt * j) + (d < 2.4 ? 0.75 : j < 0 ? 0.6 : 1.4)) return
    }
  if (moving.some((path) => swept(path, x, y, z)) || (!rail && rails.some((path) => swept(path, x, y, z)))) return
  if (!open(from[0], from[1] + 2.6, from[2], x, y + 2, z)) return
  const views = []
  if (!sea)
    for (const { list } of watched(x, y, z))
      for (const { frame, weight, way } of list) {
        const face = Math.abs(((way - yaw + Math.PI * 5) % (Math.PI * 2)) - Math.PI)
        if (face < 1.9) views.push([frame, weight * Math.min(1, (2.2 - face) / 0.9)])
      }
  if (!sea && views.reduce((sum, [, w]) => sum + w, 0) < 0.7) return
  const hide = Math.min(high(x + s * 4.6, z + c * 4.6), high(x + s * 6.2, z + c * 6.2))
  const pour = y - hide
  const edge = y - high(x - s * 4, z - c * 4)
  const score = (rail ? 12 - 1.4 * least(x, z) : 0) + Math.min(5, pour) * 1.4 + Math.min(4, edge) * 1.2 - rough * 0.5 - Math.abs(away - (sea ? 34 : 24)) * 0.12 - Math.abs(up - (sea ? 11 : 6.5)) * 0.25
  found.push({ x, y, z, yaw, feet, pour, region: REGIONS[owner[cell]] ?? 'terra', sea, from, views, rail, score })
}
for (const [list, sea, reach] of [[lane, 0, 44], [seaLane, 1, 62]])
  for (const from of list)
    for (let r = sea ? 14 : 12; r <= reach; r += 1) {
      const n = Math.round((r * 6.283) / 1.4)
      for (let q = 0; q < n; q++) {
        const a = (q / n) * Math.PI * 2
        for (const turn of sea ? [0] : [0, 0.4, -0.4, 0.8, -0.8]) test(Math.floor(from[0] + Math.sin(a) * r) + 0.5, Math.floor(from[2] + Math.cos(a) * r) + 0.5, from, sea, turn)
      }
    }

const many = new Map()
const worth = ({ sea, views, score }) => {
  if (sea) return score * 0.45
  let fresh = 0
  for (const [frame, weight] of views) fresh += weight / (1 + (many.get(frame) ?? 0) * 1.5)
  return Math.min(7, fresh) * 1.2 + score * 0.3
}
const every = [...found]
for (const item of found) item.worth = worth(item)
found.sort((p, q) => q.worth - p.worth)
const list = []
while (found.length && list.length < MOST) {
  const item = found.shift()
  const gap = item.region === 'natal' ? 9 : 14
  if (list.some((other) => Math.hypot(other.x - item.x, other.z - item.z) < gap)) continue
  const now = worth(item)
  if (now < item.worth - 0.02) {
    item.worth = now
    let i = 0
    while (i < found.length && found[i].worth > now) i++
    found.splice(i, 0, item)
    if (i) continue
    found.shift()
  }
  if (now < 0.9) break
  list.push(item)
  for (const [frame] of item.views) many.set(frame, (many.get(frame) ?? 0) + 1)
}
const count = {}
for (const { region, sea } of list) count[`${region}${sea ? ' mar' : ''}`] = (count[`${region}${sea ? ' mar' : ''}`] ?? 0) + 1
const window = ({ x, y, z }) =>
  Array.from({ length: SIDE }, (_, j) => {
    let bits = 0
    for (let i = 0; i < SIDE; i++) {
      let seen = 0
      for (const [a, b] of [[0, 0], [2.4, 2.4], [-2.4, 2.4], [2.4, -2.4], [-2.4, -2.4]]) {
        const ex = x + (i - SIDE / 2 + 0.5) * STEP + a
        const ez = z + (j - SIDE / 2 + 0.5) * STEP + b
        const cell = at(ex, ez)
        if (cell >= 0 && open(ex, land[cell] + 3.7, ez, x, y + 2, z)) seen++
      }
      if (seen > 2) bits |= 1 << i
    }
    return bits
  })
const rows = list.map((item) => {
  const { x, y, z, yaw, feet, pour, rail } = item
  return [x, +y.toFixed(2), z, +yaw.toFixed(2), ...feet, +Math.max(0, Math.min(12, pour)).toFixed(1), rail ? 1 : 0, ...window(item)]
})
if (!process.argv.includes('--seco')) writeFileSync(new URL('../src/wings/data/ledges.json', import.meta.url), `[\n${rows.map((row) => `  ${JSON.stringify(row)}`).join(',\n')}\n]\n`)
console.log('candidatos', every.length, 'beiras', list.length, count, 'com esconderijo', list.filter(({ pour }) => pour > 2.4).length)
console.log(list.filter(({ region, z, x }) => region === 'natal' || (Math.abs(x) < 90 && z < -210 && z > -400)).map(({ x, y, z, yaw, from, pour, views, rail }) => { const best = [...views].sort((p, q) => q[1] - p[1])[0]; return `${rail ? 'TRILHO ' : ''}${x},${y.toFixed(1)},${z} olha ${((yaw * 180) / Math.PI).toFixed(0)} (${from[3]}) p${pour.toFixed(1)} vistas ${views.length} soma ${views.reduce((sum, [, w]) => sum + w, 0).toFixed(1)} melhor de ${best ? [best[0].x.toFixed(0), best[0].z.toFixed(0), ((best[0].yaw * 180) / Math.PI).toFixed(0)] : ''}` }).join('\n'))
const draw = process.argv.indexOf('--mapa')
if (draw > 0) {
  const { default: sharp } = await import('sharp')
  const [X0, Z0, W, H, K] = [-95, -405, 190, 190, 5]
  const buffer = Buffer.alloc(W * K * H * K * 3)
  const put = (px, py, color) => {
    if (px >= 0 && py >= 0 && px < W * K && py < H * K) color.forEach((v, k) => (buffer[(py * W * K + px) * 3 + k] = Math.max(0, Math.min(255, v))))
  }
  for (let py = 0; py < H * K; py++)
    for (let px = 0; px < W * K; px++) {
      const x = X0 + px / K
      const z = Z0 + py / K
      const base = land[at(x, z)]
      const up = high(x, z) - base
      const shade = 0.72 + 0.28 * Math.max(-1, Math.min(1, (high(x - 1, z) - high(x + 1, z) + high(x, z - 1) - high(x, z + 1)) * 0.3))
      const color = up < 0.6 ? [70 + (base - 25) * 4, 80 + (base - 25) * 4, 120 + (base - 25) * 3] : loose(x, z) ? [30, 110, 50] : [120 + up * 9, 70 + up * 6, 40 + up * 5]
      put(px, py, color.map((v) => v * shade))
    }
  const dot = (x, z, r, color) => {
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r) put(Math.round((x - X0) * K) + i, Math.round((z - Z0) * K) + j, color)
  }
  for (const [x, , z] of lane) dot(x, z, 2, [255, 255, 255])
  for (const path of moving) if (path.length > 40) for (const [x, , z] of path) dot(x, z, 1, [255, 60, 60])
  for (const { x, z } of every) dot(x, z, 1, [0, 255, 255])
  for (const { x, z, yaw } of list) {
    dot(x, z, 5, [255, 220, 0])
    for (let k = 0; k < 16; k++) dot(x - Math.sin(yaw) * k * 0.4, z - Math.cos(yaw) * k * 0.4, 1, [255, 220, 0])
  }
  await sharp(buffer, { raw: { width: W * K, height: H * K, channels: 3 } }).png().toFile(process.argv[draw + 1])
}
process.exit(0)
