import { clamp } from '../src/wings/math.ts'

const FOAM = [0.86, 0.9, 1]
const ASH = [0.09, 0.055, 0.16]
const FIRE = [1.5, 0.62, 0.16]
const WATER = [0.5, 0.68, 0.95]
const GLITTER = [0.7, 0.62, 1.1]

export class Fakes {
  constructor() {
    this.time = 0
    this.shots = []
    this.crowns = []
    this.rings = []
  }

  #add(x, y, z, vx, vy, vz, from, to, drag, fall, life, wait, tone, thick) {
    this.shots.push({ x, y, z, vx, vy, vz, from, to, drag, fall, life, born: this.time + wait, tone, thick })
  }

  puff = (x, y, z, vx, vy, vz, size, life, wait = 0) => this.#add(x, y, z, vx, vy, vz, size * 0.4, size, 1.7, 2.4, life, wait, FOAM, 0.75)
  drop = (x, y, z, vx, vy, vz, size, life, wait = 0) => this.#add(x, y, z, vx, vy, vz, size, size * 0.9, 0.7, 9.8, life, wait, WATER, 1)
  spark = (x, y, z, vx, vy, vz, size, life, wait = 0, fall = 6) => this.#add(x, y, z, vx, vy, vz, size, size * 0.2, 1.3, fall, life, wait, FIRE, 1)
  dust = (x, y, z, vx, vy, vz, size, life, wait = 0) => this.#add(x, y, z, vx, vy, vz, size, size * 0.3, 1.6, 0.5, life, wait, GLITTER, 1)
  ash = (x, y, z, vx, vy, vz, size, life, wait = 0, hot = false) => this.#add(x, y, z, vx, vy, vz, size * 0.35, size, 1.9, -0.5, life, wait, hot ? FIRE : ASH, 0.8)
  crown = (x, y, z, radius, height, life, wait = 0) => this.crowns.push({ x, y, z, radius, height, life, born: this.time + wait })
  ring = (x, y, z, from, to, life, wait = 0) => this.rings.push({ x, y, z, from, to, life, born: this.time + wait })
  burst = (x, y, z, power, vx = 0, vz = 0) => {
    this.crown(x, y, z, 0.55 + power * 0.62, 0.5 + power * 0.95, 0.7 + power * 0.16)
    for (let i = 0; i < 6; i++) this.puff(x, y, z, vx * 0.7 + Math.cos(i) * power, 1.2 + power, vz * 0.7 + Math.sin(i) * power, 0.3 + power * 0.3, 0.8)
  }

  update(time) {
    this.time = time
    const alive = ({ born, life }) => time < born + life
    this.shots = this.shots.filter(alive)
    this.crowns = this.crowns.filter(alive)
    this.rings = this.rings.filter(alive)
  }

  #disc(canvas, x, y, z, size, tone, alpha) {
    const { m, width, height, depth, color, camera, mood } = canvas
    const w = m[3] * x + m[7] * y + m[11] * z + m[15]
    if (w < 0.5) return
    const cx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) * 0.5 * width
    const cy = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5 * height
    const r = Math.max(0.7, (size * height * 0.5) / Math.tan((camera.fov * Math.PI) / 360) / w)
    const far = 1 - Math.exp(-w * mood.thin)
    for (let py = Math.max(0, Math.floor(cy - r)); py <= Math.min(height - 1, cy + r); py++) {
      for (let px = Math.max(0, Math.floor(cx - r)); px <= Math.min(width - 1, cx + r); px++) {
        const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) / r
        const at = py * width + px
        if (d > 1 || depth[at] < w - size * 0.5) continue
        const share = alpha * (1 - d ** 4)
        const lit = 0.72 + 0.28 * clamp((cy - py) / r, -1, 1)
        for (let k = 0; k < 3; k++) color[at * 3 + k] += (tone[k] * lit * (1 - far) + mood.haze[k] * far - color[at * 3 + k]) * share
      }
    }
  }

  paint(canvas) {
    const { time } = this
    for (const ring of this.rings) {
      const k = (time - ring.born) / ring.life
      if (k < 0) continue
      const r = ring.from + (ring.to - ring.from) * (1 - (1 - k) ** 2)
      const many = Math.min(260, 24 + Math.round(r * 5))
      for (let i = 0; i < many; i++) this.#disc(canvas, ring.x + Math.cos((i / many) * 6.283) * r, 0.05, ring.z + Math.sin((i / many) * 6.283) * r, 0.12 + ring.to * 0.02, FOAM, 0.5 * (1 - k))
    }
    for (const crown of this.crowns) {
      const k = (time - crown.born) / crown.life
      if (k < 0) continue
      const high = crown.height * 4 * k * (1 - k)
      const r = crown.radius * (0.45 + 0.55 * k)
      for (let i = 0; i < 18; i++) for (let j = 0; j < 5; j++) {
        const tall = high * (0.6 + 0.4 * Math.sin(i * 2.4)) * (j / 4)
        this.#disc(canvas, crown.x + Math.cos((i / 18) * 6.283) * r * (1 + j * 0.06), crown.y + tall, crown.z + Math.sin((i / 18) * 6.283) * r * (1 + j * 0.06), crown.radius * 0.17 * (1 - j * 0.14), FOAM, 0.8 * (1 - k * k))
      }
    }
    for (const s of this.shots) {
      const t = time - s.born
      if (t < 0) continue
      const k = t / s.life
      const go = (1 - Math.exp(-s.drag * t)) / s.drag
      this.#disc(canvas, s.x + s.vx * go, s.y + s.vy * go - 0.5 * s.fall * t * t * 0.7, s.z + s.vz * go, s.from + (s.to - s.from) * Math.sqrt(k), s.tone, s.thick * (1 - k * k))
    }
  }
}
