import { clamp, damp, lerp, wrapAngle } from '../../wings/math.ts'

export interface Pace {
  speed: number
  period: number
  duty: number
  shift: readonly number[]
  lift: number
  sink: number
  reach?: number
}

export interface Sole {
  x: number
  z: number
}

export interface Walker {
  x: number
  z: number
  yaw: number
  vx: number
  vz: number
  spin: number
}

const IDLE = 0.12
const LOOSE = 0.34

export class Gait {
  readonly legs: number
  readonly x: Float32Array
  readonly y: Float32Array
  readonly z: Float32Array
  readonly yaw: Float32Array
  readonly air: Float32Array
  readonly soles: Sole[]
  readonly shiftX: Float32Array
  readonly shiftZ: Float32Array
  readonly held: Uint8Array
  readonly landed: Uint8Array
  readonly paces: readonly Pace[]
  clock = 0
  period = 1
  duty = 0.6
  gear = 0
  quiet = true
  hurry = 1
  sink = 0
  loft = 1
  readonly #fromX: Float32Array
  readonly #fromZ: Float32Array
  readonly #fromY: Float32Array
  readonly #fromYaw: Float32Array
  readonly #up: Uint8Array
  readonly #rest: Uint8Array
  readonly #shift: Float32Array
  readonly #ground: (x: number, z: number) => number

  constructor(soles: Sole[], paces: readonly Pace[], ground: (x: number, z: number) => number) {
    const n = (this.legs = soles.length)
    this.soles = soles
    this.paces = paces
    this.#ground = ground
    this.x = new Float32Array(n)
    this.y = new Float32Array(n)
    this.z = new Float32Array(n)
    this.yaw = new Float32Array(n)
    this.air = new Float32Array(n)
    this.shiftX = new Float32Array(n)
    this.shiftZ = new Float32Array(n)
    this.held = new Uint8Array(n)
    this.landed = new Uint8Array(n)
    this.#fromX = new Float32Array(n)
    this.#fromY = new Float32Array(n)
    this.#fromZ = new Float32Array(n)
    this.#fromYaw = new Float32Array(n)
    this.#up = new Uint8Array(n)
    this.#rest = new Uint8Array(n)
    this.#shift = Float32Array.from(paces[0].shift)
  }

  plant(x: number, z: number, yaw: number) {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    for (let i = 0; i < this.legs; i++) {
      const sx = this.soles[i].x + this.shiftX[i]
      const sz = this.soles[i].z + this.shiftZ[i]
      this.x[i] = x + sx * c + sz * s
      this.z[i] = z - sx * s + sz * c
      this.y[i] = this.#ground(this.x[i], this.z[i])
      this.yaw[i] = yaw
      this.air[i] = 0
      this.#up[i] = 0
      this.#rest[i] = 0
    }
    this.quiet = true
  }

  swinging(i: number) {
    return this.#up[i] === 1
  }

  stray(body: Walker) {
    const c = Math.cos(body.yaw)
    const s = Math.sin(body.yaw)
    let worst = 0
    for (let i = 0; i < this.legs; i++) {
      if (this.held[i]) continue
      const sx = this.soles[i].x + this.shiftX[i]
      const sz = this.soles[i].z + this.shiftZ[i]
      worst = Math.max(worst, Math.hypot(body.x + sx * c + sz * s - this.x[i], body.z - sx * s + sz * c - this.z[i]), Math.abs(wrapAngle(body.yaw - this.yaw[i])) * 0.9)
    }
    return worst
  }

  #mark(i: number) {
    this.#fromX[i] = this.x[i]
    this.#fromY[i] = this.y[i]
    this.#fromZ[i] = this.z[i]
    this.#fromYaw[i] = this.yaw[i]
  }

  spring(i: number) {
    this.#shift[i] = this.duty - this.clock
    this.#rest[i] = 0
    if (this.#up[i]) this.#mark(i)
  }

  #wake(body: Walker) {
    let worst = -1
    let first = 0
    for (let i = 0; i < this.legs; i++) {
      this.#rest[i] = 0
      if (this.held[i]) continue
      const off = this.#off(i, body, 0.35)
      if (off <= worst) continue
      worst = off
      first = i
    }
    this.clock = this.duty - this.#shift[first] + 1
    for (let i = 0; i < this.legs; i++) {
      const raw = this.clock + this.#shift[i]
      if (i !== first && raw - Math.floor(raw) >= this.duty) this.#rest[i] = 1
    }
  }

  #off(i: number, body: Walker, ahead: number) {
    const yaw = body.yaw + body.spin * ahead
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const sx = this.soles[i].x + this.shiftX[i]
    const sz = this.soles[i].z + this.shiftZ[i]
    return Math.hypot(body.x + body.vx * ahead + sx * c + sz * s - this.x[i], body.z + body.vz * ahead - sx * s + sz * c - this.z[i])
  }

  step(dt: number, body: Walker) {
    const speed = Math.hypot(body.vx, body.vz)
    const spin = Math.abs(body.spin)
    const brisk = Math.max(speed, spin * 1.7)
    const { paces } = this
    let a = 0
    while (a < paces.length - 2 && brisk > paces[a + 1].speed) a++
    const low = paces[a]
    const high = paces[a + 1]
    const t = clamp((brisk - low.speed) / (high.speed - low.speed), 0, 1)
    this.gear = a + t
    this.period = lerp(low.period, high.period, t) / this.hurry / (1 + 0.55 * spin * clamp(1 - speed / 5, 0, 1))
    this.duty = lerp(low.duty, high.duty, t)
    this.sink = lerp(low.sink, high.sink, t)
    const lift = lerp(low.lift, high.lift, t) * this.loft
    const near = t < 0.5 ? low : high
    const ease = damp(2.6, dt)
    for (let i = 0; i < this.legs; i++) {
      let d = near.shift[i] - this.#shift[i]
      d -= Math.round(d)
      this.#shift[i] += d * ease
    }
    const stray = this.stray(body)
    let flying = false
    for (let i = 0; i < this.legs; i++) if (this.#up[i]) flying = true
    const quiet = speed < IDLE && stray < LOOSE && !flying
    if (this.quiet && !quiet) this.#wake(body)
    this.quiet = quiet
    if (quiet) {
      this.landed.fill(0)
      return
    }
    this.clock += dt / this.period
    if (this.clock > 4096) this.clock -= 4096
    const c = Math.cos(body.yaw)
    const s = Math.sin(body.yaw)
    for (let i = 0; i < this.legs; i++) {
      this.landed[i] = 0
      const raw = this.clock + this.#shift[i]
      const phase = raw - Math.floor(raw)
      const swing = phase >= this.duty
      const sx = this.soles[i].x + this.shiftX[i]
      const sz = this.soles[i].z + this.shiftZ[i]
      if (swing && !this.#up[i] && !this.#rest[i]) {
        const off = Math.hypot(body.x + sx * c + sz * s - this.x[i], body.z - sx * s + sz * c - this.z[i]) + Math.abs(wrapAngle(body.yaw - this.yaw[i])) * 0.6
        const late = (phase - this.duty) / (1 - this.duty)
        if (this.held[i] || (speed < IDLE && off < 0.1) || late > 0.35) this.#rest[i] = 1
        else {
          this.#up[i] = 1
          this.#mark(i)
        }
      }
      if (!swing) {
        this.#rest[i] = 0
        if (this.#up[i]) {
          this.#up[i] = 0
          this.landed[i] = 1
          this.air[i] = 0
          this.y[i] = this.#ground(this.x[i], this.z[i])
        }
        continue
      }
      if (!this.#up[i]) continue
      const u = clamp((phase - this.duty) / (1 - this.duty), 0, 1)
      this.air[i] = u
      const left = (1 - u) * (1 - this.duty) * this.period
      const lead = left + this.duty * this.period * 0.5 * (low.reach ?? 1)
      const yaw = body.yaw + body.spin * Math.min(lead, 0.7)
      const cy = Math.cos(yaw)
      const sy = Math.sin(yaw)
      const goalX = body.x + body.vx * lead + sx * cy + sz * sy
      const goalZ = body.z + body.vz * lead - sx * sy + sz * cy
      const k = u < 0.08 ? 0 : clamp((u - 0.08) / 0.86, 0, 1)
      const along = k * k * (3 - 2 * k)
      this.x[i] = lerp(this.#fromX[i], goalX, along)
      this.z[i] = lerp(this.#fromZ[i], goalZ, along)
      this.yaw[i] = this.#fromYaw[i] + wrapAngle(yaw - this.#fromYaw[i]) * along
      const floor = this.#ground(this.x[i], this.z[i])
      const arc = Math.sin(Math.PI * Math.min(1, u * 1.04)) ** 0.85
      this.y[i] = Math.max(floor, lerp(this.#fromY[i], floor, along)) + lift * arc
    }
  }
}
