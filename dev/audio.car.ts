import { Quaternion, Vector3 } from 'three/webgpu'
import { MASS, RADIUS } from '../src/physics/car.ts'
import { Drivetrain, REDLINE } from '../src/physics/drivetrain.ts'
import type { CarState, Surface } from '../src/types.ts'

export interface Pedals {
  throttle: number
  brake: number
  boost: boolean
  slip: number
  surface: Surface
}

export const createPedals = (): Pedals => ({ throttle: 0, brake: 0, boost: false, slip: 0, surface: 'asphalt' })

export class PretendCar {
  state: CarState = {
    position: new Vector3(),
    quaternion: new Quaternion(),
    velocity: new Vector3(),
    forward: new Vector3(0, 0, -1),
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    reverse: false,
    rpm: 0.12,
    gear: 1,
    load: 0,
    airborne: false,
    boost: false,
    submerged: 0,
    lights: true,
    wheels: Array.from({ length: 4 }, () => ({ center: new Vector3(), contactPoint: new Vector3(), steer: 0, spin: 0, compression: 0, contact: true, surface: 'asphalt', slip: 0 }))
  }
  #drivetrain = new Drivetrain()

  update(dt: number, pedals: Pedals) {
    const { state } = this
    const { throttle, brake, boost, slip, surface } = pedals
    const spin = state.speed / RADIUS
    const lift = boost ? 1.75 : 1
    this.#drivetrain.choose(dt, state.speed, throttle, false, true)
    const pull = (this.#drivetrain.torque(spin, throttle, lift) - this.#drivetrain.braking(spin, throttle)) / RADIUS
    const drag = 0.62 * state.speed * state.speed + (state.speed > 0.1 ? 190 : 0)
    state.speed = Math.max(0, state.speed + ((pull - drag) / MASS - brake * 9) * dt)
    this.#drivetrain.sound(dt, state.speed / RADIUS, throttle, lift)
    state.rpm = this.#drivetrain.rpm / REDLINE
    state.gear = this.#drivetrain.gear
    state.load = this.#drivetrain.load
    state.throttle = throttle
    state.brake = brake
    state.boost = boost
    state.velocity.set(0, 0, -state.speed)
    for (const wheel of state.wheels) {
      wheel.contact = !state.airborne
      wheel.surface = surface
      wheel.slip = slip
    }
  }
}
