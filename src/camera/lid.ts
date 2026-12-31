import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { CarState } from '../types'
import { bulkOf, slant } from './cut.ts'
import type { Veils } from './veil.ts'

const ACROSS = [-1, -0.6, -0.2, 0.2, 0.6, 1]
const ALONG = [0.15, 0.32, 0.5, 0.68, 0.84, 1, 1.12, 1.25, 1.4, 1.55, 1.7, 1.85, 2]
const BEHIND = [1, 0.65, 0.3]
const RISES = [0.1, 0.2, 0.3, 0.45, 0.65, 0.95, 1.4]
const BANKS = [-0.8, -0.45, -0.2, 0.2, 0.45, 0.8]
const POINTS = [[0, 1.3, 0], [0, 2.4, 0.3], [-0.85, 1, 0], [0.85, 1, 0], [0, 0.9, 1.6], [0, 0.9, -1.6]]
const [MIDDLE, TOP] = POINTS
const MANY = 2
export const MOST = 4
export const LOST = 10
const SEAT = 1.3
const NEXT = 1.2
const FARTHEST = 85
const STEEPEST = 1.5
const STRIDES = [1, 2, 3.2, 4.8, 7, 10, 14, 19, 26, 34, 44, 56]
const FILM = 0.35
const BEFORE = 3.4
const PATIENCE = 0.1
const HOLD = 1.4
const OPENING = 0.28
const CLOSING = 0.5
const HIGH = 0.2
const LENS = 5
const AROUND = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
const LEAST = 0.2
const { clamp, damp, lerp, smoothstep } = MathUtils

export class Lid {
  open = 0
  veiled = false
  readonly #veils: Veils
  readonly #solid: (from: Vector3, to: Vector3) => number
  readonly #height: (x: number, z: number) => number
  readonly #floor: (x: number, y: number, z: number) => number
  readonly #pose = new Quaternion()
  #afloat = false
  #aspect = 1
  readonly #soils = new Float32Array(ACROSS.length * (ALONG.length * 2 + BEHIND.length) * 3)
  #size = 0
  #want = false
  #wait = 0
  #calm = 0
  #rise = RISES[1]
  #bank = 0
  #bestRise = 0
  #bestBank = 0
  #least = 0
  #lift = 0
  #dx = 0
  #dy = 0
  #dz = 0
  #flat = 1
  #nx = 0
  #ny = -1
  #nz = 0
  #hx = 0
  #hz = -1
  readonly #from = new Vector3()

  constructor(veils: Veils, solid: (from: Vector3, to: Vector3) => number, height: (x: number, z: number) => number, floor: (x: number, y: number, z: number) => number) {
    this.#veils = veils
    this.#solid = solid
    this.#height = height
    this.#floor = floor
  }

  reset() {
    this.open = this.#wait = this.#calm = this.#lift = 0
    this.#want = false
  }

  watch({ quaternion, forward, afloat }: CarState, aspect: number) {
    this.#pose.copy(quaternion)
    this.#afloat = afloat === true
    this.#aspect = aspect
    const long = Math.max(1e-3, Math.hypot(forward.x, forward.z))
    this.#hx = forward.x / long
    this.#hz = forward.z / long
  }

  hides(seat: Vector3, eye: Vector3, fov: number) {
    const raw = this.#count(seat, eye, 0)
    if (raw < MOST) return raw
    this.#stand(eye, seat.x, seat.y - SEAT, seat.z)
    this.#survey(eye, seat.x - eye.x, seat.y - eye.y, seat.z - eye.z, fov)
    this.#choose()
    this.#lay(this.#bestRise, this.#bestBank)
    const { veiled } = this
    const left = this.#count(seat, eye, Math.min(this.#touch(), this.#soil()))
    this.veiled = veiled
    return left
  }

  over(camera: PerspectiveCamera, { x, y, z }: Vector3, veiled: boolean, dt: number) {
    const fresh = dt === 0
    this.#wait = veiled ? this.#wait + dt : 0
    this.#calm = veiled ? 0 : this.#calm + dt
    if (veiled && (this.#wait > PATIENCE || fresh)) this.#want = true
    else if (this.#calm > HOLD) this.#want = false
    const first = fresh || this.open === 0
    this.open = fresh ? Number(this.#want) : clamp(this.open + (this.#want ? dt / OPENING : -dt / CLOSING), 0, 1)
    const { position, fov } = camera
    const e = camera.matrixWorld.elements
    if (this.open === 0) {
      if (this.#lofty(position)) slant(camera, -e[8], -e[9], -e[10], LENS)
      return
    }
    this.#stand(position, x, y, z)
    this.#survey(position, -e[8], -e[9], -e[10], fov)
    this.#choose()
    this.#rise = first ? this.#bestRise : damp(this.#rise, this.#bestRise, 5, dt)
    this.#bank = first ? this.#bestBank : damp(this.#bank, this.#bestBank, 5, dt)
    this.#lay(this.#rise, this.#bank)
    const touch = this.#touch()
    const lift = Math.max(0, touch - this.#soil())
    this.#lift = first ? lift : Math.max(lift, damp(this.#lift, lift, 5, dt))
    const deep = (touch - this.#lift) * lerp(HIGH, 1, smoothstep(this.open, 0, 1))
    if (deep > LEAST) slant(camera, this.#nx, this.#ny, this.#nz, deep)
  }

  #lofty({ x, y, z }: Vector3) {
    for (const [a, b] of AROUND) if (this.#floor(x + a * LENS, y, z + b * LENS) > y - LENS) return false
    return true
  }

  #stand(eye: Vector3, x: number, y: number, z: number) {
    this.#dx = x - eye.x
    this.#dy = y - eye.y
    this.#dz = z - eye.z
    this.#flat = Math.max(1e-3, Math.hypot(this.#dx, this.#dz))
  }

  #survey({ x, y, z }: Vector3, ax: number, ay: number, az: number, fov: number) {
    const flat = Math.max(1e-3, Math.hypot(ax, az))
    const down = Math.atan2(-ay, flat)
    const half = (fov * Math.PI) / 360
    const wide = Math.tan(half) * this.#aspect
    const low = -Math.tan(Math.min(STEEPEST, down + half))
    const high = -Math.tan(down - half)
    const drop = Math.max(1, -this.#dy)
    const first = -drop / low
    const last = high < -0.02 ? Math.min(-drop / high, FARTHEST) : FARTHEST
    const fx = ax / flat
    const fz = az / flat
    const back = down + half > Math.PI / 2 ? drop * Math.tan(Math.PI / 2 - down - half) : 0
    this.#size = 0
    for (const u of ACROSS) {
      if (back) for (const step of BEHIND) {
        const far = back * step
        const side = u * wide * (far * Math.cos(down) + drop * Math.sin(down))
        const qx = fx * far - fz * side
        const qz = fz * far + fx * side
        const qy = this.#floor(x + qx, y, z + qz) - y
        this.#mark(qx, qy, qz, qx, qy, qz, 1)
      }
      let past = 0
      let px = 0
      let py = 0
      let pz = 0
      let seen = low
      for (const step of ALONG) {
        const far = step < 1 ? first * step : first + (last - first) * (step - 1)
        const side = u * wide * (far * Math.cos(down) + Math.min(drop, -far * low) * Math.sin(down))
        const qx = fx * far - fz * side
        const qz = fz * far + fx * side
        const qy = this.#floor(x + qx, y, z + qz) - y
        const slope = qy / far
        const gap = qy - py
        const run = far - past
        if (slope > seen && past && py < seen * past) this.#mark(px, py, pz, qx, qy, qz, (seen * past - py) / (gap - seen * run))
        if (slope > high) {
          this.#mark(px, py, pz, qx, qy, qz, past ? (high * past - py) / (gap - high * run) : 1)
          break
        }
        if (slope > seen) {
          this.#mark(px, py, pz, qx, qy, qz, 1)
          seen = slope
        }
        past = far
        px = qx
        py = qy
        pz = qz
      }
    }
  }

  #mark(px: number, py: number, pz: number, qx: number, qy: number, qz: number, k: number) {
    const soils = this.#soils
    soils[this.#size++] = lerp(px, qx, k)
    soils[this.#size++] = lerp(py, qy, k)
    soils[this.#size++] = lerp(pz, qz, k)
  }

  #lay(rise: number, bank: number) {
    const long = Math.hypot(1, rise, bank)
    const fx = this.#dx / this.#flat
    const fz = this.#dz / this.#flat
    this.#nx = (fx * rise - fz * bank) / long
    this.#ny = -1 / long
    this.#nz = (fz * rise + fx * bank) / long
  }

  #touch() {
    return this.#nx * this.#dx + this.#ny * this.#dy + this.#nz * this.#dz + bulkOf(this.#pose, this.#nx, this.#ny, this.#nz, this.#afloat)
  }

  #soil() {
    const soils = this.#soils
    let least = Infinity
    for (let i = 0; i < this.#size; i += 3) least = Math.min(least, this.#nx * soils[i] + this.#ny * soils[i + 1] + this.#nz * soils[i + 2])
    return least - FILM
  }

  #choose() {
    this.#least = Infinity
    for (const rise of RISES) this.#try(rise, 0)
    const rise = this.#bestRise
    for (const bank of BANKS) this.#try(rise, bank)
    const bank = this.#bestBank
    if (bank) for (const other of RISES) if (other !== rise) this.#try(other, bank)
  }

  #try(rise: number, bank: number) {
    this.#lay(rise, bank)
    const deep = Math.min(this.#touch(), this.#soil())
    const high = rise * (this.#flat - BEFORE) - this.#dy + deep / this.#ny
    if (high > this.#least - 0.05) return
    this.#least = high
    this.#bestRise = rise
    this.#bestBank = bank
  }

  #spot([side, high, ahead]: number[], x: number, y: number, z: number) {
    return this.#from.set(x - this.#hz * side + this.#hx * ahead, y + high, z + this.#hx * side + this.#hz * ahead)
  }

  #count(seat: Vector3, eye: Vector3, deep: number) {
    let count = 0
    let among = 0
    for (const point of POINTS) {
      const from = this.#spot(point, seat.x, seat.y - SEAT, seat.z)
      if (!this.#banked(from, eye)) {
        const end = deep ? 1 - deep / (this.#nx * (from.x - eye.x) + this.#ny * (from.y - eye.y) + this.#nz * (from.z - eye.z)) : 1
        if (point === MIDDLE && this.#solid(from, eye) < Math.min(end, 0.999)) among += MANY
        else if (this.#veils.meets(from.x, from.y, from.z, eye.x, eye.y, eye.z, NEXT / from.distanceTo(eye), end) >= 1) continue
        else among++
      }
      count += point === TOP ? LOST : 1
    }
    this.veiled = among >= MANY
    return count
  }

  #banked(from: Vector3, to: Vector3) {
    const far = from.distanceTo(to)
    for (const stride of STRIDES) {
      if (stride >= far) break
      const at = stride / far
      if (lerp(from.y, to.y, at) < this.#height(lerp(from.x, to.x, at), lerp(from.z, to.z, at))) return true
    }
    return to.y < this.#height(to.x, to.z)
  }
}
