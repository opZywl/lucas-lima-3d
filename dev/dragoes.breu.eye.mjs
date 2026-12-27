import './dragoes.hook.mjs'
const { BREU_BONES } = await import('../src/wings/beasts/breu/body.ts')

const POINTS = ['head', 'nose', 'chest', 'hips', 'tail2', 'blade', 'wing3R', 'wing3L'].map((name) => BREU_BONES.indexOf(name))
const ASPECT = 16 / 9
const HIGH = 1080
const BROW = 0.12
const UPWARD = 0.2

export class Eye {
  size = 0
  share = 0
  car = 0
  solid = 0
  out = 0
  face = 0
  up = 0
  good = false
  #at = [0, 0, 0]

  judge({ stage }, car, field, spot, heeded, dt) {
    const { position, forward } = car
    const flat = Math.hypot(forward.x, forward.z) || 1
    const fx = forward.x / flat
    const fz = forward.z / flat
    const pace = Math.min(52, Math.hypot(car.velocity.x, car.velocity.z))
    const far = 7.7 + pace * 0.02
    const ex = position.x - fx * far
    const ez = position.z - fz * far
    const ey = Math.max(position.y + 2.75, field.floor(ex, ez) + 0.6)
    const wide = Math.hypot(spot[0] - ex, spot[2] - ez) || 1
    const ahead = heeded && (spot[0] - ex) * fx + (spot[2] - ez) * fz > wide * 0.7
    this.up += ((ahead ? Math.min(UPWARD, Math.max(0, (spot[1] + 2.4 - ey) / wide - BROW)) : 0) - this.up) * (1 - Math.exp(-2.4 * dt))
    const lean = Math.atan2(position.y + 1.3 + this.up * far - ey, far)
    const [ax, ay, az] = [fx * Math.cos(lean), Math.sin(lean), fz * Math.cos(lean)]
    const [ux, uy, uz] = [-fx * Math.sin(lean), Math.cos(lean), -fz * Math.sin(lean)]
    const tan = Math.tan((((49 + pace * 0.26) / 2) * Math.PI) / 180)
    let [x0, x1, y0, y1] = [9, -9, 9, -9]
    let seen = 0
    this.car = this.solid = this.out = this.face = 0
    for (let i = 0; i < POINTS.length; i++) {
      stage.spot(POINTS[i], this.#at)
      const dx = this.#at[0] - ex
      const dy = this.#at[1] - ey
      const dz = this.#at[2] - ez
      const deep = dx * ax + dy * ay + dz * az
      if (deep < 1) {
        this.out++
        continue
      }
      const x = (dz * fx - dx * fz) / (deep * tan * ASPECT)
      const y = (dx * ux + dy * uy + dz * uz) / (deep * tan)
      if (Math.abs(x) > 1 || Math.abs(y) > 1) {
        this.out++
        continue
      }
      const along = dx * fx + dz * fz
      const rear = far - 2.1
      if (along > far && Math.abs(((dz * fx - dx * fz) / along) * rear) < 1.12 && ey + (dy / along) * rear < position.y + 2.85) {
        this.car++
        continue
      }
      const long = Math.hypot(dx, dy, dz)
      let shut = false
      for (let s = far + 3; s < long - 4.2 && !shut; s += 1.3) shut = field.shuts(ex + (dx / long) * s, ey + (dy / long) * s, ez + (dz / long) * s)
      if (shut) {
        this.solid++
        continue
      }
      seen++
      if (i < 2) this.face++
      const pad = 0.7 / (deep * tan)
      x0 = Math.min(x0, x - pad / ASPECT)
      x1 = Math.max(x1, x + pad / ASPECT)
      y0 = Math.min(y0, y - pad)
      y1 = Math.max(y1, y + pad)
    }
    this.share = seen / POINTS.length
    this.size = seen ? Math.sqrt(((x1 - x0) / 2) * HIGH * ASPECT * ((y1 - y0) / 2) * HIGH) : 0
    this.good = this.size >= 60 && (this.share >= 0.5 || this.face > 0)
    return this
  }
}
