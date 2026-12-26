import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { runways } from '../src/physics/runway.ts'
import { describeShape, rotationOf } from '../src/physics/shapes.ts'
import { stampOf } from '../src/physics/solids.ts'
import { createIsland, layout, REGIONS } from './fisica.island.ts'

const write = process.argv.includes('--write')
const only = process.argv.slice(2).find((word) => !word.startsWith('--'))?.split(',') ?? REGIONS
const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root))
const CELL = 0.5
const SIDE = 2200
const HALF = (SIDE * CELL) / 2
const EDGE = 540
const LOW = 0.5
const HIGH = 1.25
const TALL = 8
const BITE = { stone: 3, wood: 2.4, metal: 2.4 }
const SMALL = 1.3
const ROOF = 0.15
const THIN = 0.25
const SKIN = 0.05
const ROUNDS = 4
const SOFT = /cloth|hedge|bulb|rope|leaf|leaves|canvas|grass|flower|glow|light|water|foam|glass|snow_fresh|sand|dirt|gravel|asphalt|turf|thatch|paper|flag|net|ivy|decal|road|floor|carpet|petal|ice/
const PASSABLE = /^(stake|pisca)$/
const PLAY = { goal: 7, pins: 9, ball: 2, key: 0.8, bounce: 0.6, spin: 0.6, chime: 0.6, spawn: 4, start: 4, parking: 3 }
const KINDS = [
  ['wood', /planks|wood|log|bark|roof/],
  ['metal', /metal|chrome|steel|paint/],
  ['stone', /./]
]
const SURFACES = ['stone', 'wood', 'metal']
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const LIMIT = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5126: 1 }

await MeshoptDecoder.ready
const { physics } = await createIsland({ loose: true, solids: false })
const { ground, world, dynamics, R } = physics
const all = () => {
  world.colliders.forEach((collider) => collider.setEnabled(true))
  world.step()
}
const UNTURNED = { x: 0, y: 0, z: 0, w: 1 }
const FIXED = ((0x0100 << 16) | 0x0002 | 0x0200) >>> 0
const touches = (x, y, z, ball) => world.intersectionWithShape({ x, y, z }, UNTURNED, ball, undefined, FIXED) !== null

const keyOf = (x, z) => Math.floor((x + HALF) / CELL) + Math.floor((z + HALF) / CELL) * SIDE
const xOf = (key) => ((key % SIDE) + 0.5) * CELL - HALF
const zOf = (key) => (Math.floor(key / SIDE) + 0.5) * CELL - HALF

const lanes = new Uint8Array(SIDE * SIDE)
for (const { points, width } of Object.values(layout.roads))
  for (const [x, , z] of points) {
    const reach = width / 2 - 0.4
    for (let dz = -reach; dz <= reach; dz += CELL) for (let dx = -reach; dx <= reach; dx += CELL) if (dx * dx + dz * dz <= reach * reach) lanes[keyOf(x + dx, z + dz)] = 1
  }

const data = new Map(REGIONS.map((region) => [region, JSON.parse(read(`public/assets/biomes/${region}.json`).toString())]))
const places = REGIONS.flatMap((region) => data.get(region).points.map((point) => ({ ...point, region })))
const sights = JSON.parse(read('shared/places.json').toString()).map(({ id, biome, x, z, r }) => ({ region: biome, name: `sight ${id}`, at: [x, 0, z], radius: r }))
const played = runways(
  places.filter(({ name }) => name === 'ramp'),
  places.filter(({ name }) => name in PLAY).map(({ name, at, radius = 0 }) => [at[0], at[2], radius + PLAY[name]])
)

const glb = (region) => {
  const file = read(`public/assets/biomes/${region}.glb`)
  const size = file.readUInt32LE(12)
  const gltf = JSON.parse(file.subarray(20, 20 + size).toString())
  const bin = file.subarray(28 + size)
  const views = new Map()
  const view = (index) => {
    if (views.has(index)) return views.get(index)
    const { byteOffset = 0, byteLength, byteStride, extensions } = gltf.bufferViews[index]
    const packed = extensions?.EXT_meshopt_compression
    const out = packed ? { bytes: new Uint8Array(packed.count * packed.byteStride), stride: packed.byteStride } : { bytes: new Uint8Array(bin.subarray(byteOffset, byteOffset + byteLength)), stride: byteStride }
    if (packed) MeshoptDecoder.decodeGltfBuffer(out.bytes, packed.count, packed.byteStride, new Uint8Array(bin.subarray(packed.byteOffset ?? 0, (packed.byteOffset ?? 0) + packed.byteLength)), packed.mode, packed.filter)
    views.set(index, out)
    return out
  }
  const accessor = (index) => {
    const { bufferView, componentType, type, count, normalized, byteOffset = 0 } = gltf.accessors[index]
    const { bytes, stride } = view(bufferView)
    const Type = TYPES[componentType]
    const size = Type.BYTES_PER_ELEMENT
    const step = (stride ?? (type === 'SCALAR' ? 1 : 3) * size) / size
    const values = new Type(bytes.buffer, bytes.byteOffset + byteOffset, Math.floor((bytes.byteLength - byteOffset) / size))
    const unit = normalized ? LIMIT[componentType] : 1
    return { count, get: (i, k) => values[i * step + k] / unit }
  }
  return { gltf, accessor }
}

let room = 3e5
let corners = new Float32Array(room * 9)
let tags = new Uint16Array(room)
let count = 0
const labels = []
const keep = (a, tag) => {
  if (count === room) {
    room *= 2
    const more = new Float32Array(room * 9)
    more.set(corners)
    corners = more
    const tagged = new Uint16Array(room)
    tagged.set(tags)
    tags = tagged
  }
  corners.set(a, count * 9)
  tags[count++] = tag
}
const triangle = new Float64Array(9)
for (const region of only) {
  const { gltf, accessor } = glb(region)
  const { bodies = {}, movers = [], instances } = data.get(region)
  const skip = new Set([...Object.keys(bodies), ...movers.flatMap(({ protos }) => protos ?? [])])
  for (const node of gltf.nodes) {
    const [kind, name, own = ''] = node.name?.split('/') ?? []
    if (node.mesh === undefined || (kind !== 'static' && kind !== 'proto') || SOFT.test(own) || (kind === 'proto' && (skip.has(name) || PASSABLE.test(name)))) continue
    const stands = kind === 'proto' ? (instances[name] ?? []) : [[0, 0, 0, 0, 1]]
    if (!stands.length) continue
    const tag = labels.push({ region, name: kind === 'proto' ? name : 'static', material: own, surface: KINDS.find(([, match]) => match.test(own))[0] }) - 1
    for (const primitive of gltf.meshes[node.mesh].primitives) {
      const position = accessor(primitive.attributes.POSITION)
      const index = accessor(primitive.indices)
      const points = new Float32Array(position.count * 3)
      for (let i = 0; i < position.count; i++) for (let k = 0; k < 3; k++) points[i * 3 + k] = position.get(i, k) * (node.scale?.[k] ?? 1) + (node.translation?.[k] ?? 0)
      for (const [x0, y0, z0, yaw = 0, size = 1] of stands) {
        const c = Math.cos(yaw) * size
        const s = Math.sin(yaw) * size
        for (let i = 0; i < index.count; i += 3) {
          for (let k = 0; k < 3; k++) {
            const at = index.get(i + k, 0) * 3
            triangle[k * 3] = x0 + points[at] * c + points[at + 2] * s
            triangle[k * 3 + 1] = y0 + points[at + 1] * size
            triangle[k * 3 + 2] = z0 - points[at] * s + points[at + 2] * c
          }
          const floor = ground.height(triangle[0], triangle[2])
          const low = Math.min(triangle[1], triangle[4], triangle[7])
          const high = Math.max(triangle[1], triangle[4], triangle[7])
          if (high < floor - 4 || low > floor + TALL + 2) continue
          keep(triangle, tag)
        }
      }
    }
  }
}
console.log(`${count} hard triangles near the ground in ${only.join(', ')}`)

const sample = (each) => {
  for (let i = 0; i < count; i++) {
    const a = i * 9
    const ux = corners[a + 3] - corners[a], uy = corners[a + 4] - corners[a + 1], uz = corners[a + 5] - corners[a + 2]
    const vx = corners[a + 6] - corners[a], vy = corners[a + 7] - corners[a + 1], vz = corners[a + 8] - corners[a + 2]
    const long = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz))
    const n = Math.min(300, Math.max(1, Math.ceil(long / 0.25)))
    for (let j = 0; j <= n; j++)
      for (let k = 0; k <= n - j; k++) {
        const x = corners[a] + (ux * j + vx * k) / n
        const z = corners[a + 2] + (uz * j + vz * k) / n
        if (Math.abs(x) < EDGE && Math.abs(z) < EDGE) each(x, corners[a + 1] + (uy * j + vy * k) / n, z, i)
      }
  }
}
const seen = new Set()
const kindAt = new Map()
sample((x, y, z, i) => {
  const over = y - ground.height(x, z)
  if (over < LOW || over > HIGH) return
  const key = keyOf(x, z)
  seen.add(key)
  if (!kindAt.has(key)) kindAt.set(key, tags[i])
})

const flood = () => {
  const wide = new R.Ball(0.8)
  const reached = new Uint8Array(SIDE * SIDE)
  const open = []
  for (const { points } of Object.values(layout.roads))
    for (const [x, , z] of points) {
      const key = keyOf(x, z)
      if (!reached[key]) (reached[key] = 1), open.push(key)
    }
  let free = open.length
  while (open.length) {
    const key = open.pop()
    const x = xOf(key)
    const z = zOf(key)
    const floor = ground.height(x, z)
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = key + dx + dz * SIDE
      if (reached[next]) continue
      const nx = x + dx * CELL
      const nz = z + dz * CELL
      if (Math.abs(nx) > EDGE || Math.abs(nz) > EDGE) continue
      const there = ground.height(nx, nz)
      if (there - floor > 0.55 || ground.water(nx, nz) > there + 1.2) continue
      reached[next] = 2
      if (touches(nx, there + 1.15, nz, wide)) continue
      reached[next] = 1
      free++
      open.push(next)
    }
  }
  return { reached, free }
}

const slim = new R.Ball(0.45)
const hollow = () => {
  const { reached, free } = flood()
  const out = new Set()
  const laned = new Set()
  let kept = 0
  for (const key of seen) {
    if (reached[key] !== 1) continue
    const x = xOf(key)
    const z = zOf(key)
    const floor = ground.height(x, z)
    if (ground.water(x, z) > floor + 1.2 || touches(x, floor + 0.85, z, slim)) continue
    if (lanes[key]) laned.add(key)
    else if (played(x, z, 0.5)) kept++
    else out.add(key)
  }
  return { cells: out, free, laned, kept, reached }
}

const DIRECTIONS = []
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) if (Math.abs(x) + Math.abs(y) + Math.abs(z) !== 2 || y === 0) DIRECTIONS.push([x, y, z].map((v) => v / Math.hypot(x, y, z)))

const wrap = (points) => {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  let mx = 0
  let mz = 0
  for (const p of points) {
    for (let k = 0; k < 3; k++) (low[k] = Math.min(low[k], p[k])), (high[k] = Math.max(high[k], p[k]))
    mx += p[0] / points.length
    mz += p[2] / points.length
  }
  let xx = 0
  let xz = 0
  let zz = 0
  for (const [x, , z] of points) (xx += (x - mx) ** 2), (xz += (x - mx) * (z - mz)), (zz += (z - mz) ** 2)
  const turn = Math.atan2(2 * xz, xx - zz) / 2
  const [ax, az] = [Math.cos(turn), Math.sin(turn)]
  const span = [Infinity, -Infinity, Infinity, -Infinity]
  for (const [x, , z] of points) {
    const along = x * ax + z * az
    const across = z * ax - x * az
    span[0] = Math.min(span[0], along)
    span[1] = Math.max(span[1], along)
    span[2] = Math.min(span[2], across)
    span[3] = Math.max(span[3], across)
  }
  const long = span[1] - span[0]
  const wide = span[3] - span[2]
  if (Math.max(long, wide) < THIN || high[1] - low[1] < 0.12) return null
  if (long < SMALL && wide < SMALL) {
    const along = (span[0] + span[1]) / 2
    const across = (span[2] + span[3]) / 2
    const at = [along * ax - across * az, (low[1] + high[1]) / 2, along * az + across * ax]
    const half = [Math.max(long / 2, SKIN), (high[1] - low[1]) / 2, Math.max(wide / 2, SKIN)]
    return { box: [...at.map((v) => Math.round(v * 100)), Math.round((-turn * 180) / Math.PI), ...half.map((v) => Math.round(v * 100))] }
  }
  const support = (cloud) => {
    const picked = new Map()
    for (const [dx, dy, dz] of DIRECTIONS) {
      const vx = dx * ax - dz * az
      const vz = dx * az + dz * ax
      let best = -Infinity
      let most = null
      for (const p of cloud) {
        const reach = p[0] * vx + p[1] * dy + p[2] * vz
        if (reach > best) (best = reach), (most = p)
      }
      const point = most.slice(0, 3).map((v) => Math.round(v * 100))
      picked.set(point.join(), point)
    }
    return [...picked.values()]
  }
  const fat = support(points).flatMap((p) => [0, 1, 2].flatMap((k) => [-SKIN, SKIN].map((by) => p.map((v, axis) => v / 100 + (axis === k ? by : 0)))))
  const hull = support(fat)
  return thickness(hull) > 3 ? { hull } : null
}

const unfold = ({ box, hull }) => (box ? { shape: 'box', at: box.slice(0, 3).map((v) => v / 100), yaw: (box[3] * Math.PI) / 180, half: box.slice(4).map((v) => v / 100) } : { shape: 'hull', points: hull.flat().map((v) => v / 100) })

const thickness = (points) => {
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const size = (a) => Math.hypot(...a)
  const farthest = (measure) => points.reduce((best, p) => (measure(p) > measure(best) ? p : best))
  const a = points[0]
  const b = farthest((p) => size(minus(p, a)))
  const line = minus(b, a)
  const c = farthest((p) => size(cross(minus(p, a), line)))
  const plane = cross(minus(c, a), line)
  const length = size(plane) || 1
  const away = (p) => Math.abs(minus(p, a).reduce((sum, v, k) => sum + v * plane[k], 0)) / length
  return away(farthest(away))
}

const blast = JSON.parse(read('shared/blast.json').toString())
const guarded = [...dynamics.bodies.map((body) => body.translation()).map(({ x, y, z }) => [x, y, z, 0.35]), ...blast.seats.map(([, x, y, z]) => [x, y, z, 0.5])].filter((place) => place.every(Number.isFinite))

const tell = (cells) => {
  const found = new Map()
  sample((x, y, z, i) => {
    const key = keyOf(x, z)
    const over = y - ground.height(x, z)
    if (!cells.has(key) || over < LOW || over > HIGH) return
    const { region, name, material } = labels[tags[i]]
    const label = `${region}/${name}/${material} near ${Math.round(x / 12) * 12},${Math.round(z / 12) * 12}`
    if (!found.has(label)) found.set(label, new Set())
    found.get(label).add(key)
  })
  for (const [label, keys] of [...found].sort((a, b) => b[1].size - a[1].size).slice(0, 40)) console.log(`   ${keys.size} cells ${label}`)
}

const near = (reached, { at: [x, , z], radius = 0 }) => {
  const reach = Math.max(radius, 3)
  for (let dz = -reach; dz <= reach; dz += CELL) for (let dx = -reach; dx <= reach; dx += CELL) if (dx * dx + dz * dz <= reach * reach && reached[keyOf(x + dx, z + dz)] === 1) return true
  return false
}

const built = []
let first = null
let dropped = 0
for (let round = 0; round < ROUNDS; round++) {
  all()
  const { cells, free, laned, kept, reached } = hollow()
  first ??= reached
  console.log(`round ${round}: a car reaches ${((free * CELL * CELL) / 1e4).toFixed(1)} ha, ${(cells.size * CELL * CELL).toFixed(0)} m2 of it look solid and are not, ${laned.size} cells over road lanes, ${kept} in places of play`)
  if (cells.size < 12 || round === ROUNDS - 1) {
    if (process.argv.includes('--lanes')) tell(laned)
    const lost = [...places, ...sights].filter((place) => near(first, place) && !near(reached, place))
    console.log(lost.length ? `no longer in reach: ${lost.map(({ region, name, at }) => `${region} ${name} ${at.map((v) => v.toFixed(0))}`).join(' | ')}` : `all ${[...places, ...sights].filter((place) => near(first, place)).length} points a car could reach are still in reach`)
    break
  }
  const groups = new Map()
  const left = new Set(cells)
  let clusters = 0
  while (left.size) {
    const [first] = left
    left.delete(first)
    const open = [first]
    const mine = [first]
    while (open.length) {
      const key = open.pop()
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const next = key + dx + dz * SIDE
          if (!left.delete(next)) continue
          open.push(next)
          mine.push(next)
        }
    }
    const xs = mine.map(xOf)
    const zs = mine.map(zOf)
    const x0 = Math.min(...xs) - CELL / 2
    const z0 = Math.min(...zs) - CELL / 2
    const bite = BITE[labels[kindAt.get(first)].surface]
    const nx = Math.max(1, Math.round((Math.max(...xs) + CELL / 2 - x0) / bite))
    const nz = Math.max(1, Math.round((Math.max(...zs) + CELL / 2 - z0) / bite))
    const wx = (Math.max(...xs) + CELL / 2 - x0) / nx
    const wz = (Math.max(...zs) + CELL / 2 - z0) / nz
    for (const key of mine) groups.set(key, `${clusters}/${Math.min(nx - 1, Math.floor((xOf(key) - x0) / wx))}/${Math.min(nz - 1, Math.floor((zOf(key) - z0) / wz))}`)
    clusters++
  }
  const chunks = new Map()
  const lids = new Map()
  const up = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })
  for (const key of groups.keys()) {
    up.origin = { x: xOf(key), y: ground.height(xOf(key), zOf(key)) + 0.9, z: zOf(key) }
    const hit = world.castRay(up, TALL, true, undefined, FIXED)
    lids.set(key, hit ? 0.9 + hit.timeOfImpact - ROOF : TALL)
  }
  sample((x, y, z, i) => {
    const key = keyOf(x, z)
    const group = groups.get(key)
    if (!group) return
    const over = y - ground.height(x, z)
    if (over < -0.5 || over > lids.get(key)) return
    const chunk = chunks.get(group) ?? { points: [], tags: new Map() }
    chunks.set(group, chunk)
    chunk.points.push([x, y, z, over])
    if (over >= LOW && over <= HIGH) chunk.tags.set(tags[i], (chunk.tags.get(tags[i]) ?? 0) + 1)
  })
  let made = 0
  for (const { points, tags: found } of chunks.values()) {
    points.sort((a, b) => a[3] - b[3])
    let top = points.findIndex((p) => p[3] >= LOW)
    while (top + 1 < points.length && points[top + 1][3] - points[top][3] < 0.7) top++
    let foot = points.findIndex((p) => p[3] >= LOW)
    while (foot > 0 && points[foot][3] - points[foot - 1][3] < 0.7) foot--
    const shape = wrap(points.slice(foot, top + 1))
    if (!shape) continue
    const { region, surface, name, material } = labels[[...found].sort((a, b) => b[1] - a[1])[0][0]]
    const spec = unfold(shape)
    const collider = world.createCollider(describeShape(R, spec).setTranslation(...(spec.at ?? [0, 0, 0])).setRotation(rotationOf(spec, { ...UNTURNED })))
    collider.setCollisionGroups(((0x0002 << 16) | 0xffff) >>> 0)
    const crowded = guarded.some(([x, y, z, r]) => {
      const near = collider.projectPoint({ x, y: y + r, z }, true)
      return near && (near.isInside || Math.hypot(near.point.x - x, near.point.y - y - r, near.point.z - z) < r * 0.8)
    })
    if (crowded) {
      world.removeCollider(collider, false)
      dropped++
      continue
    }
    built.push({ region, surface, shape, name, material })
    made++
  }
  console.log(`   ${clusters} places, ${made} hulls, ${dropped} dropped so far because loose things stand there`)
}
const tally = {}
const boxes = built.filter(({ shape }) => shape.box).length
console.log(`${built.length} shapes: ${boxes} boxes, ${built.length - boxes} hulls`)
for (const { region, surface } of built) tally[`${region} ${surface}`] = (tally[`${region} ${surface}`] ?? 0) + 1
console.log(Object.entries(tally).sort().map(([name, n]) => `${name} ${n}`).join(', '))
if (write) {
  const target = new URL('src/physics/solids.json', root)
  const packs = JSON.parse(readFileSync(target).toString())
  for (const region of only) {
    const rows = built.filter((one) => one.region === region).map(({ surface, shape: { box, hull } }) => [SURFACES.indexOf(surface), ...(box ?? [...hull[0], ...hull.slice(1).flatMap((p) => p.map((v, k) => v - hull[0][k]))])])
    packs[region] = { stamp: stampOf(data.get(region)), rows }
  }
  const text = `{\n${REGIONS.filter((region) => packs[region]).map((region) => `"${region}": {"stamp": ${packs[region].stamp}, "rows": [\n${packs[region].rows.map((row) => JSON.stringify(row)).join(',\n')}\n]}`).join(',\n')}\n}\n`
  writeFileSync(target, text)
  console.log(`src/physics/solids.json: ${REGIONS.map((region) => `${region} ${packs[region]?.rows.length ?? 0}`).join(', ')}, ${(text.length / 1024).toFixed(0)} KB`)
}
