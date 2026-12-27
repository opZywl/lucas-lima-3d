import { clamp, damp, lerp, wrapAngle } from '../math.ts'
import { GAP } from './lanes.ts'
import type { Realm } from './realm.ts'

const BACK = 7.4
const EYE = 2.8
const WIDE = 0.64
const HIGH = 0.33
const LUGGAGE = 0.15
const HALF = 1.5
const ROAM = 2.4
const HEAP = 0.02
const SPAN = 2.4
const TWIST = 1.1

export class Foresight {
  x = 0
  y = 0
  z = 0
  yaw = 0
  slope = 0
  pace = 0
  masked = false
  station = -1
  way = 1
  #at = -1
  #off = 0
  #step = 1
  #bend = 0
  #way = 0
  #realm: Realm

  constructor(realm: Realm) {
    this.#realm = realm
  }

  feel(dt: number) {
    const { velocity } = this.#realm.ctx.car
    const way = Math.atan2(-velocity.x, -velocity.z)
    const quick = Math.hypot(velocity.x, velocity.z) > 3
    const bend = quick && dt > 0 ? clamp(wrapAngle(way - this.#way) / dt, -TWIST, TWIST) : 0
    this.#bend += (bend - this.#bend) * damp(2.4, dt)
    this.#way = way
  }

  look() {
    const { ctx, lanes, view } = this.#realm
    const { position, velocity, forward } = ctx.car
    this.pace = Math.hypot(velocity.x, velocity.z)
    this.yaw = this.pace > 3 ? Math.atan2(-velocity.x, -velocity.z) : Number.isFinite(view) ? view : Math.atan2(-forward.x, -forward.z)
    this.#at = this.pace > 3 ? lanes.locate(position.x, position.z, position.y, this.yaw) : -1
    if (this.#at >= 0) {
      const along = lanes.yaw[this.#at]
      this.way = this.#step = Math.cos(along - this.yaw) > 0 ? 1 : -1
      this.#off = ((lanes.x[this.#at] - position.x) * Math.sin(along) + (lanes.z[this.#at] - position.z) * Math.cos(along)) / GAP
    }
    this.at(0)
    return this.pace
  }

  after(time: number) {
    return this.#at < 0 && this.#realm.ctx.car.position.y > 1.4 ? ROAM * (1 - Math.exp(-time / ROAM)) : time
  }

  at(time: number) {
    const { ctx, lanes, view } = this.#realm
    const { position, velocity } = ctx.car
    this.station = -1
    if (this.#at < 0) {
      const turn = this.pace > 3 ? this.#bend * SPAN * (1 - Math.exp(-time / SPAN)) : 0
      const s = Math.sin(turn * 0.56)
      const c = Math.cos(turn * 0.56)
      this.x = position.x + (velocity.x * c + velocity.z * s) * time
      this.y = position.y
      this.z = position.z + (velocity.z * c - velocity.x * s) * time
      this.yaw = this.pace > 3 ? wrapAngle(Math.atan2(-velocity.x, -velocity.z) + turn) : view
      this.slope = 0
      return this
    }
    const first = lanes.first[this.#at]
    const last = lanes.last[this.#at]
    const want = this.#at + clamp(this.#off, -0.6, 0.6) + this.#step * ((this.pace * time) / GAP)
    const kept = clamp(want, first, last)
    const low = Math.min(Math.floor(kept), Math.max(first, last - 1))
    const high = Math.min(low + 1, last)
    const k = kept - low
    const back = this.#step < 0 ? Math.PI : 0
    this.station = Math.round(kept)
    this.yaw = wrapAngle(lanes.yaw[low] + wrapAngle(lanes.yaw[high] - lanes.yaw[low]) * k + back)
    this.slope = high === low ? 0 : ((lanes.y[high] - lanes.y[low]) / GAP) * this.#step
    const spare = Math.abs(want - kept) * GAP
    this.x = lerp(lanes.x[low], lanes.x[high], k) - Math.sin(this.yaw) * spare
    this.y = lerp(lanes.y[low], lanes.y[high], k) + 0.6
    this.z = lerp(lanes.z[low], lanes.z[high], k) - Math.cos(this.yaw) * spare
    return this
  }

  sees(x: number, y: number, z: number, time: number, far = 80) {
    this.at(time)
    const dx = x - this.x - Math.sin(this.yaw) * BACK
    const dz = z - this.z - Math.cos(this.yaw) * BACK
    const away = Math.hypot(dx, dz)
    if (away > far || away < 9) return 0
    const lean = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - this.yaw))
    const rise = (y - this.y - EYE) / away - this.slope
    if (lean > WIDE || rise > HIGH || rise < -0.5) return 0
    this.masked = lean < LUGGAGE + HALF / away && rise < HEAP
    return (this.masked ? 0.15 : 1) * clamp(34 / away, 0.3, 1.5) * (1 - (0.55 * lean) / WIDE)
  }

  open(x: number, y: number, z: number, spare = 4) {
    const { field } = this.#realm
    const ex = this.x + Math.sin(this.yaw) * BACK
    const ey = this.y + EYE
    const ez = this.z + Math.cos(this.yaw) * BACK
    const long = Math.hypot(x - ex, y - ey, z - ez) || 1
    const sx = (x - ex) / long
    const sy = (y - ey) / long
    const sz = (z - ez) / long
    for (let d = BACK + 4; d < long - spare; d += 2.6) if (field.shuts(ex + sx * d, ey + sy * d, ez + sz * d)) return false
    return true
  }

  clear(x: number, y: number, z: number, time: number, far = 74) {
    const value = this.sees(x, y, z, time, far)
    return value > 0 && !this.masked && this.open(x, y, z) ? value : 0
  }

  nearest(x: number, z: number, until: number) {
    let least = 1e9
    for (let t = 0; t <= until; t += 0.5) {
      this.at(t)
      least = Math.min(least, Math.hypot(this.x - x, this.z - z))
    }
    return least
  }
}
