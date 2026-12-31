import { TAU, clamp, ease, lerp } from '../../wings/math.ts'
import type { Vapour } from '../draw/vapour.ts'
import type { Wolf } from './wolf.ts'

const SMOKE = 0
const BREATH = 1
const DUST = 2
const STRIDE = 10
const TAIL = 9
const BEAT = 1 / 45
const TONES = [[0.075, 0.1, 0.24, 0.5], [0.42, 0.56, 0.8, 0.3], [0.11, 0.1, 0.17, 0.42]] as const
const ICE = [0.5, 0.82, 1] as const

export class Mist {
  readonly most: number
  busy = 0
  readonly #puffs: Float32Array
  readonly #kind: Uint8Array
  readonly #trail = [new Float32Array(TAIL * 3), new Float32Array(TAIL * 3)]
  #next = 0
  #clock = 0
  #fresh = true
  #swift = 0

  constructor(most: number) {
    this.most = most
    this.#puffs = new Float32Array(most * STRIDE)
    this.#kind = new Uint8Array(most)
  }

  static room(most: number) {
    return most + TAIL * 2 + 4
  }

  #put(kind: number, x: number, y: number, z: number, size: number, vx: number, vy: number, vz: number, life: number) {
    const o = this.#next * STRIDE
    this.#kind[this.#next] = kind
    this.#next = (this.#next + 1) % this.most
    this.#puffs.set([x, y, z, vx, vy, vz, 0, life, size, kind === SMOKE ? 1.4 : kind === BREATH ? 2.1 : 1.7], o)
  }

  smoke(x: number, y: number, z: number, size: number, vx: number, vy: number, vz: number, life: number) {
    this.#put(SMOKE, x, y, z, size, vx, vy, vz, life)
  }

  breath(x: number, y: number, z: number, size: number, vx: number, vy: number, vz: number, life: number) {
    this.#put(BREATH, x, y, z, size, vx, vy, vz, life)
  }

  dust(x: number, y: number, z: number, size: number) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + x
      this.#put(DUST, x + Math.cos(a) * 0.4, y + 0.15, z + Math.sin(a) * 0.4, size * 0.7, Math.cos(a) * 1.7, 0.6, Math.sin(a) * 1.7, 0.75)
    }
  }

  forget() {
    this.#fresh = true
  }

  step(dt: number, wolf: Wolf) {
    const p = this.#puffs
    this.busy = 0
    for (let o = 0; o < p.length; o += STRIDE) {
      if (p[o + 6] >= p[o + 7]) continue
      p[o + 6] += dt
      this.busy++
      const drag = Math.exp(-p[o + 9] * dt)
      p[o + 3] *= drag
      p[o + 5] *= drag
      p[o + 4] = p[o + 4] * drag + 0.35 * dt
      p[o] += p[o + 3] * dt
      p[o + 1] += p[o + 4] * dt
      p[o + 2] += p[o + 5] * dt
    }
    const { eyes } = wolf.face
    if (this.#fresh || !wolf.here) {
      this.#fresh = !wolf.here
      for (let k = 0; k < 2; k++) for (let i = 0; i < TAIL; i++) this.#trail[k].set(eyes[k], i * 3)
      this.#swift = 0
      return
    }
    const first = this.#trail[0]
    const pace = dt > 0 ? Math.hypot(eyes[0][0] - first[0], eyes[0][1] - first[1], eyes[0][2] - first[2]) / Math.max(dt, this.#clock + dt) : 0
    this.#swift += (clamp((pace - 2.2) / 7, 0, 1) - this.#swift) * Math.min(1, dt * 7)
    this.#clock += dt
    if (this.#clock < BEAT) return
    this.#clock %= BEAT
    for (let k = 0; k < 2; k++) {
      this.#trail[k].copyWithin(3, 0, (TAIL - 1) * 3)
      this.#trail[k].set(eyes[k], 0)
    }
  }

  draw(vapour: Vapour, wolf: Wolf, eye: { x: number; y: number; z: number }) {
    vapour.begin()
    const p = this.#puffs
    if (this.busy) for (let i = 0; i < this.most; i++) {
      const o = i * STRIDE
      const t = p[o + 6] / p[o + 7]
      if (!(t < 1)) continue
      const kind = this.#kind[i]
      const [r, g, b, cover] = TONES[kind]
      const size = p[o + 8] * (kind === BREATH ? 0.5 + 2.1 * Math.sqrt(t) : 0.55 + 1.15 * Math.sqrt(t))
      vapour.puff(p[o], p[o + 1], p[o + 2], size, r, g, b, cover * ease(0, 0.14, t) * (1 - t) ** 1.3)
    }
    if (wolf.here) this.#eyes(vapour, wolf, eye)
    vapour.end()
  }

  #eyes(vapour: Vapour, wolf: Wolf, eye: { x: number; y: number; z: number }) {
    const { eyes, way, shut } = wolf.face
    const open = (1 - shut) * (1 - ease(0.72, 1, wolf.veil))
    if (open < 0.02) return
    for (let k = 0; k < 2; k++) {
      const [x, y, z] = eyes[k]
      const dx = eye.x - x
      const dy = eye.y - y
      const dz = eye.z - z
      const far = Math.hypot(dx, dy, dz) || 1
      const front = (dx * way[0] + dy * way[1] + dz * way[2]) / far
      const aside = ((k ? -1 : 1) * (dx * -way[2] + dz * way[0])) / far
      const seen = clamp(front * 0.9 + aside * 0.75 + 0.22, 0, 1)
      const power = open * seen * (0.75 + 0.5 * wolf.heat)
      if (power > 0.02) {
        const near = Math.min(0.3, far * 0.3) / far
        const r = clamp(far * 0.0058, 0.12, 0.62)
        const [ax, ay, az] = [x + dx * near, y + dy * near, z + dz * near]
        const k0 = power * lerp(0.5, 1.15, clamp((far - 8) / 40, 0, 1))
        vapour.glow(ax, ay, az, r, ax, ay, az, r, ICE[0] * k0, ICE[1] * k0, ICE[2] * k0)
      }
      if (this.#swift < 0.03) continue
      const trail = this.#trail[k]
      let [bx, by, bz] = [x, y, z]
      for (let i = 0; i < TAIL; i++) {
        const o = i * 3
        const t = i / TAIL
        const u = (i + 1) / TAIL
        const fade = open * this.#swift * (1 - t) ** 1.6 * 0.55
        vapour.glow(bx, by, bz, 0.085 * (1 - t * 0.8), trail[o], trail[o + 1], trail[o + 2], 0.085 * (1 - u * 0.8), ICE[0] * fade, ICE[1] * fade, ICE[2] * fade)
        bx = trail[o]
        by = trail[o + 1]
        bz = trail[o + 2]
      }
    }
  }
}
