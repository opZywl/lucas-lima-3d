import fs from 'node:fs'
import path from 'node:path'
import { readFolk } from '../src/people/draw/folk.ts'

const root = path.resolve(import.meta.dirname, '..')
const mix = (a, b, t) => a + (b - a) * t
const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const unit = (v) => {
  const n = Math.hypot(...v) || 1
  return v.map((x) => x / n)
}

export const loadFolk = () => {
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/people/folk.json'), 'utf8'))
  const raw = fs.readFileSync(path.join(root, 'public/assets/people/folk.bin'))
  return readFolk(meta, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
}

const SUN = unit([-0.45, 0.8, -0.55])
const LOW = [0.34, 0.27, 0.62]
const HIGH = [0.55, 0.52, 0.86]
const LIGHT = [1.0, 0.96, 0.88]

const seg = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(px - ax - dx * t, py - ay - dy * t)
}

export const paintFace = (rest, face, skin, brow, edge = 0.004) => {
  const [open, lookX, lookY, lift, tilt, curve, gape, wide, kind] = face
  let out = skin
  const lay = (color, a) => {
    if (a > 0) out = out.map((v, i) => mix(v, color[i], Math.min(1, a)))
  }
  const cover = (d) => 1 - step(-edge, edge, d)
  const ink = [0.026, 0.018, 0.052]
  const [x, y] = rest
  const ax = Math.abs(x)
  const side = x < 0 ? -1 : 1
  lay([1, 0.3, 0.3], 0.4 * (1 - step(0.35, 1, Math.hypot((ax - 0.134) / 0.042, (y - 1.345) / 0.029))))
  const ex = x - side * 0.081
  const ey = y - 1.416
  const lx = ex - lookX * 0.017
  const ly = ey - lookY * 0.015
  if (kind < 0.5) {
    const tall = Math.max(open, 0.09)
    const shell = [0.0425, Math.max(tall * 0.058, 0.0085)]
    const iris = [Math.min(tall, 1.25) * 0.006 + 0.0275, Math.max(Math.min(tall, 1.05) * 0.047, 0.0085)]
    const outside = (Math.hypot(ex / shell[0], ey / shell[1]) - 1) * Math.min(...shell)
    lay([1, 1, 1], cover(outside) * step(0.3, 0.55, open))
    lay(ink, cover(Math.max((Math.hypot(lx / iris[0], ly / iris[1]) - 1) * Math.min(...iris), outside)))
    lay([1, 1, 1], cover(Math.hypot(lx - 0.0095, ly - tall * 0.018) - 0.0098) * step(0.35, 0.6, open))
  } else if (kind < 1.5) {
    const low = ey + 0.024
    lay(ink, cover(Math.max(Math.abs(Math.hypot(ex, low) - 0.038) - 0.0098, -low + 0.004)))
  } else lay(ink, cover(Math.min(seg(ex, ey, -0.028, -0.028, 0.028, 0.028), seg(ex, ey, -0.028, 0.028, 0.028, -0.028)) - 0.0098))
  lay(brow, cover(seg(ax - 0.084, y - 1.497 - lift * 0.026, -0.034, tilt * -0.024, 0.036, tilt * 0.016 - 0.006) - 0.0112))
  const w = wide * 0.052
  const low = y - 1.299
  const u = x / w
  if (gape < 0.05) lay([0.24, 0.025, 0.05], cover(Math.max(Math.abs(low - curve * 0.03 * (u * u - 0.5)) - 0.0088, ax - w)))
  else {
    const top = curve * 0.018 * (u * u - 0.4) + gape * 0.008
    const bottom = top - gape * 0.076 * Math.sqrt(Math.max(0, 1 - u * u)) - 0.004
    const hole = Math.max(low - top, bottom - low, (ax - w) * 0.8)
    lay([0.16, 0.012, 0.04], cover(hole))
    const inner = cover(hole + 0.007)
    lay([1, 1, 1], inner * cover(top - 0.017 - low))
    lay([0.92, 0.2, 0.24], inner * cover((Math.hypot(x / 0.034, (low - bottom - 0.004) / 0.021) - 1) * 0.021))
  }
  return out
}

const pattern = (kind, region, u, v, a, b) => {
  const front = Math.abs(u - 0.5)
  const pick = (m) => (m ? b : a)
  if (kind === 1) return pick((v * 13) % 1 < 0.45)
  if (kind === 2) return pick(region === 1 ? v > 0.82 && v < 0.93 : v > 0.3 && v < 0.36)
  if (kind === 3) return pick((v * 11) % 1 < 0.4 !== (u * (region === 1 ? 14 : 6)) % 1 < 0.4)
  if (kind === 4) {
    const row = Math.floor(v * 14)
    return pick(Math.hypot((((u * 16 + (row % 2) * 0.5) % 1) - 0.5) * 0.9, ((v * 14) % 1) - 0.5) < 0.27)
  }
  if (region === 1) {
    if (kind === 5) return front < Math.max(0, (v - 0.8) * 0.34) ? (front < 0.018 ? [0.75, 0.06, 0.08] : b) : a
    if (kind === 6) return pick(front < 0.17 && v < 0.98)
    if (kind === 7) return pick(Math.abs(v - 0.88 - 0.03 * Math.abs(((u * 12) % 1) - 0.5) * 2) < 0.018 || Math.abs(v - 0.81) < 0.012)
    if (kind === 9) return pick(Math.hypot(front * 1.15, v - 0.9) < 0.065)
    if (kind === 10) return pick(front < 0.012)
  }
  if (kind === 8) return pick(region === 2)
  if (kind === 11) {
    const row = Math.floor(v * 7)
    const cx = (((u * 8 + (row % 2) * 0.5) % 1) - 0.5) * 1.0
    const cy = ((v * 7) % 1) - 0.5
    return pick(Math.hypot(cx, cy) < 0.2 + 0.1 * Math.cos(5 * Math.atan2(cy, cx)))
  }
  if (kind === 12) {
    const row = Math.floor(v * 5.2)
    const cx = ((u * (region === 1 ? 6 : 3) + (row % 2) * 0.5) % 1) - 0.5
    const cy = ((v * 5.2) % 1) - 0.5
    const turn = Math.abs(((((Math.atan2(cx, cy) / 1.25664 + 0.5) % 1) + 1) % 1) - 0.5) * 1.25664
    return pick(Math.hypot(cx, cy) * (Math.cos(turn) + Math.sin(turn) * 1.04) < 0.25)
  }
  return a
}

export class Sheet {
  constructor(width, height, scale = 2, background = [0.62, 0.56, 0.92]) {
    this.scale = scale
    this.fullWidth = width
    this.fullHeight = height
    this.image = Buffer.alloc(width * height * 3, 255)
    this.background = background
    this.cell = null
  }

  camera(cell, { yaw = 0.5, pitch = 0.16, center = [0, 0.85, 0], span = 2 }) {
    this.resolve()
    const [x, y, w, h] = cell
    this.cell = cell
    const wide = w * this.scale
    const high = h * this.scale
    if (this.width !== wide || this.height !== high) {
      this.width = wide
      this.height = high
      this.color = new Float32Array(wide * high * 3)
      this.depth = new Float32Array(wide * high)
    }
    this.depth.fill(Infinity)
    for (let i = 0; i < this.color.length; i += 3) this.color.set(this.background, i)
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    const zoom = high / span
    this.view = (px, py, pz) => {
      const dx = px - center[0]
      const dy = py - center[1]
      const dz = pz - center[2]
      const side = dx * -c + dz * s
      const deep = dx * -s + dz * -c
      return [wide / 2 + side * zoom, high / 2 - (dy * cp + deep * -sp * 1) * zoom, -(deep * cp + dy * sp)]
    }
    this.clip = [0, 0, wide, high]
    void x
    void y
  }

  resolve() {
    if (!this.cell) return
    const [x0, y0, w, h] = this.cell
    const n = this.scale
    const curve = (v) => {
      const t = Math.min(1, Math.max(0, v))
      return t <= 0.0031308 ? t * 12.92 : 1.055 * t ** (1 / 2.4) - 0.055
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
      let sum = 0
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sum += curve(this.color[((y * n + j) * this.width + x * n + i) * 3 + k])
      const at = ((y0 + y) * this.fullWidth + x0 + x) * 3 + k
      if (at < this.image.length) this.image[at] = Math.round((sum / (n * n)) * 255)
    }
    this.cell = null
  }

  floor(y, size, tone = [0.5, 0.42, 0.8], tone2 = [0.46, 0.38, 0.76], heightAt = null, shiftZ = 0) {
    const cell = 0.25
    const n = Math.ceil(size / cell)
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const at = (a, b) => [a * cell, heightAt ? heightAt(a * cell, b * cell) : y, b * cell]
      const even = (((i + Math.floor(shiftZ / cell + j)) % 2) + 2) % 2 === 0
      const color = even ? tone : tone2
      const quad = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      this.flat(quad[0], quad[1], quad[2], color)
      this.flat(quad[0], quad[2], quad[3], color)
    }
  }

  ground(x, z, size, y = 0, heightAt = null) {
    const cell = 0.25
    const from = [Math.floor((x - size) / cell), Math.floor((z - size) / cell)]
    const count = Math.ceil((size * 2) / cell)
    for (let i = from[0]; i < from[0] + count; i++) for (let j = from[1]; j < from[1] + count; j++) {
      const at = (a, b) => [a * cell, heightAt ? heightAt(a * cell, b * cell) + y : y, b * cell]
      const color = (((i + j) % 2) + 2) % 2 ? [0.5, 0.42, 0.8] : [0.43, 0.35, 0.72]
      this.flat(at(i, j), at(i + 1, j), at(i + 1, j + 1), color)
      this.flat(at(i, j), at(i + 1, j + 1), at(i, j + 1), color)
    }
  }

  box([x0, y0, z0], [x1, y1, z1], color = [0.55, 0.3, 0.14]) {
    const quad = (a, b, c, d, k) => {
      const tone = color.map((v) => v * k)
      this.flat(a, b, c, tone)
      this.flat(a, c, d, tone)
    }
    quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], 1.2)
    quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], 0.9)
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0.7)
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 0.75)
    quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], 0.75)
  }

  flat(a, b, c, color) {
    this.triangle(this.view(...a), this.view(...b), this.view(...c), () => color)
  }

  triangle(a, b, c, shade) {
    const [x0, y0, x1, y1] = this.clip
    const minX = Math.max(x0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5))
    const maxX = Math.min(x1 - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5))
    const minY = Math.max(y0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5))
    const maxY = Math.min(y1 - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5))
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(area) < 1e-9) return
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5
      const py = y + 0.5
      const w1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area
      const w2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area
      const w0 = 1 - w1 - w2
      if (w0 < 0 || w1 < 0 || w2 < 0) continue
      const z = a[2] * w0 + b[2] * w1 + c[2] * w2
      const at = y * this.width + x
      if (z >= this.depth[at]) continue
      this.depth[at] = z
      this.color.set(shade(w0, w1, w2), at * 3)
    }
  }

  figure(folk, level, { mask, look, matrices, at = [0, 0, 0], face = [1, 0, 0, 0, 0, 0.45, 0, 1, 0] }) {
    const data = folk.levels[level]
    const { packed, normal, color, joints, weights, info, uv, index, count } = data
    const shown = new Uint8Array(count)
    const spots = new Array(count)
    const normals = new Float32Array(count * 3)
    const rests = new Float32Array(count * 3)
    const { parts } = folk.meta
    const m = new Float64Array(12)
    const region = parts.map((name) => (name.startsWith('torso:') ? 1 : name.startsWith('arm:') ? 2 : 0))
    for (let i = 0; i < count; i++) {
      const part = info[i * 4]
      if (!mask.has(part)) continue
      shown[i] = 1
      let [x, y, z] = [packed[i * 4] / folk.meta.unit, packed[i * 4 + 1] / folk.meta.unit, packed[i * 4 + 2] / folk.meta.unit]
      if (look.hat && info[i * 4 + 2]) {
        const k = 1 - info[i * 4 + 2] / 255
        x *= k
        y = 1.415 + (y - 1.415) * k
        z = 0.004 + (z - 0.004) * k
      }
      rests.set([x, y, z], i * 3)
      m.fill(0)
      let total = 0
      for (let k = 0; k < 4; k++) {
        const w = weights[i * 4 + k]
        if (!w) continue
        total += w
        const o = joints[i * 4 + k] * 12
        for (let j = 0; j < 12; j++) m[j] += matrices[o + j] * w
      }
      for (let j = 0; j < 12; j++) m[j] /= total
      const wx = m[0] * x + m[1] * y + m[2] * z + m[3] + at[0]
      const wy = m[4] * x + m[5] * y + m[6] * z + m[7] + at[1]
      const wz = m[8] * x + m[9] * y + m[10] * z + m[11] + at[2]
      spots[i] = this.view(wx, wy, wz)
      const [nx, ny, nz] = [normal[i * 4], normal[i * 4 + 1], normal[i * 4 + 2]]
      const cx = [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8]]
      const cy = [m[9] * m[2] - m[10] * m[1], m[10] * m[0] - m[8] * m[2], m[8] * m[1] - m[9] * m[0]]
      const cz = [m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]]
      normals.set(unit([cx[0] * nx + cx[1] * ny + cx[2] * nz, cy[0] * nx + cy[1] * ny + cy[2] * nz, cz[0] * nx + cz[1] * ny + cz[2] * nz]), i * 3)
    }
    const brow = [0, 1, 2].map((i) => look.tones[3 + i] * 0.62)
    let drawn = 0
    for (let t = 0; t < index.length; t += 3) {
      const [i, j, k] = [index[t], index[t + 1], index[t + 2]]
      if (!shown[i]) continue
      drawn++
      const part = info[i * 4]
      const zone = info[i * 4 + 1]
      const tone = [0, 1, 2].map((c) => look.tones[zone * 3 + c])
      const other = [0, 1, 2].map((c) => look.tones[9 + c])
      this.triangle(spots[i], spots[j], spots[k], (a, b, c) => {
        const at3 = (list, n) => list[i * 3 + n] * a + list[j * 3 + n] * b + list[k * 3 + n] * c
        const at4 = (list, n) => list[i * 4 + n] * a + list[j * 4 + n] * b + list[k * 4 + n] * c
        let base = tone
        if (zone === 2 && region[part]) base = pattern(look.pattern, region[part], (uv[i * 2] * a + uv[j * 2] * b + uv[k * 2] * c) / 65535, ((uv[i * 2 + 1] * a + uv[j * 2 + 1] * b + uv[k * 2 + 1] * c) / 65535) * 2, tone, other)
        base = base.map((v, n) => (v * at4(color, n)) / 255)
        const rest = [at3(rests, 0), at3(rests, 1), at3(rests, 2)]
        if (part === 0 && rest[2] < -0.05 && rest[1] > 1.2) base = paintFace(rest, face, base, brow)
        const n = unit([at3(normals, 0), at3(normals, 1), at3(normals, 2)])
        const ao = at4(color, 3) / 255
        const facing = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]
        const lit = step(-0.06, 0.42, facing)
        const up = (n[1] * 0.5 + 0.5) ** 2
        return base.map((v, c3) => v * (LIGHT[c3] * lit * 0.62 + mix(LOW[c3], HIGH[c3], up) * mix([0.45, 0.32, 0.8][c3], 1, ao) * 0.72))
      })
    }
    return drawn
  }

  async save(file, sharp) {
    this.resolve()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    await sharp(this.image, { raw: { width: this.fullWidth, height: this.fullHeight, channels: 3 } }).jpeg({ quality: 88 }).toFile(file)
  }
}
