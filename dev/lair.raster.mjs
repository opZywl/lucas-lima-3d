import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import './santuario.hook.mjs'

const { clearPeak } = await import('../src/lair/woods.ts')

const root = path.resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const take = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? fallback : args[i + 1]
}
const curve = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const code = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)
export const hex = (text, gain = 1) => [1, 3, 5].map((i) => curve(parseInt(text.slice(i, i + 2), 16) / 255) * gain)
const unit = (v) => {
  const n = Math.hypot(...v) || 1
  return v.map((x) => x / n)
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const SUN = unit([0.507, 0.616, 0.604])
const MOODS = {
  lucas: { sun: hex('#ffe6cf', 2.5), low: hex('#4a2fc4', 0.62), high: hex('#8f7bff', 0.62), crease: hex('#6a35d8'), rim: hex('#ff9ed8', 0.4), vivid: 1.22, lift: 0.8, veil: 0.4, haze: 0.0008, tall: 60, top: hex('#2c1a78'), line: hex('#a45aa8'), air: hex('#c8708f') },
  natal: { sun: hex('#a9cbff', 2.3), low: hex('#2743c0', 0.6), high: hex('#6f9bff', 0.62), crease: hex('#3f4fd0'), rim: hex('#a6ffe6', 0.35), vivid: 1.2, lift: 0.82, veil: 0.25, haze: 0.0006, tall: 70, top: hex('#0b1550'), line: hex('#2a5cae'), air: hex('#4a8fc8') }
}
const VOID = args.includes('--void')
const COLD = [0.55, 1.2, 1.75]
const WARM = [2.3, 1.15, 0.42]
const SCAR = [0.3, 1.1, 2.6]
const OWN = 2.1
const CENTRE = [270, 0, -332]
const TURN = [0.6157, 0.788, -0.788, 0.6157]
export const place = (x, y, z) => [CENTRE[0] + x * TURN[0] + z * TURN[2], y, CENTRE[2] + x * TURN[1] + z * TURN[3]]

export function open(file) {
  const raw = fs.readFileSync(file)
  const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
  const [n, m] = new Uint32Array(data, 0, 2)
  let at = 8
  const next = (wide, count) => {
    const list = new Float32Array(data, at, wide * count)
    at += wide * count * 4
    return list
  }
  const p = Float32Array.from(next(3, n))
  const q = Float32Array.from(next(3, n))
  const tone = next(3, n)
  const shade = next(1, n)
  const four = !file.endsWith('draft.mesh')
  const extra = next(four ? 4 : 3, n)
  const glow = four ? new Float32Array(n * 3) : extra
  const dyed = Float32Array.from(tone)
  const self = new Float32Array(n * 3)
  const bone = new Float32Array(n)
  const den = file.endsWith('den.mesh')
  if (den)
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        const [cold, warm, scar, own] = extra.subarray(i * 4, i * 4 + 4)
        self[i * 3 + k] = tone[i * 3 + k] * (cold * COLD[k] + warm * WARM[k] + scar * SCAR[k] + own * OWN)
      }
  if (four && !den)
    for (let i = 0; i < n; i++) {
      const snow = smooth(0.4, 0.6, extra[i * 4])
      bone[i] = extra[i * 4 + 3] * (1 - snow)
      const lamp = tone[i * 3] > tone[i * 3 + 2] * 1.21 ? WARM : [0.1, 0.5, 0.75]
      for (let k = 0; k < 3; k++) {
        dyed[i * 3 + k] += ([0.9, 0.945, 1][k] - dyed[i * 3 + k]) * snow
        glow[i * 3 + k] = extra[i * 4 + 1] ** 1.6 * [0.42, 2.45, 2.6][k]
        self[i * 3 + k] = tone[i * 3 + k] * bone[i] * [0.115, 0.09, 0.15][k] * (0.35 + 0.65 * shade[i]) + extra[i * 4 + 2] * dyed[i * 3 + k] * lamp[k]
      }
    }
  for (let i = 0; i < n; i++) {
    const [x, y, z] = place(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
    p[i * 3] = x
    p[i * 3 + 1] = y
    p[i * 3 + 2] = z
    const nx = q[i * 3] * TURN[0] + q[i * 3 + 2] * TURN[2]
    const nz = q[i * 3] * TURN[1] + q[i * 3 + 2] * TURN[3]
    q[i * 3] = nx
    q[i * 3 + 2] = nz
  }
  const gate = args.includes('--open') && file.endsWith('near.mesh') ? 36 : 0
  return { p, n: q, tone: dyed, shade, glow, self, bone, index: new Uint32Array(data, at, (m - gate) * 3) }
}

const SIZE = 1024
const heights = new Float32Array(fs.readFileSync(path.join(root, 'notes/covil/alturas.f32')).buffer.slice(0))
export const tall = (x, z) => heights[Math.min(SIZE - 1, Math.max(0, Math.round(z + 512))) * SIZE + Math.min(SIZE - 1, Math.max(0, Math.round(x + 512)))]

export function land(step = 4, lo = [-260, -500], hi = [420, 90]) {
  const nx = Math.floor((hi[0] - lo[0]) / step) + 1
  const nz = Math.floor((hi[1] - lo[1]) / step) + 1
  const p = new Float32Array(nx * nz * 3)
  const n = new Float32Array(nx * nz * 3)
  const tone = new Float32Array(nx * nz * 3)
  const shade = new Float32Array(nx * nz).fill(1)
  const snow = hex('#dbe6ff')
  const rock = hex('#6f7fd0')
  const gold = hex('#d8a83c')
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      const x = lo[0] + i * step
      const z = lo[1] + j * step
      p.set([x, tall(x, z), z], k * 3)
      const v = unit([(tall(x - 2, z) - tall(x + 2, z)) / 4, 1, (tall(x, z - 2) - tall(x, z + 2)) / 4])
      n.set(v, k * 3)
      const flat = smooth(0.72, 0.88, v[1])
      const south = smooth(-190, -110, z)
      for (let c = 0; c < 3; c++) tone[k * 3 + c] = (rock[c] * (1 - flat) + snow[c] * flat) * (1 - south) + gold[c] * south
    }
  const index = []
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1)
    }
  return { p, n, tone, shade, glow: new Float32Array(nx * nz * 3), index: Uint32Array.from(index) }
}

function woods(count = 5200) {
  let seed = 7
  const dice = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const p = []
  const n = []
  const tone = []
  const index = []
  const white = hex('#c9dcff')
  const green = hex('#2f8f9a')
  for (let i = 0; i < count; i++) {
    const x = -200 + dice() * 600
    const z = -470 + dice() * 330
    const y = tall(x, z)
    const far = Math.hypot(x - 270, z + 332)
    if (far < 72 || Math.hypot(x - 192, z + 326) < 30 || Math.hypot(x, z + 330) < 100 || y < 38 || y > 120) continue
    if (Math.abs(tall(x + 3, z) - tall(x - 3, z)) > 5) continue
    const h = 9 + dice() * 7
    if (clearPeak({ fir: Float32Array.of(x, y, z, 0, 1, 0) }, { fir: { kind: 'tree', height: h } })) continue
    const r = h * 0.24
    const own = p.length / 3
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.283
      p.push(x + Math.cos(a) * r, y + 1.4, z + Math.sin(a) * r, x, y + h, z)
      n.push(...unit([Math.cos(a), 0.45, Math.sin(a)]), 0, 1, 0)
      const c = dice() * 0.5
      tone.push(...green.map((v, q) => v * 0.5 + white[q] * 0.5), ...white)
      const b = (k + 1) % 7
      index.push(own + k * 2, own + k * 2 + 1, own + b * 2)
    }
  }
  const m = p.length / 3
  return { p: Float32Array.from(p), n: Float32Array.from(n), tone: Float32Array.from(tone), shade: new Float32Array(m).fill(0.9), glow: new Float32Array(m * 3), index: Uint32Array.from(index) }
}

function sleeper() {
  const p = []
  const n = []
  const index = []
  const rows = 40
  const path = (t) => {
    const a = -0.4 + t * 5.6
    const r = 5.2 - 0.9 * t
    return [Math.sin(a) * r * 1.22, 86.3 + (t > 0.9 ? (t - 0.9) * 8 : 0), -5 + Math.cos(a) * r]
  }
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    const at = path(t)
    const next = path(t + 0.01)
    const way = unit([next[0] - at[0], 0, next[2] - at[2]])
    const size = 0.25 + 1.9 * Math.sin(Math.min(1, t * 1.25) * Math.PI) ** 0.8 + (t > 0.82 ? 0.9 : 0)
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2
      const out = [Math.cos(a) * way[2], Math.sin(a), -Math.cos(a) * way[0]]
      p.push(...place(at[0] + out[0] * size, at[1] - 0.9 + out[1] * size, at[2] + out[2] * size))
      const [x, , z] = place(out[0], 0, out[2])
      n.push(x - CENTRE[0], out[1], z - CENTRE[2])
      if (i < rows) {
        const [q, w] = [i * 10 + k, i * 10 + ((k + 1) % 10)]
        index.push(q, q + 10, w, w, q + 10, w + 10, q, w, q + 10, w, w + 10, q + 10)
      }
    }
  }
  const m = p.length / 3
  return { p: Float32Array.from(p), n: Float32Array.from(n), tone: new Float32Array(m * 3).fill(0.012), shade: new Float32Array(m).fill(0.6), glow: new Float32Array(m * 3), index: Uint32Array.from(index) }
}

export class Shadow {
  constructor(pieces, centre = [270, 110, -332], reach = 130, size = 1024) {
    this.size = size
    this.reach = reach
    this.centre = centre
    this.right = unit([SUN[2], 0, -SUN[0]])
    this.up = [SUN[1] * this.right[2] - SUN[2] * this.right[1], SUN[2] * this.right[0] - SUN[0] * this.right[2], SUN[0] * this.right[1] - SUN[1] * this.right[0]]
    this.depth = new Float32Array(size * size).fill(-Infinity)
    for (const piece of pieces) {
      const { p, index } = piece
      const v = [0, 0, 0].map(() => [0, 0, 0])
      for (let i = 0; i < index.length; i += 3) {
        for (let k = 0; k < 3; k++) this.spot(p[index[i + k] * 3], p[index[i + k] * 3 + 1], p[index[i + k] * 3 + 2], v[k])
        this.fill(v)
      }
    }
  }

  spot(x, y, z, out) {
    const a = x - this.centre[0]
    const b = y - this.centre[1]
    const c = z - this.centre[2]
    const k = this.size / 2 / this.reach
    out[0] = (a * this.right[0] + b * this.right[1] + c * this.right[2]) * k + this.size / 2
    out[1] = (a * this.up[0] + b * this.up[1] + c * this.up[2]) * k + this.size / 2
    out[2] = a * SUN[0] + b * SUN[1] + c * SUN[2]
    return out
  }

  fill([a, b, c]) {
    const { size, depth } = this
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(area) < 1e-9) return
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])))
    const x1 = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])))
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])))
    const y1 = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])))
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const u = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area
        const v = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area
        const w = 1 - u - v
        if (u < 0 || v < 0 || w < 0) continue
        const d = u * a[2] + v * b[2] + w * c[2]
        if (d > depth[y * size + x]) depth[y * size + x] = d
      }
  }

  lit(x, y, z) {
    const s = this.spot(x, y, z, scratch)
    let sum = 0
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const u = Math.round(s[0] + i * 1.5)
        const v = Math.round(s[1] + j * 1.5)
        if (u < 0 || v < 0 || u >= this.size || v >= this.size) sum++
        else sum += this.depth[v * this.size + u] < s[2] + 1.1 ? 1 : 0
      }
    return sum / 9
  }
}
const scratch = [0, 0, 0]

export function draw({ pieces, shadow, eye, at, fov = 49, size = [960, 540], mood = 'natal', glow = 0, flat = false }) {
  const [W, H] = size
  const m = MOODS[mood]
  const f = unit([at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]])
  const r = unit([-f[2], 0, f[0]])
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const k = H / 2 / Math.tan((fov * Math.PI) / 360)
  const image = new Float32Array(W * H * 3)
  const depth = new Float32Array(W * H).fill(Infinity)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const a = (x + 0.5 - W / 2) / k
      const b = (H / 2 - y - 0.5) / k
      const dy = (f[1] + u[1] * b + r[1] * a) / Math.hypot(1, a, b)
      const t = Math.min(1, Math.max(0, dy * 1.5)) ** 0.7
      for (let c = 0; c < 3; c++) image[(y * W + x) * 3 + c] = VOID ? [1, 0, 1][c] : m.line[c] * (1 - t) + m.top[c] * t
    }
  let count = 0
  for (const piece of pieces) {
    const { p, n, tone, shade, glow: own, self, bone, index } = piece
    const many = p.length / 3
    const s = new Float32Array(many * 3)
    for (let i = 0; i < many; i++) {
      const a = p[i * 3] - eye[0]
      const b = p[i * 3 + 1] - eye[1]
      const c = p[i * 3 + 2] - eye[2]
      const d = a * f[0] + b * f[1] + c * f[2]
      s[i * 3] = W / 2 + ((a * r[0] + b * r[1] + c * r[2]) / d) * k
      s[i * 3 + 1] = H / 2 - ((a * u[0] + b * u[1] + c * u[2]) / d) * k
      s[i * 3 + 2] = d
    }
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]]
      const [da, db, dc] = [s[a * 3 + 2], s[b * 3 + 2], s[c * 3 + 2]]
      if (da < 0.4 || db < 0.4 || dc < 0.4) continue
      const [ax, ay, bx, by, cx, cy] = [s[a * 3], s[a * 3 + 1], s[b * 3], s[b * 3 + 1], s[c * 3], s[c * 3 + 1]]
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
      if (area >= -1e-9) continue
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)))
      const x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)))
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)))
      const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)))
      if (x0 > x1 || y0 > y1) continue
      count++
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5
          const py = y + 0.5
          const wa = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area
          const wb = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area
          const wc = 1 - wa - wb
          if (wa < 0 || wb < 0 || wc < 0) continue
          const far = 1 / (wa / da + wb / db + wc / dc)
          const spot = y * W + x
          if (far >= depth[spot]) continue
          depth[spot] = far
          const ka = (wa / da) * far
          const kb = (wb / db) * far
          const kc = (wc / dc) * far
          const mixed = (list, j) => list[a * 3 + j] * ka + list[b * 3 + j] * kb + list[c * 3 + j] * kc
          let [nx, ny, nz] = [mixed(n, 0), mixed(n, 1), mixed(n, 2)]
          const long = Math.hypot(nx, ny, nz) || 1
          nx /= long
          ny /= long
          nz /= long
          const [wx, wy, wz] = [mixed(p, 0), mixed(p, 1), mixed(p, 2)]
          const [vx, vy, vz] = [(eye[0] - wx) / far, (eye[1] - wy) / far, (eye[2] - wz) / far]
          const ao = shade[a] * ka + shade[b] * kb + shade[c] * kc
          const base = [mixed(tone, 0), mixed(tone, 1), mixed(tone, 2)]
          const grey = Math.max(0.0004, base[0] * 0.2126 + base[1] * 0.7152 + base[2] * 0.0722)
          const lifted = grey ** m.lift
          for (let j = 0; j < 3; j++) base[j] = Math.min(0.96, Math.max(0, lifted + ((base[j] * lifted) / grey - lifted) * m.vivid))
          const facing = nx * SUN[0] + ny * SUN[1] + nz * SUN[2]
          let lit = smooth(-0.06, 0.42, facing)
          if (lit > 0 && shadow) lit *= shadow.lit(wx, wy, wz)
          const up = ny * 0.5 + 0.5
          const edge = 1 - Math.min(1, Math.max(0, nx * vx + ny * vy + nz * vz))
          const rim = smooth(0.5, 0.95, edge) * (1 - smooth(0.6, 0.97, ny)) * up
          const tint = base[0] * 0.2126 + base[1] * 0.7152 + base[2] * 0.0722
          const lace = bone ? (bone[a] * ka + bone[b] * kb + bone[c] * kc) * smooth(0.45, 0.9, edge) * smooth(0.2, 0.75, up) * ao : 0
          const low = Math.max(0, eye[1]) / m.tall
          const climb = Math.max(-8, Math.min(8, (wy - eye[1]) / m.tall))
          const steady = Math.abs(climb) < 0.01 ? 0.01 : climb
          const amount = Math.exp(-low) * Math.max(0, (1 - Math.exp(-steady)) / steady) * far * m.haze
          const veil = Math.min(0.985, Math.max(0, 1 - Math.exp(-amount)))
          for (let j = 0; j < 3; j++) {
            const shadeTone = (m.low[j] + (m.high[j] - m.low[j]) * up * up) * (1 + (0.4 - 1) * lit)
            const body = base[j] + (tint - base[j]) * m.veil * (1 - lit)
            const crease = m.crease[j] + (1 - m.crease[j]) * ao
            let v = (base[j] * m.sun[j] * lit) / Math.PI + base[j] * m.rim[j] * rim * ao + body * shadeTone * crease + mixed(own, j) * glow + (self ? mixed(self, j) : 0) + lace * [0.16, 0.62, 0.56][j]
            v = v * (1 - veil) + m.air[j] * veil
            image[spot * 3 + j] = v
          }
        }
    }
  }
  const out = Buffer.alloc(W * H * 3)
  for (let i = 0; i < W * H; i++) {
    const peak = Math.max(image[i * 3], image[i * 3 + 1], image[i * 3 + 2])
    const over = Math.max(peak - 0.78, 0)
    const gain = peak > 0 ? (Math.min(peak, 0.78) + over / (over / 0.22 + 1)) / peak : 1
    for (let j = 0; j < 3; j++) out[i * 3 + j] = Math.round(255 * code(Math.min(1, Math.max(0, image[i * 3 + j] * gain))))
  }
  return { bytes: out, count, W, H }
}

export const VIEWS = {
  frente: { eye: place(0, 112, 300), at: place(0, 122, 0), fov: 32 },
  perto: { eye: place(0, 100, 120), at: place(0, 116, 0), fov: 52 },
  praca: { eye: [-4.2, 18, 67.3], at: [255, 118, -315], fov: 49, mood: 'lucas' },
  pracaZoom: { eye: [-4.2, 18, 67.3], at: [262, 128, -322], fov: 19, mood: 'lucas' },
  vila: { eye: [54, 40, -324], at: [262, 120, -324], fov: 49 },
  anel: { eye: [145.5, 41, -300.1], at: [262, 112, -322], fov: 60 },
  campina: { eye: [180, 62, -322], at: [262, 112, -326], fov: 64 },
  direita: { eye: place(230, 130, 90), at: place(0, 122, 0), fov: 34 },
  esquerda: { eye: place(-230, 130, 90), at: place(0, 122, 0), fov: 34 },
  costas: { eye: place(60, 170, -260), at: place(0, 118, 0), fov: 34 },
  estrada1: { eye: [182, 40.5, -288], at: [245, 72, -300], fov: 62 },
  estrada2: { eye: [213, 40, -262], at: [250, 70, -305], fov: 70 },
  estrada3: { eye: [268, 38, -226], at: [262, 84, -315], fov: 70 },
  mar: { eye: [235, 16, -540], at: [262, 100, -345], fov: 52 },
  norte: { eye: [340, 40, -500], at: [270, 100, -345], fov: 60 },
  atras: { eye: [420, 150, -470], at: [270, 122, -332], fov: 44 },
  praia: { eye: [120, 26, 250], at: [262, 120, -322], fov: 22, mood: 'lucas' },
  serra: { eye: [-250, 60, -40], at: [262, 120, -322], fov: 24, mood: 'lucas' },
  beira: { eye: place(4, 88.5, 58), at: place(0, 104, 10), fov: 62 },
  dentro: { eye: place(0, 90, 20), at: place(0, 90, -20), fov: 62 },
  saida: { eye: place(3, 91, -20), at: place(0, 91, 30), fov: 62 },
  longe: { eye: place(1.5, 88.6, 44), at: place(0, 90, -8), fov: 49 },
  banho: { eye: place(9.6, 88.4, -17.4), at: place(2.6, 87.4, -24.6), fov: 66 },
  volta: { eye: place(-4, 87.6, -20.4), at: place(0.4, 86.6, -5), fov: 66 },
  boca: { eye: place(0.8, 88.2, 33), at: place(0, 88.6, -8), fov: 55 },
  carro: { eye: place(1.5, 87.4, 20), at: place(0, 87.6, -8), fov: 55 },
  cama: { eye: place(4, 91, 11), at: place(-0.5, 86.5, -8), fov: 58 },
  cantoE: { eye: place(8, 88.5, 10), at: place(-14, 88.5, -6), fov: 60 },
  cantoD: { eye: place(-8, 88.5, 10), at: place(14, 88, -4), fov: 60 },
  alto: { eye: place(0, 101, 16), at: place(0, 84, -5), fov: 60 },
  fundo: { eye: place(-12, 88.6, -20), at: place(6, 88, 6), fov: 66 },
  saidaD: { eye: place(-1.5, 88.4, 41), at: place(20, 85, 34.5), fov: 60 },
  daBoca: { eye: place(-3, 88, 24), at: place(16, 85, 33), fov: 62 },
  lado: { eye: place(150, 96, 120), at: place(84, 72, 0), fov: 46 },
  grampo: { eye: place(106, 52, -16), at: place(106, 61, -72), fov: 62 },
  rampa: { eye: place(140, 49, -6), at: place(124, 55, -44), fov: 56 },
  mar: { eye: place(112, 70, -150), at: place(100, 66, -40), fov: 52 },
  boca: { eye: place(-3, 88, 24), at: place(16, 85, 33), fov: 62 },
  soleira: { eye: place(0, 100, 30), at: place(0, 84, 24), fov: 70 },
  longeD: { eye: place(250, 60, 60), at: place(70, 100, 0), fov: 44 },
  inteiro: { eye: place(170, 140, 170), at: place(70, 80, -4), fov: 48 }
}

const { points: LINE } = JSON.parse(fs.readFileSync(path.join(root, 'shared/lair.json'), 'utf8')).slide
const along = (at) => {
  const i = Math.min(LINE.length - 2, Math.max(0, Math.floor(at / 4.03)))
  return [0, 1, 2].map((k) => LINE[i][k] + (LINE[i + 1][k] - LINE[i][k]) * (at / 4.03 - i))
}
const ride = (at) => {
  const [a, b] = [along(at - 9), along(at + 9)]
  return { eye: [a[0], a[1] + 4.2, a[2]], at: [b[0], b[1] + 1.2, b[2]], fov: 62 }
}

if (process.argv[1] === import.meta.filename) {
  const names = take('views', 'frente,pracaZoom,praca,vila,anel,campina').split(',')
  const file = take('mesh', 'blender/out/lair/draft.mesh')
  const own = file.split(',').map((name) => open(path.join(root, name)))
  const ground = land()
  const shadow = args.includes('--plain') ? null : new Shadow([...own, ground])
  const size = take('size', '960x540').split('x').map(Number)
  const cols = Number(take('cols', 2))
  const trees = args.includes('--nude') ? [] : [woods()]
  if (args.includes('--sleeper')) trees.push(sleeper())
  const shots = names.map((name) => draw({ ...(VIEWS[name] ?? ride(Number(name.slice(1)))), pieces: [...own, ground, ...trees], shadow, size, glow: Number(take('glow', 0)) }))
  const [W, H] = size
  const layers = await Promise.all(shots.map(async ({ bytes }, i) => ({ input: await sharp(bytes, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer(), left: (i % cols) * (W + 4), top: Math.floor(i / cols) * (H + 4) })))
  const out = path.join(root, take('out', 'notes/covil/rascunho.jpg'))
  await sharp({ create: { width: cols * (W + 4), height: Math.ceil(shots.length / cols) * (H + 4), channels: 3, background: '#222' } }).composite(layers).jpeg({ quality: 90 }).toFile(out)
  console.log(out, shots.map((s) => s.count).join(' '))
}
