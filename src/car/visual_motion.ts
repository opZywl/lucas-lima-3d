import * as THREE from 'three/webgpu'
import type { CarState, Frame, WheelState } from '../types'

export class Spring {
  value = 0
  speed = 0
  #pull: number
  #drag: number

  constructor(hertz: number, damping: number) {
    const omega = Math.PI * 2 * hertz
    this.#pull = omega * omega
    this.#drag = 2 * damping * omega
  }

  step(target: number, dt: number) {
    const count = Math.max(1, Math.ceil(dt / 0.012))
    const h = dt / count
    for (let i = 0; i < count; i++) {
      this.speed += ((target - this.value) * this.#pull - this.speed * this.#drag) * h
      this.value += this.speed * h
    }
    return this.value
  }

  reset(value = 0) {
    this.value = value
    this.speed = 0
  }
}

export class Inertia {
  readonly pull = new THREE.Vector3()
  #before = new THREE.Vector3()
  #now = new THREE.Vector3()
  #inverse = new THREE.Quaternion()
  #primed = false

  step(car: CarState, dt: number) {
    if (dt <= 0) return this.pull
    if (!this.#primed) {
      this.#before.copy(car.velocity)
      this.#primed = true
    }
    this.#now.copy(car.velocity).sub(this.#before).divideScalar(dt)
    this.#before.copy(car.velocity)
    if (this.#now.lengthSq() > 3600) this.#now.set(0, 0, 0)
    this.#inverse.copy(car.quaternion).invert()
    this.#now.applyQuaternion(this.#inverse)
    this.pull.lerp(this.#now, 1 - Math.exp(-dt * 14))
    return this.pull
  }

  reset() {
    this.#primed = false
    this.pull.set(0, 0, 0)
  }
}

export class Whirl {
  readonly blur = [0, 0, 0, 0, 0]
  peak = 0
  #before = [0, 0, 0, 0]
  #rate = [0, 0, 0, 0]

  step(wheels: WheelState[], dt: number) {
    if (dt <= 0) return
    this.peak = 0
    for (let i = 0; i < 4; i++) {
      const rate = Math.min(120, Math.abs(wheels[i].spin - this.#before[i]) / dt)
      this.#before[i] = wheels[i].spin
      this.#rate[i] += (rate - this.#rate[i]) * (1 - Math.exp(-dt * 10))
      this.blur[i] = THREE.MathUtils.smoothstep(this.#rate[i], 15, 44)
      this.peak = Math.max(this.peak, this.blur[i])
    }
  }
}

export class Wipers {
  angle = 0
  cleared = 0
  #phase = 0
  #rest = 0
  #extra = 0

  sweep(times: number) {
    this.#extra = Math.max(this.#extra, times)
  }

  step(dt: number, need: number) {
    const active = need > 0.05 || this.#extra > 0 || this.#phase > 0
    if (active && this.#rest <= 0) {
      this.#phase += dt * (need > 0.6 || this.#extra > 0 ? 0.92 : 0.7)
      if (this.#phase >= 1) {
        this.#phase = 0
        this.#extra = Math.max(0, this.#extra - 1)
        this.#rest = this.#extra > 0 ? 0 : need > 0.6 ? 0.05 : need > 0.05 ? 2.6 - need * 2.4 : 0
      }
    }
    this.#rest = Math.max(0, this.#rest - dt)
    const swing = 0.5 - 0.5 * Math.cos(this.#phase * Math.PI * 2)
    this.angle = swing * swing * (3 - 2 * swing)
    this.cleared += ((this.#phase > 0 ? 1 : 0) - this.cleared) * (1 - Math.exp(-dt * (this.#phase > 0 ? 5 : 0.05)))
  }
}

export class Rumble {
  y = 0
  roll = 0
  pitch = 0
  #turn = 0

  step(frame: Frame, car: CarState) {
    const calm = 1 - THREE.MathUtils.smoothstep(car.speed, 0.4, 6)
    this.#turn += frame.dt * (52 + car.rpm * 150)
    const size = 0.0006 + calm * 0.0009 + car.load * 0.0006
    this.y = (Math.sin(this.#turn) * 0.6 + Math.sin(this.#turn * 0.53 + 1.3) * 0.4) * size
    this.roll = Math.sin(this.#turn * 0.5 + 0.7) * size * 0.9
    this.pitch = Math.sin(this.#turn * 0.71 + 2.1) * size * 0.35
  }
}
