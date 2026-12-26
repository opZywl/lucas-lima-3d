import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import type { CarState } from '../types.ts'
import type { Fit } from './fit.ts'

export const TEMPO = 2

const JUMP = 13

export class Beat {
  dt = 0
  time = 0
  calm = 1
  wind = new Vector3()
  car: CarState
  fit: Fit
  readonly push = new Vector3()
  readonly up = new Vector3(0, 1, 0)
  readonly air = new Vector3()
  readonly body = new Matrix4()
  readonly turned = new Quaternion()
  #before = new Vector3()
  #fresh = true

  constructor(car: CarState, fit: Fit) {
    this.car = car
    this.fit = fit
  }

  begin(dt: number, time: number, wind: Vector3) {
    const { car, push, turned, up, air } = this
    this.dt = dt
    this.time = time
    this.wind.copy(wind)
    turned.copy(car.quaternion).invert()
    push.copy(car.velocity).sub(this.#before)
    this.#before.copy(car.velocity)
    if (this.#fresh || dt <= 0 || push.length() > JUMP) push.set(0, 0, 0)
    this.#fresh = false
    push.applyQuaternion(turned).multiplyScalar(this.calm)
    up.set(0, 1, 0).applyQuaternion(turned)
    air.copy(wind).sub(car.velocity).applyQuaternion(turned)
  }

  reset() {
    this.#fresh = true
  }
}
