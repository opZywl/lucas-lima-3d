import { readFileSync } from 'node:fs'
import { FLOOR, seatsOf } from '../src/blast/name.ts'
import { PAINTS } from '../src/core/palette.ts'
import { triangles } from './fisica.glb.mjs'

const root = new URL('../', import.meta.url)

const CELL = 16
const SIDE = 80
const EDGE = (CELL * SIDE) / 2
const SOIL = 2
const NEAR = 0.4
const FOV = 49
const LENS = Math.tan((FOV * Math.PI) / 360)
const BACK = 7.7
const EYE = 2.75
const AIM = 1.3
const BROW = 0.12
const UPWARD = 0.2
const CAR = [[1.15, 0.35, 2.1, 2.3], [0.8, 2.3, 1.3, 3.3]]
const RAFT = [[1.9, -0.2, 3, 0.75], ...CAR]
const FOLK = [0.28, 0, 0.24, 1.7]
const CLOSE = 9
const BUMP = 0.7
const LOW = 0.3
const FAR = 150
const STEEP = 0.8
const TINY = 0.7
const SHADE = [0.35, 0.86, 0.36]
const TINTS = { soil: '#8fc26a', tree: '#3f8f5a', bush: '#6fae4a', car: '#ffffff', sky: '#a8d8ff', sea: '#4aa8e0' }

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const plain = /^(asphalt|dirt|mud|cobble|sand|gravel|turf|floor_|snow_packed|planks_deck)/

const crown = (x, y, z, wide, tall, out) => {
  const middle = y + tall * 0.42
  for (let i = 0; i < 6; i++) {
    const [a, b] = [i, i + 1].map((n) => (n / 6) * Math.PI * 2)
    const [ax, az, bx, bz] = [x + Math.cos(a) * wide, z + Math.sin(a) * wide, x + Math.cos(b) * wide, z + Math.sin(b) * wide]
    out(ax, middle, az, bx, middle, bz, x, y + tall, z)
    out(ax, middle, az, bx, middle, bz, x, y + tall * 0.12, z)
  }
}

const block = (x, y, z, yaw, [wide, low, long, high], out) => {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  const at = (i, j, k) => [x + i * wide * c + k * long * s, y + (j ? high : low), z - i * wide * s + k * long * c]
  const face = (a, b, c, d) => (out(...a, ...b, ...c), out(...a, ...c, ...d))
  for (const k of [-1, 1]) face(at(-1, 0, k), at(1, 0, k), at(1, 1, k), at(-1, 1, k))
  for (const i of [-1, 1]) face(at(i, 0, -1), at(i, 0, 1), at(i, 1, 1), at(i, 1, -1))
  face(at(-1, 1, -1), at(1, 1, -1), at(1, 1, 1), at(-1, 1, 1))
}

const TOYS = { crate: [0.6, -0.6, 0.6, 0.6], keg: [0.5, -0.6, 0.5, 0.6], bomb: [0.6, -0.6, 0.6, 0.7], bauble: [0.6, -0.6, 0.6, 0.6], snowman: [0.8, -0.8, 0.8, 1.7], melon: [0.5, -0.4, 0.5, 0.5] }

const lettersOf = () => {
  const file = readFileSync(new URL('public/assets/blast/letters.glb', root))
  const { nodes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
  const sizes = new Map(nodes.map(({ name, extras }) => [name.replace('letter_', ''), extras]))
  return seatsOf((char) => sizes.get(char).wide).map(({ char, x, z, yaw }) => ({ x, z, yaw, parts: sizes.get(char).parts, tall: sizes.get(char).tall }))
}

const { river } = JSON.parse(readFileSync(new URL('shared/layout.json', root), 'utf8'))

export const toys = JSON.parse(readFileSync(new URL('shared/blast.json', root), 'utf8')).seats.map(([kind, x, y, z, yaw]) => ({ kind, x, y, z, yaw }))

export const createStage = ({ ground }, packs, green, { crowd = [], wide = 160, high = 90 } = {}) => {
  const tags = []
  const tagOf = (kind, name, hex) => tags.push({ kind, name, hex: rgb(hex) }) - 1
  let room = 3200000
  let raw = new Float32Array(room * 9)
  let owner = new Uint16Array(room)
  let count = 0
  const push = (tag) => (...t) => {
    if (count === room) {
      room = Math.ceil(room * 1.3)
      const [bigger, more] = [new Float32Array(room * 9), new Uint16Array(room)]
      bigger.set(raw)
      more.set(owner)
      raw = bigger
      owner = more
    }
    raw.set(t, count * 9)
    owner[count++] = tag
  }
  for (const [region, pack] of Object.entries(packs)) {
    const stands = Object.fromEntries(Object.entries(pack.instances).map(([name, rows]) => [name, [...rows]]))
    const more = (name, row) => (stands[name] ??= []).push(row)
    for (const { proto, at, yaw = 0, scale = 1 } of pack.loose ?? []) more(proto, [...at, yaw, scale])
    for (const { protos = [], at, yaw = 0 } of pack.movers ?? []) if (at && protos.length) more(protos[0], [...at, yaw, 1])
    const known = new Map()
    const takes = (kind, name, material) => {
      if (!known.has(material)) known.set(material, tagOf(plain.test(material) ? 'floor' : 'thing', `${region} ${material}`, PAINTS[material]?.[0] ?? '#b8a8c8'))
      return known.get(material)
    }
    triangles(region, stands, takes, (t, tag) => push(tag)(...t))
  }
  const props = push(tagOf('thing', 'prop', '#c98a4a'))
  for (const { kind, x, y, z, yaw } of toys) block(x, y, z, yaw, TOYS[kind], props)
  const folk = push(tagOf('thing', 'folk', '#ffcf5a'))
  for (const { x, y = ground.height(x, z), z } of crowd) block(x, y, z, 0, FOLK, folk)
  const name = push(tagOf('thing', 'letters', '#e2cdf6'))
  for (const { x, z, yaw, parts, tall } of lettersOf()) for (const { at: [ax, ay, az], half } of parts) {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
    block(x + ax * c + az * s, FLOOR + tall / 2 + ay, z - ax * s + az * c, yaw, [half[0], -half[1], half[2], half[1]], name)
  }
  const falls = push(tagOf('thing', 'falls', '#d6f4ff'))
  river.slice(1).forEach(([x1, y1, z1, w1], i) => {
    const [x0, y0, z0, w0] = river[i]
    const [dx, dz] = [x1 - x0, z1 - z0]
    const run = Math.hypot(dx, dz)
    if (y0 - y1 < run * STEEP) return
    const [ax, az] = [-dz / run, dx / run]
    falls(x0 - ax * w0, y0, z0 - az * w0, x0 + ax * w0, y0, z0 + az * w0, x1 + ax * w1, y1, z1 + az * w1)
    falls(x0 - ax * w0, y0, z0 - az * w0, x1 + ax * w1, y1, z1 + az * w1, x1 - ax * w1, y1, z1 - az * w1)
  })
  const soil = push(tagOf('floor', 'soil', TINTS.soil))
  for (let z = -EDGE; z < EDGE; z += SOIL) for (let x = -EDGE; x < EDGE; x += SOIL) {
    if (Math.abs(x) > 510 || Math.abs(z) > 510) continue
    const [a, b, c, d] = [ground.height(x, z), ground.height(x + SOIL, z), ground.height(x + SOIL, z + SOIL), ground.height(x, z + SOIL)]
    if (Math.max(a, b, c, d) < -1) continue
    soil(x, a, z, x + SOIL, b, z, x + SOIL, c, z + SOIL)
    soil(x, a, z, x + SOIL, c, z + SOIL, x, d, z + SOIL)
  }
  const leaves = { tree: push(tagOf('green', 'tree', TINTS.tree)), bush: push(tagOf('green', 'bush', TINTS.bush)) }
  for (const { x, z, base, kind, tall, wide: spread } of green) crown(x, base, z, spread * 0.9, tall, leaves[kind])

  const cellOf = (at) => {
    const i = Math.floor(((raw[at] + raw[at + 3] + raw[at + 6]) / 3 + EDGE) / CELL)
    const j = Math.floor(((raw[at + 2] + raw[at + 5] + raw[at + 8]) / 3 + EDGE) / CELL)
    return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i
  }
  const sizeOf = (at) => {
    let most = 0
    for (let k = 0; k < 3; k++) {
      const [p, q] = [at + k * 3, at + ((k + 1) % 3) * 3]
      most = Math.max(most, (raw[p] - raw[q]) ** 2 + (raw[p + 1] - raw[q + 1]) ** 2 + (raw[p + 2] - raw[q + 2]) ** 2)
    }
    return Math.sqrt(most)
  }
  const starts = new Uint32Array(SIDE * SIDE + 1)
  const cells = new Int32Array(count)
  const sizes = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    cells[i] = cellOf(i * 9)
    sizes[i] = sizeOf(i * 9)
    if (cells[i] >= 0) starts[cells[i] + 1]++
  }
  for (let i = 0; i < SIDE * SIDE; i++) starts[i + 1] += starts[i]
  const total = starts[SIDE * SIDE]
  const order = new Uint32Array(total)
  const next = starts.slice()
  for (let i = 0; i < count; i++) if (cells[i] >= 0) order[next[cells[i]]++] = i
  for (let i = 0; i < SIDE * SIDE; i++) if (starts[i + 1] - starts[i] > 1) order.subarray(starts[i], starts[i + 1]).sort((a, b) => sizes[b] - sizes[a])
  const points = new Float32Array(total * 9)
  const tag = new Uint16Array(total)
  const size = new Float32Array(total)
  order.forEach((i, to) => {
    points.set(raw.subarray(i * 9, i * 9 + 9), to * 9)
    tag[to] = owner[i]
    size[to] = sizes[i]
  })
  raw = owner = null
  const big = (from, to, least) => {
    while (from < to) {
      const middle = (from + to) >> 1
      if (size[middle] >= least) from = middle + 1
      else to = middle
    }
    return from
  }

  const mark = new Uint8Array(total)
  let level = false
  let marked = []
  let runs = []
  const each = (x, z, reach, visit) => {
    const [low, side] = [(v) => Math.max(0, Math.floor((v - reach + EDGE) / CELL)), (v) => Math.min(SIDE - 1, Math.floor((v + reach + EDGE) / CELL))]
    for (let j = low(z); j <= side(z); j++) for (let i = low(x); i <= side(x); i++) {
      const cell = j * SIDE + i
      if (starts[cell + 1] > starts[cell]) visit(starts[cell], starts[cell + 1], (i + 0.5) * CELL - EDGE, (j + 0.5) * CELL - EDGE)
    }
  }

  const choose = ({ look: [lx, lz], base, tall = 60, wide: spread, flat }) => {
    level = !!flat
    for (const i of marked) mark[i] = 0
    marked = []
    runs = []
    let top = 0
    const floor = base ?? Math.max(0, ground.height(lx, lz))
    each(lx, lz, spread / 2 + CELL, (from, to) => {
      for (let i = from; i < to; i++) {
        const { kind, name } = tags[tag[i]]
        if (kind === 'green' || name === 'soil' || (kind === 'floor' && !flat)) continue
        const at = i * 9
        const [x, y, z] = [0, 1, 2].map((k) => (points[at + k] + points[at + k + 3] + points[at + k + 6]) / 3)
        if (Math.hypot(x - lx, z - lz) > spread / 2 || y < floor + (flat ? -0.6 : 0.5) || y > floor + tall * 1.15) continue
        mark[i] = 1
        marked.push(i)
        if (runs.length && runs[runs.length - 1][1] === i) runs[runs.length - 1][1]++
        else runs.push([i, i + 1])
        top = Math.max(top, points[at + 1], points[at + 4], points[at + 7])
      }
    })
    return { count: marked.length, floor, top }
  }

  const buffers = (w, h) => ({ w, h, depth: new Float32Array(w * h), hit: new Int32Array(w * h) })
  const sizesOf = (w, h) => ({ frame: buffers(w, h), broad: buffers(w * 2, h * 2) })
  const fine = sizesOf(wide, high)
  const rough = sizesOf(wide / 2, high / 2)

  const lens = ({ x, z, yaw, floor, up }, { w, h }, scale) => {
    const eye = [x + Math.sin(yaw) * BACK, floor + EYE, z + Math.cos(yaw) * BACK]
    const pitch = Math.atan2(AIM + up * BACK - EYE, BACK)
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]
    return { eye, right: [cy, 0, -sy], over: [sy * sp, cp, cy * sp], ahead: [-sy * cp, sp, -cy * cp], focal: scale / 2 / LENS, w, h }
  }

  const edges = new Float64Array(12)
  const paint = (into, camera, list, from, to, own) => {
    const { eye: [ex, ey, ez], right: [rx, , rz], over: [ox, oy, oz], ahead: [ax, ay, az], focal, w, h } = camera
    for (let i = from; i < to; i++) {
      const id = own ?? i
      const at = i * 9
      const x0 = list[at] - ex, y0 = list[at + 1] - ey, z0 = list[at + 2] - ez
      const x1 = list[at + 3] - ex, y1 = list[at + 4] - ey, z1 = list[at + 5] - ez
      const x2 = list[at + 6] - ex, y2 = list[at + 7] - ey, z2 = list[at + 8] - ez
      const d0 = x0 * ax + y0 * ay + z0 * az
      const d1 = x1 * ax + y1 * ay + z1 * az
      const d2 = x2 * ax + y2 * ay + z2 * az
      const inside = (d0 > NEAR ? 1 : 0) + (d1 > NEAR ? 1 : 0) + (d2 > NEAR ? 1 : 0)
      if (!inside) continue
      const u0 = x0 * rx + z0 * rz, v0 = x0 * ox + y0 * oy + z0 * oz
      const u1 = x1 * rx + z1 * rz, v1 = x1 * ox + y1 * oy + z1 * oz
      const u2 = x2 * rx + z2 * rz, v2 = x2 * ox + y2 * oy + z2 * oz
      if (inside === 3) {
        fill(into, u0, v0, d0, u1, v1, d1, u2, v2, d2, focal, w, h, id)
        continue
      }
      edges[0] = u0; edges[1] = v0; edges[2] = d0
      edges[4] = u1; edges[5] = v1; edges[6] = d1
      edges[8] = u2; edges[9] = v2; edges[10] = d2
      const kept = []
      for (let k = 0; k < 3; k++) {
        const p = k * 4
        const q = ((k + 1) % 3) * 4
        const dp = edges[p + 2]
        const dq = edges[q + 2]
        if (dp > NEAR) kept.push([edges[p], edges[p + 1], dp])
        if (dp > NEAR !== dq > NEAR) {
          const t = (NEAR - dp) / (dq - dp)
          kept.push([edges[p] + (edges[q] - edges[p]) * t, edges[p + 1] + (edges[q + 1] - edges[p + 1]) * t, NEAR])
        }
      }
      for (let k = 2; k < kept.length; k++) fill(into, ...kept[0], ...kept[k - 1], ...kept[k], focal, w, h, id)
    }
  }

  const fill = ({ depth, hit }, ax, ay, az, bx, by, bz, cx, cy, cz, focal, w, h, id) => {
    const wa = 1 / az, wb = 1 / bz, wc = 1 / cz
    const x0 = w / 2 + focal * ax * wa, y0 = h / 2 - focal * ay * wa
    const x1 = w / 2 + focal * bx * wb, y1 = h / 2 - focal * by * wb
    const x2 = w / 2 + focal * cx * wc, y2 = h / 2 - focal * cy * wc
    const left = Math.max(0, Math.ceil((x0 < x1 ? (x0 < x2 ? x0 : x2) : x1 < x2 ? x1 : x2) - 0.5))
    const right = Math.min(w - 1, Math.floor((x0 > x1 ? (x0 > x2 ? x0 : x2) : x1 > x2 ? x1 : x2) - 0.5))
    if (left > right) return
    const top = Math.max(0, Math.ceil((y0 < y1 ? (y0 < y2 ? y0 : y2) : y1 < y2 ? y1 : y2) - 0.5))
    const low = Math.min(h - 1, Math.floor((y0 > y1 ? (y0 > y2 ? y0 : y2) : y1 > y2 ? y1 : y2) - 0.5))
    if (top > low) return
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    if (!area) return
    const share = 1 / area
    const du = -(y2 - y1) * share
    const dv = -(y0 - y2) * share
    for (let y = top; y <= low; y++) {
      const py = y + 0.5
      let u = ((x1 - left - 0.5) * (y2 - py) - (x2 - left - 0.5) * (y1 - py)) * share
      let v = ((x2 - left - 0.5) * (y0 - py) - (x0 - left - 0.5) * (y2 - py)) * share
      let at = y * w + left
      for (let x = left; x <= right; x++, u += du, v += dv, at++) {
        const t = 1 - u - v
        if (u < 0 || v < 0 || t < 0) continue
        const near = u * wa + v * wb + t * wc
        if (near <= depth[at]) continue
        depth[at] = near
        hit[at] = id
      }
    }
  }

  const upOf = ({ x, z, yaw }, floor, look) => {
    if (!look) return 0
    const eye = [x + Math.sin(yaw) * BACK, floor + EYE, z + Math.cos(yaw) * BACK]
    return Math.min(UPWARD, Math.max(0, (look[1] - eye[1]) / Math.max(1, Math.hypot(look[0] - eye[0], look[2] - eye[2])) - BROW))
  }

  const shoot = (spot, floor, look, into, reach = FAR) => {
    const { x, z, yaw, afloat } = spot
    const camera = lens({ x, z, yaw, floor, up: upOf(spot, floor, look) }, into, into.h)
    into.depth.fill(0)
    into.hit.fill(-1)
    const [ex, , ez] = camera.eye
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)]
    const widest = (LENS * into.w) / into.h
    each(ex + fx * reach * 0.5, ez + fz * reach * 0.5, reach * 0.62, (from, to, cx, cz) => {
      const along = (cx - ex) * fx + (cz - ez) * fz
      if (along < -CELL || along > reach) return
      if (Math.abs((cx - ex) * -fz + (cz - ez) * fx) > Math.max(0, along) * widest + CELL * 1.25) return
      paint(into, camera, points, from, big(from, to, Math.max(0, along - CELL) * TINY / camera.focal))
    })
    for (const part of afloat ? RAFT : CAR) block(x, floor, z, yaw, part, (...t) => paint(into, camera, t, 0, 1, -2))
    return camera
  }

  const judge = (spot, floor, look, quick) => {
    const { frame, broad } = quick ? rough : fine
    const { eye, ahead, over, focal } = shoot(spot, floor, look, frame)
    const { w, h, depth, hit } = frame
    let [own, junk, left, right, top, low, clear, rim] = [0, 0, w, -1, h, -1, 0, 0]
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const at = y * w + x
      const id = hit[at]
      if (id < 0) continue
      const near = 1 / depth[at]
      if (mark[id]) {
        own++
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        low = Math.max(low, y)
        for (const step of [-1, 1, -w]) {
          const beside = hit[at + step]
          if (beside === -2 || (beside >= 0 && mark[beside])) continue
          rim++
          if (beside === undefined || beside < 0 || 1 / depth[at + step] > near * 1.5) clear++
        }
      } else if (near < CLOSE && (tags[tag[id]].kind !== 'floor' || eye[1] + near * (ahead[1] + (over[1] * (h / 2 - y - 0.5)) / focal) > floor + BUMP)) junk++
    }
    const camera = lens({ ...spot, floor, up: upOf(spot, floor, look) }, broad, frame.h)
    broad.depth.fill(0)
    broad.hit.fill(-1)
    for (const [from, to] of runs) paint(broad, camera, points, from, to)
    let whole = 0
    for (const id of broad.hit) if (id >= 0) whole++
    return { seen: whole ? own / whole : 0, size: own / (w * h), tall: low < 0 ? 0 : (low - top + 1) / h, wide: right < 0 ? 0 : (right - left + 1) / w, middle: right < 0 ? 0 : (left + right + 1) / 2 / w - 0.5, junk: junk / (w * h), clear: rim ? clear / rim : 0, touch: top === 0 }
  }

  const costOf = ({ seen, tall, wide: spread, middle, junk, clear }) => {
    const fill = Math.max(tall / 0.6, spread / 0.7)
    return 9 * (1 - Math.min(1, seen / 0.92)) + (fill < 1 ? (8 + 6 * Math.max(0, 1 - tall / LOW)) * (1 - fill) : level ? 0 : Math.max(0, fill - 1.15) * 6) + 26 * junk + 1.6 * (1 - clear) + 10 * Math.max(0, Math.abs(middle) - 0.3)
  }

  const colour = (id, x, y, high) => {
    if (id === -2) return rgb(TINTS.car)
    if (id < 0) return rgb(y > high * 0.45 ? TINTS.sea : TINTS.sky)
    const at = id * 9
    const [a, b] = [[3, 4, 5], [6, 7, 8]].map((ks) => ks.map((k, i) => points[at + k] - points[at + i]))
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const long = Math.hypot(...n) || 1
    const light = 0.5 + 0.5 * Math.abs((n[0] * SHADE[0] + n[1] * SHADE[1] + n[2] * SHADE[2]) / long)
    const tint = tags[tag[id]].hex
    return tint.map((v, i) => (mark[id] ? v * light * 0.75 + [255, 40, 160][i] * 0.25 : v * light))
  }

  const draw = (spot, floor, look, w = 480, h = 270) => {
    const into = buffers(w, h)
    shoot(spot, floor, look, into, 260)
    const out = Buffer.alloc(w * h * 3)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.set(colour(into.hit[y * w + x], x, y, h).map((v) => Math.min(255, v)), (y * w + x) * 3)
    return out
  }

  const above = (x, z, half, size = 300) => {
    const into = buffers(size, size)
    into.hit.fill(-1)
    const focal = size / 2 / half
    const seat = 400
    each(x, z, half + CELL, (from, to) => {
      for (let i = from; i < to; i++) {
        const p = i * 9
        const v = [0, 3, 6].flatMap((k) => { const deep = seat - points[p + k + 1]; return [(points[p + k] - x) * deep, (z - points[p + k + 2]) * deep, deep] })
        fill(into, ...v, focal, size, size, i)
      }
    })
    const out = Buffer.alloc(size * size * 3)
    for (let i = 0; i < size * size; i++) out.set(colour(into.hit[i], 0, 0, 1).map((v) => Math.min(255, v)), i * 3)
    return out
  }

  return { choose, judge, costOf, draw, above, tags, total }
}
