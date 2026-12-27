import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { PerspectiveCamera } from 'three/webgpu'
import { openPack } from '../src/hunt/draw/pack.ts'
import { Heap, HEAD, TONES } from '../src/hunt/draw/heap.ts'
import { Puppet, RIP } from '../src/hunt/draw/puppet.ts'
import { COATS, dye } from '../src/hunt/draw/coats.ts'

const root = path.resolve(import.meta.dirname, '..')
export const shelf = (part = false) => {
  const file = (name) => fs.readFileSync(part && fs.existsSync(path.join(root, 'notes/cacadores', name.replace('hunt/fleet', 'fleet.part'))) ? path.join(root, 'notes/cacadores', name.replace('hunt/fleet', 'fleet.part')) : path.join(root, 'public/assets', name))
  return {
    json: async (name) => JSON.parse(file(name)),
    binary: async (name) => {
      const raw = file(name)
      return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
    }
  }
}

const curve = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
export const hex = (text, gain = 1) => [1, 3, 5].map((i) => curve(parseInt(text.slice(i, i + 2), 16) / 255) * gain)
const unit = (v) => {
  const n = Math.hypot(...v) || 1
  return v.map((x) => x / n)
}

export const MOODS = {
  dia: { night: 0, sun: unit([0.45, 0.72, 0.5]), light: hex('#fff2df', 0.98), low: hex('#5a3fd0', 0.6), high: hex('#86a4ff', 0.66), crease: hex('#7a45d8'), top: hex('#3f8df0'), line: hex('#cfeaff'), sea: hex('#2fa9d6'), haze: hex('#bfe2ff'), thin: 0.0006 },
  noite: { night: 1, sun: unit([0.62, 0.36, 0.7]), light: hex('#a9cbff', 0.62), low: hex('#2743c0', 0.42), high: hex('#6f9bff', 0.42), crease: hex('#3f4fd0'), top: hex('#0b1550'), line: hex('#2f5490'), sea: hex('#1a3466'), haze: hex('#2c4a86'), thin: 0.0022 },
  tarde: { night: 0.2, sun: unit([-0.6, 0.34, 0.5]), light: hex('#ffd9a8', 1), low: hex('#5a32b0', 0.55), high: hex('#a07fe0', 0.55), crease: hex('#7a3fb8'), top: hex('#7a62c8'), line: hex('#ffc29a'), sea: hex('#4a86b8'), haze: hex('#e8b8b0'), thin: 0.0008 }
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const screen = new Float64Array(9)

export class Canvas {
  constructor(width, height, mood = MOODS.dia) {
    this.width = width
    this.height = height
    this.mood = mood
    this.color = new Float32Array(width * height * 3)
    this.depth = new Float32Array(width * height)
    this.camera = new PerspectiveCamera(45, width / height, 0.1, 6000)
    this.sea = 0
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
    this.m = Float64Array.from(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements)
    this.eye = eye
    this.triangles = 0
    this.clear()
    return this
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
        if (this.sea !== null && dy < -1e-4) {
          const t = (this.sea - this.eye[1]) / dy
          if (t > 0) {
            const wx = this.eye[0] + dx * t
            const wz = this.eye[2] + dz * t
            const far = 1 - Math.exp(-t * n * mood.thin * 2)
            const stripe = (Math.sin(wx * 0.11 + Math.sin(wz * 0.07) * 2) * Math.sin(wz * 0.13) > 0.72 ? 0.1 : 0) * (1 - far)
            for (let k = 0; k < 3; k++) color[o + k] = (mood.sea[k] + stripe * 0.5) * (1 - far) + mood.haze[k] * far
            depth[y * width + x] = t
            continue
          }
        }
        const up = Math.min(1, Math.max(0, (dy / n) * 1.6)) ** 0.6
        for (let k = 0; k < 3; k++) color[o + k] = mood.line[k] * (1 - up) + mood.top[k] * up
      }
    }
  }

  triangle(p, n, tone, ao, glow, warm, burn = null, gone = 0, rip = 0) {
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
    if (area >= -1e-9) return
    const x0 = Math.max(0, Math.floor(Math.min(s[0], s[3], s[6])))
    const x1 = Math.min(width - 1, Math.ceil(Math.max(s[0], s[3], s[6])))
    const y0 = Math.max(0, Math.floor(Math.min(s[1], s[4], s[7])))
    const y1 = Math.min(height - 1, Math.ceil(Math.max(s[1], s[4], s[7])))
    if (x0 > x1 || y0 > y1) return
    this.triangles++
    const { sun, light, low, high, crease, haze, thin, night } = mood
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const a = ((s[3] - px) * (s[7] - py) - (s[6] - px) * (s[4] - py)) / area
        const b = ((s[6] - px) * (s[1] - py) - (s[0] - px) * (s[7] - py)) / area
        const c = 1 - a - b
        if (a < 0 || b < 0 || c < 0) continue
        const w = 1 / (a / s[2] + b / s[5] + c / s[8])
        const at = y * width + x
        if (w >= depth[at]) continue
        const ka = (a / s[2]) * w
        const kb = (b / s[5]) * w
        const kc = (c / s[8]) * w
        let ember = 0
        if (burn) {
          const order = burn[0] * ka + burn[1] * kb + burn[2] * kc
          if (order < Math.max(gone, rip)) continue
          if (gone > 0) ember = smooth(0.12, 0.0, order - gone)
        }
        depth[at] = w
        let nx = n[0] * ka + n[3] * kb + n[6] * kc
        let ny = n[1] * ka + n[4] * kb + n[7] * kc
        let nz = n[2] * ka + n[5] * kb + n[8] * kc
        const size = Math.hypot(nx, ny, nz) || 1
        nx /= size
        ny /= size
        nz /= size
        const open = ao[0] * ka + ao[1] * kb + ao[2] * kc
        const lamp = (warm[0] * ka + warm[1] * kb + warm[2] * kc) * (0.2 + 0.8 * night)
        const lit = smooth(-0.06, 0.42, nx * sun[0] + ny * sun[1] + nz * sun[2])
        const up = (ny * 0.5 + 0.5) ** 2
        const grey = tone[0] * 0.2126 + tone[1] * 0.7152 + tone[2] * 0.0722
        const veil = 0.4 * (1 - lit)
        const far = 1 - Math.exp(-w * thin)
        for (let k = 0; k < 3; k++) {
          const shade = (low[k] * (1 - up) + high[k] * up) * (1 - 0.6 * lit) * (crease[k] * (1 - open) + open)
          const body = tone[k] * (1 - veil) + grey * veil
          const value = tone[k] * light[k] * lit * 0.86 + body * shade + tone[k] * Math.max(0, glow) + tone[k] * WARM[k] * lamp + EMBER[k] * ember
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

const WARM = [2.6, 1.35, 0.42]
const EMBER = [2.2, 0.7, 0.08]
const enliven = (r, g, b) => {
  const grey = Math.max(0.0004, r * 0.2126 + g * 0.7152 + b * 0.0722)
  const lifted = grey ** 0.82
  return [r, g, b].map((c) => Math.min(0.96, Math.max(0, lifted + ((c * lifted) / grey - lifted) * 1.25)))
}

export async function openStudio(part = false) {
  const pack = await openPack(shelf(part))
  const heap = new Heap(48)
  const coats = {}
  for (const [name, coat] of Object.entries(COATS)) {
    coats[name] = heap.take(TONES)
    dye(coat, heap.data, coats[name] * 4)
  }
  const make = (kind, coat) => new Puppet(heap, kind, pack.meta.kinds[kind], coats[coat])
  return { pack, heap, coats, make }
}

const p = new Float32Array(9)
const n = new Float32Array(9)
const ao = new Float32Array(3)
const warm = new Float32Array(3)
const burn = new Float32Array(3)
const spot = new Float32Array(6)

export function paint(canvas, { pack, heap }, puppets, { level = 0, time = 0, parts = null } = {}) {
  const { threads, seams, meta } = pack
  const { data } = heap
  let count = 0
  for (const puppet of puppets) {
    puppet.aim()
    puppet.write()
    const head = puppet.start * 4
    const [x, y, z, size] = data.subarray(head, head + 4)
    const [qx, qy, qz, qw] = data.subarray(head + 4, head + 8)
    const [fill, gust, looks, lamp, coat, line] = data.subarray(head + 8, head + 14)
    const holes = Math.floor(looks / RIP)
    const burnt = looks - holes * RIP
    const bones = head + HEAD * 4
    const spin = (vx, vy, vz, out, o, k) => {
      const tx = 2 * (qy * vz - qz * vy)
      const ty = 2 * (qz * vx - qx * vz)
      const tz = 2 * (qx * vy - qy * vx)
      out[o] = (vx + qw * tx + qy * tz - qz * ty) * k
      out[o + 1] = (vy + qw * ty + qz * tx - qx * tz) * k
      out[o + 2] = (vz + qw * tz + qx * ty - qy * tx) * k
    }
    const shown = (parts ?? puppet.shown ?? Object.keys(puppet.model.parts)).filter((name) => puppet.model.parts[name])
    for (const name of shown) {
      const [first, chunks] = puppet.model.parts[name][Math.min(level, puppet.model.parts[name].length - 1)]
      for (let t = first * 32; t < (first + chunks) * 32; t++) {
        if (seams[t * 4] === seams[t * 4 + 1]) continue
        count++
        let zone = 0
        let burning = false
        for (let c = 0; c < 3; c++) {
          const v = seams[t * 4 + c] * 4
          const w0 = threads[v]
          const w1 = threads[v + 1]
          const w2 = threads[v + 2]
          const w3 = threads[v + 3]
          let fx = (w2 & 255) / 127.5 - 1
          let fz = ((w2 >>> 8) & 255) / 127.5 - 1
          const fy = 1 - Math.abs(fx) - Math.abs(fz)
          const fold = Math.max(0, -fy)
          fx -= Math.sign(fx) * fold
          fz -= Math.sign(fz) * fold
          let sx = ((w0 & 65535) - 32768) / meta.unit
          let sy = ((w0 >>> 16) - 32768) / meta.unit
          let sz = ((w1 & 65535) - 32768) / meta.unit
          const belly = (((w3 >>> 8) & 255) - 128) / meta.belly
          if (belly) {
            const push = (belly * (fill - 0.6 + gust * Math.sin(time * 5.2 + sz * 1.9 - sy * 1.3 + sx * 0.8))) / (Math.hypot(fx, fy, fz) || 1)
            sx += fx * push
            sy += fy * push
            sz += fz * push
          }
          const share = ((w2 >>> 16) & 255) / 255
          const a = bones + ((w1 >>> 16) & 255) * 12
          const b = bones + (w1 >>> 24) * 12
          const o = spot
          for (let r = 0; r < 3; r++) {
            const m0 = data[a + r * 4] * share + data[b + r * 4] * (1 - share)
            const m1 = data[a + r * 4 + 1] * share + data[b + r * 4 + 1] * (1 - share)
            const m2 = data[a + r * 4 + 2] * share + data[b + r * 4 + 2] * (1 - share)
            const m3 = data[a + r * 4 + 3] * share + data[b + r * 4 + 3] * (1 - share)
            o[r] = m0 * sx + m1 * sy + m2 * sz + m3
            o[r + 3] = m0 * fx + m1 * fy + m2 * fz
          }
          spin(o[0], o[1], o[2], p, c * 3, Math.abs(size))
          p[c * 3] += x
          p[c * 3 + 1] += y
          p[c * 3 + 2] += z
          spin(o[3], o[4], o[5], n, c * 3, 1)
          ao[c] = (w2 >>> 24) / 255
          warm[c] = (((w3 >>> 16) & 255) / 255) * lamp
          const order = w3 >>> 24
          burn[c] = order / 250
          if (order < 255) burning = true
          zone = w3 & 255
        }
        const k = (coat + zone) * 4
        let tone = [data[k], data[k + 1], data[k + 2]]
        const mid = (p[1] + p[4] + p[7]) / 3
        if (line - mid > 0 && line > -1000) tone = tone.map((v, i) => v * 0.45 + [0.03, 0.2, 0.3][i] * 0.55)
        canvas.triangle(p, n, enliven(...tone), ao, data[k + 3] * lamp, warm, burning && looks > 0 ? burn : null, burnt, holes * 0.01)
      }
    }
  }
  return count
}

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
