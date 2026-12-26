import type { CarState } from '../../types.ts'

export const CAR_HALF = 1.05
export const CAR_LONG = 2.35

export class Danger {
  x = 0
  y = 0
  z = 0
  vx = 0
  vz = 0
  fx = 0
  fz = -1
  speed = 0
  horn = 0
  time = Infinity
  miss = Infinity
  distance = Infinity

  read(car: CarState, dt: number) {
    this.x = car.position.x
    this.y = car.position.y
    this.z = car.position.z
    this.vx = car.velocity.x
    this.vz = car.velocity.z
    const flat = Math.hypot(car.forward.x, car.forward.z) || 1
    this.fx = car.forward.x / flat
    this.fz = car.forward.z / flat
    this.speed = Math.hypot(this.vx, this.vz)
    this.horn = Math.max(0, this.horn - dt)
  }

  meet(x: number, y: number, z: number) {
    const dx = x - this.x
    const dz = z - this.z
    this.distance = Math.hypot(dx, dz)
    this.time = Infinity
    this.miss = this.distance
    if (this.speed < 0.6 || Math.abs(y - this.y) > 4) return
    const ux = this.vx / this.speed
    const uz = this.vz / this.speed
    const along = dx * ux + dz * uz
    if (along < -CAR_LONG) return
    this.time = Math.max(0, along - CAR_LONG) / this.speed
    this.miss = dx * -uz + dz * ux
  }
}
