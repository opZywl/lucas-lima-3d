import type { BodyState } from './body.ts'
import { BASE, GRAVITY, INERTIA, MASS } from './car.ts'
import { clamp, unit, vec } from './math.ts'
import type { Vehicle } from './vehicle.ts'

const WIDEST = 0.72
const STEEPEST = 0.5
const PATIENCE = 0.6

export class Assists {
  #stuck = 0
  #righting = 0
  #hung = 0
  #aim = vec(0, 1, 0)

  update(dt: number, car: Vehicle, own: BodyState, grounded: number, grip: number) {
    if (grounded) this.#yaw(car, own, grounded, grip)
    if (!grounded && car.airTime > 0.05) this.#glide(dt, car, own)
    this.#roll(own, grounded)
    this.#upright(dt, car, own, grounded)
    this.#shove(dt, car, own, grounded)
  }

  reset() {
    this.#stuck = this.#righting = this.#hung = 0
  }

  #yaw(car: Vehicle, own: BodyState, grounded: number, grip: number) {
    const { speed, yawRate, drift, steering, input } = car
    const pace = Math.abs(speed)
    if (pace < 2.5) return
    const most = (grip * GRAVITY * 1.08) / Math.max(pace, 4)
    const wanted = clamp((speed * Math.tan(steering.angle)) / BASE, -most, most)
    const hand = Number(input.handbrake)
    const hold = unit(grounded / 4) * unit((pace - 2.5) / 4)
    const excess = Math.abs(yawRate) > Math.abs(wanted) || yawRate * wanted < 0 ? yawRate - wanted : 0
    let torque = -excess * (3000 + 620 * Math.max(0, pace - 8)) * (1 - 0.75 * hand)
    const over = Math.abs(drift) - WIDEST
    if (over > 0) torque -= Math.sign(drift) * over * 16000 + yawRate * 2600
    torque *= hold * Math.min(1, 0.35 + grip * 0.65)
    own.twist(own.up.x * torque, own.up.y * torque, own.up.z * torque)
  }

  #glide(dt: number, car: Vehicle, own: BodyState) {
    const { physics } = car
    const { velocity: v, position, up, spin, right, back } = own
    const drop = Math.max(0, position.y - physics.ground.height(position.x, position.z))
    const time = Math.min(1.2, (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * GRAVITY * drop))) / GRAVITY)
    const x = position.x + v.x * time
    const z = position.z + v.z * time
    const r = 1.4
    let nx = (physics.ground.height(x - r, z) - physics.ground.height(x + r, z)) / (2 * r)
    let nz = (physics.ground.height(x, z - r) - physics.ground.height(x, z + r)) / (2 * r)
    const steep = Math.sqrt(nx * nx + nz * nz)
    if (steep > STEEPEST) {
      nx *= STEEPEST / steep
      nz *= STEEPEST / steep
    }
    const size = Math.sqrt(nx * nx + nz * nz + 1)
    const aim = this.#aim
    aim.x = nx / size
    aim.y = 1 / size
    aim.z = nz / size
    const ex = up.y * aim.z - up.z * aim.y
    const ey = up.z * aim.x - up.x * aim.z
    const ez = up.x * aim.y - up.y * aim.x
    const tiltX = ex * right.x + ey * right.y + ez * right.z
    const tiltZ = ex * back.x + ey * back.y + ez * back.z
    const turnX = spin.x * right.x + spin.y * right.y + spin.z * right.z
    const turnY = spin.x * up.x + spin.y * up.y + spin.z * up.z
    const turnZ = spin.x * back.x + spin.y * back.y + spin.z * back.z
    const off = tiltX * tiltX + tiltZ * tiltZ
    const pull = up.y < 0.05 ? 5 : 9 + off * 26
    const damp = 3.4 + off * 4.5
    const about = (tiltX * pull - turnX * damp) * INERTIA.x
    const roll = (tiltZ * pull - turnZ * damp) * INERTIA.z
    const yaw = (-car.input.steer * 0.9 - turnY * 0.8) * INERTIA.y
    own.twist(right.x * about + back.x * roll + up.x * yaw, right.y * about + back.y * roll + up.y * yaw, right.z * about + back.z * roll + up.z * yaw)
  }

  #roll(own: BodyState, grounded: number) {
    if (!grounded || grounded === 4) return
    const { right, up, back, spin } = own
    const lean = Math.abs(right.y)
    if (lean < 0.3 || up.y < 0.05) return
    const turn = spin.x * back.x + spin.y * back.y + spin.z * back.z
    const torque = clamp(-right.y * (lean - 0.3) * 26000 - turn * 1500, -9000, 9000)
    own.twist(back.x * torque, back.y * torque, back.z * torque)
  }

  #shove(dt: number, car: Vehicle, own: BodyState, grounded: number) {
    const { velocity: v, up, back } = own
    const still = v.x * v.x + v.y * v.y + v.z * v.z < 0.64
    const hung = grounded < 3 && still && up.y > 0.45 && Math.abs(car.push) > 0.2
    this.#hung = hung ? Math.min(PATIENCE * 2, this.#hung + dt) : Math.max(0, this.#hung - dt)
    if (this.#hung < PATIENCE) return
    const push = MASS * 7 * car.push * (this.#hung / PATIENCE - 1)
    own.push(-back.x * push, MASS * 1.5, -back.z * push)
  }

  #upright(dt: number, car: Vehicle, own: BodyState, grounded: number) {
    const { up, velocity: v, spin, position } = own
    const pace = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z)
    const flat = up.y < 0.45 && pace < 2.6
    this.#stuck = flat ? this.#stuck + dt * (grounded < 2 ? 1 : 0.4) : Math.max(0, this.#stuck - dt * 2)
    if (this.#righting <= 0 && this.#stuck > 1) this.#righting = 1.8
    if (this.#righting <= 0) return
    this.#righting -= dt
    if (up.y > 0.93) {
      this.#righting = 0
      this.#stuck = 0
      return
    }
    const { body } = car
    let ax = -up.z
    let az = up.x
    const sine = Math.sqrt(ax * ax + az * az)
    if (sine < 0.08) {
      ax = own.back.x
      az = own.back.z
    } else {
      ax /= sine
      az /= sine
    }
    const angle = Math.atan2(sine, up.y)
    const rate = clamp(angle * 3.2, 0.8, 3.6)
    const floor = car.physics.ground.height(position.x, position.z)
    const centre = own.centre.y - Math.max(floor, own.centre.y - 3)
    const lift = clamp((1.25 - centre) * 5, -1.2, 2.6)
    body.setAngvel({ x: ax * rate, y: spin.y * 0.9, z: az * rate }, true)
    body.setLinvel({ x: v.x * 0.95, y: up.y > 0.75 ? Math.min(v.y, 0.4) : lift, z: v.z * 0.95 }, true)
  }
}
