import { clamp, lerp, wrapAngle } from '../wings/math.ts'

interface Body {
  x: number
  z: number
  yaw: number
  speed: number
  drive(dt: number, speed: number, yaw: number, quick: number, agile: number): void
}

export class Track {
  points: Float32Array = new Float32Array(0)
  dir: 1 | -1 = 1
  at = 0

  get count() {
    return this.points.length / 2
  }

  get end() {
    return this.dir > 0 ? this.count - 1 : 0
  }

  set(points: Float32Array, dir: 1 | -1 = 1) {
    this.points = points
    this.dir = dir
    this.at = dir > 0 ? 0 : this.count - 1
  }

  seek(x: number, z: number) {
    const { points, count } = this
    let best = Infinity
    for (let i = 0; i < count; i++) {
      const d = (points[i * 2] - x) ** 2 + (points[i * 2 + 1] - z) ** 2
      if (d >= best) continue
      best = d
      this.at = i
    }
  }

  gap(i: number, x: number, z: number) {
    return (this.points[i * 2] - x) ** 2 + (this.points[i * 2 + 1] - z) ** 2
  }

  left(x: number, z: number) {
    if (!this.count) return 0
    return Math.abs(this.end - this.at) + Math.sqrt(this.gap(this.at, x, z)) * 0.5
  }

  move(x: number, z: number) {
    const { dir, count } = this
    while (this.at + dir >= 0 && this.at + dir < count && this.gap(this.at + dir, x, z) <= this.gap(this.at, x, z)) this.at += dir
  }

  run(dt: number, body: Body, speed: number, quick: number, stop: boolean, slow = 2.4, fast = 3.6) {
    const { points, count, dir, end } = this
    if (!count) return 0
    this.move(body.x, body.z)
    const ahead = clamp(this.at + dir * Math.ceil(1.6 + body.speed * 0.2), 0, count - 1)
    const last = Math.sqrt(this.gap(end, body.x, body.z))
    const left = Math.abs(end - this.at) + (ahead === end ? 0 : 0.5)
    const yaw = last < 0.5 ? body.yaw : Math.atan2(body.x - points[ahead * 2], body.z - points[ahead * 2 + 1])
    const off = Math.abs(wrapAngle(yaw - body.yaw))
    let pace = speed * clamp(1.3 - off * 0.85, 0.25, 1)
    if (stop) pace = Math.min(pace, last < 0.35 ? 0 : Math.sqrt(14 * Math.max(0, Math.min(left + 1, last))) + 0.3)
    body.drive(dt, pace, yaw, quick, lerp(slow, fast, clamp(body.speed / 8, 0, 1)))
    return stop && last < 0.6 ? 0 : Math.max(left, last)
  }
}
