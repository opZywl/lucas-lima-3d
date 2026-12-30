export interface Turned {
  x: number
  y: number
  z: number
  w: number
}

export class Topple {
  lean = 0
  speed = 0
  state: 'up' | 'fall' | 'down' = 'up'
  ax = 1
  az = 0
  readonly #limit: number
  readonly #weight: number

  constructor(limit = 1.42, weight = 9) {
    this.#limit = limit
    this.#weight = weight
  }

  push(dx: number, dz: number, kick = 0.7) {
    if (this.state !== 'up') return false
    const size = Math.hypot(dx, dz) || 1
    this.ax = dz / size
    this.az = -dx / size
    this.speed = kick
    this.state = 'fall'
    return true
  }

  step(dt: number) {
    if (this.state !== 'fall') return false
    this.speed += (0.5 + this.#weight * Math.sin(this.lean)) * dt
    this.lean += this.speed * dt
    if (this.lean < this.#limit) return false
    this.lean = this.#limit
    if (this.speed > 1.1) {
      const first = this.speed > 2.2
      this.speed *= -0.26
      return first
    }
    this.speed = 0
    this.state = 'down'
    return false
  }

  reset() {
    this.lean = this.speed = 0
    this.state = 'up'
  }

  euler(out: { pitch: number; yaw: number; roll: number }) {
    const s = Math.sin(this.lean / 2)
    const w = Math.cos(this.lean / 2)
    const x = this.ax * s
    const z = this.az * s
    out.pitch = Math.asin(Math.max(-1, Math.min(1, 2 * w * x)))
    out.yaw = Math.atan2(2 * x * z, 1 - 2 * x * x)
    out.roll = Math.atan2(2 * w * z, 1 - 2 * (x * x + z * z))
    return out
  }

  turn(yaw: number, out: Turned) {
    const s = Math.sin(this.lean / 2)
    const w = Math.cos(this.lean / 2)
    const x = this.ax * s
    const z = this.az * s
    const sy = Math.sin(yaw / 2)
    const cy = Math.cos(yaw / 2)
    out.x = x * cy - z * sy
    out.y = w * sy
    out.z = z * cy + x * sy
    out.w = w * cy
    return out
  }

  tip({ x: qx, y: qy, z: qz, w: qw }: Turned, out: Turned) {
    const s = Math.sin(this.lean / 2)
    const w = Math.cos(this.lean / 2)
    const x = this.ax * s
    const z = this.az * s
    const tx = w * qx + x * qw - z * qy
    const ty = w * qy + z * qx - x * qz
    const tz = w * qz + z * qw + x * qy
    out.w = w * qw - x * qx - z * qz
    out.x = tx
    out.y = ty
    out.z = tz
    return out
  }
}
