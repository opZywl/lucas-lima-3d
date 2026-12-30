import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { Group, PerspectiveCamera } from 'three/webgpu'
import { Stage } from '../src/wings/draw/stage.ts'
import { COLUMNS, SIGNS_AT } from '../src/wings/draw/board.ts'
import { BEND, CLOSE, GRIP, SCALE, WRAP } from '../src/wings/draw/signs.ts'
import { ownSkin } from './dragoes.skin.mjs'

const root = process.cwd()
const shelf = process.env.ZOO ? path.resolve(root, process.env.ZOO) : null
const file = (name) => {
  const own = shelf && path.join(shelf, name)
  return fs.readFileSync(own && fs.existsSync(own) ? own : path.join(root, 'public/assets', name))
}
export const assets = {
  json: async (name) => JSON.parse(file(name)),
  binary: async (name) => {
    const raw = file(name)
    return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
  }
}

const curve = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
export const hex = (text, gain = 1) => [1, 3, 5].map((i) => curve(parseInt(text.slice(i, i + 2), 16) / 255) * gain)
const unit = (v) => {
  const n = Math.hypot(...v) || 1
  return v.map((x) => x / n)
}

export const MOODS = {
  dia: { sun: unit([0.45, 0.72, 0.5]), light: hex('#fff2df', 0.98), low: hex('#5a3fd0', 0.6), high: hex('#86a4ff', 0.66), crease: hex('#7a45d8'), top: hex('#3f8df0'), line: hex('#cfeaff'), sea: hex('#2fa9d6'), haze: hex('#bfe2ff'), thin: 0.0006 },
  noite: { sun: unit([0.62, 0.36, 0.7]), light: hex('#a9cbff', 0.8), low: hex('#2743c0', 0.5), high: hex('#6f9bff', 0.5), crease: hex('#3f4fd0'), top: hex('#0b1550'), line: hex('#3f6cb8'), sea: hex('#20407c'), haze: hex('#3a5ea8'), thin: 0.0016, clear: 0.3 },
  nevoa: { sun: unit([0.45, 0.72, 0.5]), light: hex('#f4ecff', 0.7), low: hex('#7a86c8', 0.6), high: hex('#c9d6f4', 0.62), crease: hex('#6a6ab8'), top: hex('#b9c6de'), line: hex('#d6deea'), sea: hex('#8fa9bd'), haze: hex('#cdd7e4'), thin: 0.006, clear: 0.4 },
  tarde: { sun: unit([-0.6, 0.34, 0.5]), light: hex('#ffd9a8', 1), low: hex('#5a32b0', 0.55), high: hex('#a07fe0', 0.55), crease: hex('#7a3fb8'), top: hex('#7a62c8'), line: hex('#ffc29a'), sea: hex('#4a86b8'), haze: hex('#e8b8b0'), thin: 0.0002 }
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export class Shadow {
  constructor(sun, at, reach, size = 1400) {
    const l = Math.hypot(sun[2], sun[0]) || 1
    this.w = sun
    this.u = [sun[2] / l, 0, -sun[0] / l]
    this.v = [this.w[1] * this.u[2] - this.w[2] * this.u[1], this.w[2] * this.u[0] - this.w[0] * this.u[2], this.w[0] * this.u[1] - this.w[1] * this.u[0]]
    this.at = at
    this.reach = reach
    this.size = size
    this.map = new Float32Array(size * size).fill(-Infinity)
    this.mood = { sun }
  }

  spot(x, y, z, out, o) {
    const { u, v, w, at, reach, size } = this
    const dx = x - at[0]
    const dy = y - at[1]
    const dz = z - at[2]
    out[o] = ((dx * u[0] + dy * u[1] + dz * u[2]) / reach + 1) * 0.5 * size
    out[o + 1] = ((dx * v[0] + dy * v[1] + dz * v[2]) / reach + 1) * 0.5 * size
    out[o + 2] = dx * w[0] + dy * w[1] + dz * w[2]
  }

  triangle(p) {
    const s = cast
    const { size, map } = this
    for (let i = 0; i < 3; i++) this.spot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], s, i * 3)
    const area = (s[3] - s[0]) * (s[7] - s[1]) - (s[6] - s[0]) * (s[4] - s[1])
    if (Math.abs(area) < 1e-9) return
    const x0 = Math.max(0, Math.floor(Math.min(s[0], s[3], s[6]) - 0.5))
    const x1 = Math.min(size - 1, Math.ceil(Math.max(s[0], s[3], s[6])))
    const y0 = Math.max(0, Math.floor(Math.min(s[1], s[4], s[7]) - 0.5))
    const y1 = Math.min(size - 1, Math.ceil(Math.max(s[1], s[4], s[7])))
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5
      const py = y + 0.5
      const a = ((s[3] - px) * (s[7] - py) - (s[6] - px) * (s[4] - py)) / area
      const b = ((s[6] - px) * (s[1] - py) - (s[0] - px) * (s[7] - py)) / area
      const c = 1 - a - b
      if (a < -0.02 || b < -0.02 || c < -0.02) continue
      const d = a * s[2] + b * s[5] + c * s[8]
      if (d > map[y * size + x]) map[y * size + x] = d
    }
  }

  lit(x, y, z, slack = 0.16) {
    const { size, map } = this
    this.spot(x, y, z, cast, 0)
    const fx = cast[0] - 0.5
    const fy = cast[1] - 0.5
    const d = cast[2] + slack
    const ix = Math.floor(fx)
    const iy = Math.floor(fy)
    if (ix < 1 || iy < 1 || ix > size - 3 || iy > size - 3) return 1
    let sum = 0
    for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) if (map[(iy + j) * size + ix + i] <= d) sum++
    return sum / 16
  }
}

const cast = new Float64Array(9)

export class Canvas {
  constructor(width, height, mood = MOODS.dia) {
    this.width = width
    this.height = height
    this.mood = mood
    this.color = new Float32Array(width * height * 3)
    this.depth = new Float32Array(width * height)
    this.camera = new PerspectiveCamera(45, width / height, 0.1, 6000)
    this.triangles = 0
  }

  look(eye, at, fov = 45) {
    const { camera } = this
    camera.fov = fov
    camera.position.set(...eye)
    camera.up.set(0, 1, 0)
    camera.lookAt(...at)
    camera.updateMatrixWorld()
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    camera.updateProjectionMatrix()
    const p = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements
    this.m = Float64Array.from(p)
    this.eye = eye
    this.clear()
  }

  clear() {
    const { width, height, color, depth, mood, camera } = this
    depth.fill(Infinity)
    const e = camera.matrixWorld.elements
    const tall = Math.tan((camera.fov * Math.PI) / 360)
    const wide = tall * camera.aspect
    for (let y = 0; y < height; y++) {
      const v = (1 - (2 * (y + 0.5)) / height) * tall
      for (let x = 0; x < width; x++) {
        const u = ((2 * (x + 0.5)) / width - 1) * wide
        const dx = e[0] * u + e[4] * v - e[8]
        const dy = e[1] * u + e[5] * v - e[9]
        const dz = e[2] * u + e[6] * v - e[10]
        const n = Math.hypot(dx, dy, dz)
        const o = (y * width + x) * 3
        if (dy < -1e-4 && this.sea !== null) {
          const t = ((this.sea ?? 0) - this.eye[1]) / dy
          if (t > 0) {
            const wx = this.eye[0] + dx * t
            const wz = this.eye[2] + dz * t
            const far = 1 - Math.exp(-t * n * mood.thin * 2)
            if (this.floor) {
              const line = (v) => { const d = Math.abs(v / 5 - Math.round(v / 5)) * 5; return Math.max(0, 1 - d / (0.05 + t * n * 0.0012)) }
              const mark = Math.max(line(wx), line(wz)) * 0.16 * Math.exp(-t * n * 0.012)
              const grit = (Math.sin(wx * 7.3 + Math.sin(wz * 5.1) * 3) * Math.sin(wz * 6.7 + Math.sin(wx * 4.3) * 2)) * 0.03 * Math.exp(-t * n * 0.03)
              const lit = (this.shadow ? this.shadow.lit(wx, this.sea, wz, 0.05) : 1) * 0.72 + 0.28
              for (let k = 0; k < 3; k++) color[o + k] = (this.floor[k] * (1 + mark * 2 + grit * 4) * (0.55 * mood.light[k] * 1.8 * (lit - 0.28) / 0.72 + 0.45 * mood.high[k])) * (1 - far) + mood.haze[k] * far
              depth[y * width + x] = t
              continue
            }
            const stripe = (Math.sin(wx * 0.11 + Math.sin(wz * 0.07) * 2) * Math.sin(wz * 0.13) > 0.72 ? 0.12 : 0) * (1 - far)
            for (let k = 0; k < 3; k++) color[o + k] = (mood.sea[k] + stripe) * (1 - far) + mood.haze[k] * far
            depth[y * width + x] = t
            continue
          }
        }
        const up = Math.min(1, Math.max(0, (dy / n) * 1.6)) ** 0.6
        for (let k = 0; k < 3; k++) color[o + k] = mood.line[k] * (1 - up) + mood.top[k] * up
      }
    }
  }

  triangle(p, n, tone, ao, glow, flat = 0, own = null) {
    const { m, width, height, depth, color, mood } = this
    const s = screen
    for (let i = 0; i < 3; i++) {
      const x = p[i * 3]
      const y = p[i * 3 + 1]
      const z = p[i * 3 + 2]
      const w = m[3] * x + m[7] * y + m[11] * z + m[15]
      if (w < 0.05) return
      s[i * 3] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) * 0.5 * width
      s[i * 3 + 1] = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5 * height
      s[i * 3 + 2] = w
    }
    const area = (s[3] - s[0]) * (s[7] - s[1]) - (s[6] - s[0]) * (s[4] - s[1])
    if (area >= -1e-9 && !flat) return
    if (Math.abs(area) < 1e-9) return
    const x0 = Math.max(0, Math.floor(Math.min(s[0], s[3], s[6])))
    const x1 = Math.min(width - 1, Math.ceil(Math.max(s[0], s[3], s[6])))
    const y0 = Math.max(0, Math.floor(Math.min(s[1], s[4], s[7])))
    const y1 = Math.min(height - 1, Math.ceil(Math.max(s[1], s[4], s[7])))
    if (x0 > x1 || y0 > y1) return
    this.triangles++
    const { sun, light, low, high, crease, haze, thin } = mood
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const a = ((s[3] - px) * (s[7] - py) - (s[6] - px) * (s[4] - py)) / area
        const b = ((s[6] - px) * (s[1] - py) - (s[0] - px) * (s[7] - py)) / area
        const c = 1 - a - b
        if (a < 0 || b < 0 || c < 0) continue
        const q = a / s[2] + b / s[5] + c / s[8]
        const w = 1 / q
        const at = y * width + x
        if (w >= depth[at]) continue
        depth[at] = w
        const ka = (a / s[2]) * w
        const kb = (b / s[5]) * w
        const kc = (c / s[8]) * w
        let nx = n[0] * ka + n[3] * kb + n[6] * kc
        let ny = n[1] * ka + n[4] * kb + n[7] * kc
        let nz = n[2] * ka + n[5] * kb + n[8] * kc
        const size = Math.hypot(nx, ny, nz) || 1
        nx /= size
        ny /= size
        nz /= size
        const open = ao[0] * ka + ao[1] * kb + ao[2] * kc
        if (own) {
          const { eye } = this
          const { bare } = own
          const vx = eye[0] - (p[0] * ka + p[3] * kb + p[6] * kc)
          const vy = eye[1] - (p[1] * ka + p[4] * kb + p[7] * kc)
          const vz = eye[2] - (p[2] * ka + p[5] * kb + p[8] * kc)
          const long = Math.hypot(vx, vy, vz) || 1
          for (let k = 0; k < 3; k++) seat[k] = bare[k] * ka + bare[3 + k] * kb + bare[6 + k] * kc
          if (globalThis.CLAY) {
            const lit = Math.max(0, nx * mood.sun[0] + ny * mood.sun[1] + nz * mood.sun[2]) * (this.shadow ? this.shadow.lit(eye[0] - vx + nx * 0.12, eye[1] - vy + ny * 0.12, eye[2] - vz + nz * 0.12) : 1)
            const soft = 0.5 + 0.5 * ny
            const tone = own.kind === 7 ? [1, 0.8, 0.1] : own.kind === 10 ? [0.62, 0.5, 0.4] : own.kind === 2 ? [0.5, 0.35, 0.45] : own.kind === 3 ? [0.25, 0.25, 0.3] : [0.5, 0.52, 0.56]
            const dark = own.kind === 7 ? 1 : own.kind === 2 || own.kind === 9 ? 1 : Math.min(1, open * 2) * 0.7 + 0.3 + Math.max(0, open * 2 - 1) * 0.5
            for (let k = 0; k < 3; k++) color[at * 3 + k] = tone[k] * (0.12 + 0.2 * soft + 0.75 * lit) * dark
            continue
          }
          mood.shade = this.shadow ? this.shadow.lit(eye[0] - vx + nx * 0.12, eye[1] - vy + ny * 0.12, eye[2] - vz + nz * 0.12) : 1
          ownSkin(own.kind, seat, [nx, ny, nz], [vx / long, vy / long, vz / long], open, own.signs, mood, own.eye, w, shade3)
          const far = 1 - Math.exp(-w * thin)
          for (let k = 0; k < 3; k++) color[at * 3 + k] = shade3[k] * (1 - far) + haze[k] * far
          continue
        }
        const cover = this.shadow ? this.shadow.lit(p[0] * ka + p[3] * kb + p[6] * kc + nx * 0.12, p[1] * ka + p[4] * kb + p[7] * kc + ny * 0.12, p[2] * ka + p[5] * kb + p[8] * kc + nz * 0.12) : 1
        const lit = smooth(-0.06, 0.42, nx * sun[0] + ny * sun[1] + nz * sun[2]) * cover
        const up = (ny * 0.5 + 0.5) ** 2
        const grey = tone[0] * 0.2126 + tone[1] * 0.7152 + tone[2] * 0.0722
        const veil = 0.4 * (1 - lit)
        const far = 1 - Math.exp(-w * thin)
        let sheen = 0
        if (glow < 0) {
          const { eye } = this
          const vx = eye[0] - (p[0] * ka + p[3] * kb + p[6] * kc)
          const vy = eye[1] - (p[1] * ka + p[4] * kb + p[7] * kc)
          const vz = eye[2] - (p[2] * ka + p[5] * kb + p[8] * kc)
          sheen = smooth(0.42, 0.96, 1 - Math.max(0, (nx * vx + ny * vy + nz * vz) / (Math.hypot(vx, vy, vz) || 1))) * (0.7 + ny * 0.3) * -glow
        }
        for (let k = 0; k < 3; k++) {
          const shade = (low[k] * (1 - up) + high[k] * up) * (1 - 0.6 * lit) * (crease[k] * (1 - open) + open)
          const body = tone[k] * (1 - veil) + grey * veil
          const value = tone[k] * light[k] * lit * 0.86 + body * shade + tone[k] * Math.max(0, glow) + SHEEN[k] * sheen
          color[at * 3 + k] = value * (1 - far) + haze[k] * far
        }
      }
    }
  }

  async image(scale = 1) {
    const { width, height, color } = this
    const out = Buffer.alloc(width * height * 3)
    for (let i = 0; i < out.length; i++) {
      const c = Math.min(1, Math.max(0, color[i]))
      out[i] = Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255)
    }
    const img = sharp(out, { raw: { width, height, channels: 3 } })
    return scale === 1 ? img : sharp(await img.png().toBuffer()).resize(Math.round(width * scale), Math.round(height * scale))
  }
}

const screen = new Float64Array(9)
const seat = [0, 0, 0]
const shade3 = [0, 0, 0]
const bare = new Float32Array(9)
const LIT_KINDS = new Set()
const SHEEN = [0.3, 0.2, 1]
const enliven = (r, g, b) => {
  const grey = Math.max(0.0004, r * 0.2126 + g * 0.7152 + b * 0.0722)
  const lifted = grey ** 0.82
  return [r, g, b].map((c) => Math.min(0.96, Math.max(0, lifted + ((c * lifted) / grey - lifted) * 1.25)))
}

export async function openStudio({ tier = 'high', ctx = {} } = {}) {
  const camera = new PerspectiveCamera(45, 16 / 9, 0.1, 6000)
  const parent = new Group()
  const full = { assets, camera, quality: { tier }, car: { position: { x: 0, y: -900, z: 0 } }, ...ctx }
  const stage = await Stage.open(full, parent)
  const runs = []
  const push = stage.flock.push.bind(stage.flock)
  stage.flock.push = (row, run) => {
    runs.push([row, run])
    push(row, run)
  }
  const begin = stage.begin.bind(stage)
  stage.begin = () => {
    runs.length = 0
    begin()
  }
  return { stage, runs, ctx: full, camera }
}

const p = new Float32Array(9)
const n = new Float32Array(9)
const ao = new Float32Array(3)

export function paintFlock(canvas, { stage, runs }) {
  const { board, zoo } = stage
  const threads = zoo.threads.image.data
  const seams = zoo.seams.image.data
  const { unit: scale, shut } = zoo.meta
  const { data } = board
  let count = 0
  for (const [row, [first, chunks]] of runs) {
    const start = board.start(row)
    const at = start + 106 * 4
    const [x, y, z, size] = data.subarray(at, at + 4)
    const [qx, qy, qz, qw] = data.subarray(at + 4, at + 8)
    const shutting = data[at + 8] / shut
    const signs_ = start + (COLUMNS + SIGNS_AT) * 4
    const line = data[at + 9]
    const wet = data[at + 10]
    const wide = Math.max(wet - 1, 0.045)
    const spin = (vx, vy, vz, out, o, k) => {
      const tx = 2 * (qy * vz - qz * vy)
      const ty = 2 * (qz * vx - qx * vz)
      const tz = 2 * (qx * vy - qy * vx)
      out[o] = (vx + qw * tx + qy * tz - qz * ty) * k
      out[o + 1] = (vy + qw * ty + qz * tx - qx * tz) * k
      out[o + 2] = (vz + qw * tz + qx * ty - qy * tx) * k
    }
    for (let t = first * 32; t < (first + chunks) * 32; t++) {
      if (seams[t * 4] === seams[t * 4 + 1]) continue
      count++
      let zone = 0
      for (let c = 0; c < 3; c++) {
        const v = seams[t * 4 + c] * 4
        const w0 = threads[v]
        const w1 = threads[v + 1]
        const w2 = threads[v + 2]
        const w3 = threads[v + 3]
        const sort = (w3 & 255) - 15
        const closing = sort <= 0 ? shutting : data[signs_ + (sort > 21 ? CLOSE + 3 : sort > 20 ? CLOSE + 2 : sort > 12 ? GRIP + ((sort - 13) >> 1) : sort > 10 ? CLOSE + 1 : CLOSE)] / shut
        const sx = ((w0 & 65535) - 32768) / scale + (((w3 >>> 8) & 255) - 128) * closing
        const sy = ((w0 >>> 16) - 32768) / scale + (((w3 >>> 16) & 255) - 128) * closing
        const sz = ((w1 & 65535) - 32768) / scale + ((w3 >>> 24) - 128) * closing
        const share = ((w2 >>> 16) & 255) / 255
        bare[c * 3] = ((w0 & 65535) - 32768) / scale
        bare[c * 3 + 1] = ((w0 >>> 16) - 32768) / scale
        bare[c * 3 + 2] = ((w1 & 65535) - 32768) / scale
        const [a, b] = [(w1 >>> 16) & 255, w1 >>> 24].map((bone) => start + (bone & 31) * 12 + (bone >> 5) * COLUMNS * 4)
        let fx = (w2 & 255) / 127.5 - 1
        let fz = ((w2 >>> 8) & 255) / 127.5 - 1
        let fy = 1 - Math.abs(fx) - Math.abs(fz)
        const fold = Math.max(0, -fy)
        fx -= Math.sign(fx) * fold
        fz -= Math.sign(fz) * fold
        if (sort > 12 && sort < 21) {
          const long = Math.hypot(((w3 >>> 8) & 255) - 128, ((w3 >>> 16) & 255) - 128, (w3 >>> 24) - 128)
          const turn = Math.min(Math.sqrt((long / shut) * SCALE * BEND), WRAP) * closing * shut
          const [c, s] = [Math.cos(turn), Math.sin(turn)]
          ;[fy, fz] = [fy * c + fz * s, fz * c - fy * s]
        }
        const o = spot
        for (let r = 0; r < 3; r++) {
          const m0 = data[a + r * 4] * share + data[b + r * 4] * (1 - share)
          const m1 = data[a + r * 4 + 1] * share + data[b + r * 4 + 1] * (1 - share)
          const m2 = data[a + r * 4 + 2] * share + data[b + r * 4 + 2] * (1 - share)
          const m3 = data[a + r * 4 + 3] * share + data[b + r * 4 + 3] * (1 - share)
          o[r] = m0 * sx + m1 * sy + m2 * sz + m3
          o[r + 3] = m0 * fx + m1 * fy + m2 * fz
        }
        spin(o[0], o[1], o[2], p, c * 3, size)
        p[c * 3] += x
        p[c * 3 + 1] += y
        p[c * 3 + 2] += z
        spin(o[3], o[4], o[5], n, c * 3, 1)
        ao[c] = (w2 >>> 24) / 255
        zone = w3 & 255
      }
      const sort = zone - 15
      const kind = sort > 22 ? 8 : sort > 12 ? (sort < 21 && sort % 2 === 0 ? 10 : 1) : sort === 11 ? 2 : sort === 12 ? 9 : sort
      if (kind > 0 && !LIT_KINDS.has(kind)) {
        const signs = start + (COLUMNS + SIGNS_AT) * 4
        canvas.triangle(p, n, null, ao, 0, 0, { kind, bare, signs: data.subarray(signs, signs + 52), eye: zoo.meta.species.breu.tips.eye })
        continue
      }
      zone &= 15
      const c = start + (96 + zone) * 4
      let tone = [data[c], data[c + 1], data[c + 2]]
      const mid = (p[1] + p[4] + p[7]) / 3
      if (line - mid > -wide * 1.4) {
        const deep = smooth(0, wide * 4.4, line - mid) * 0.4 + 0.45
        tone = tone.map((v, i) => v * (1 - deep) + [0.05, 0.44, 0.47][i] * deep)
        const foam = smooth(wide, wide * 0.62, Math.abs(line - mid))
        tone = tone.map((v) => v * (1 - foam) + 0.9 * foam)
      }
      canvas.triangle(p, n, enliven(...tone), ao, data[c + 3] - 1)
    }
  }
  return count
}
const spot = new Float32Array(6)

export async function sheet(images, columns, out, gap = 4) {
  const metas = await Promise.all(images.map(async (image) => {
    const buffer = await image.png().toBuffer()
    const { width, height } = await sharp(buffer).metadata()
    return { buffer, width, height }
  }))
  const { width, height } = metas[0]
  const rows = Math.ceil(images.length / columns)
  fs.mkdirSync(path.dirname(path.resolve(root, out)), { recursive: true })
  await sharp({ create: { width: columns * (width + gap) - gap, height: rows * (height + gap) - gap, channels: 3, background: '#1a1a22' } })
    .composite(metas.map(({ buffer }, i) => ({ input: buffer, left: (i % columns) * (width + gap), top: Math.floor(i / columns) * (height + gap) })))
    .jpeg({ quality: 88 })
    .toFile(path.resolve(root, out))
}
