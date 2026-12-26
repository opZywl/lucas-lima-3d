import { MathUtils, Vector3 } from 'three/webgpu'
import type { CarState } from '../types'

const AZIMUTH = Math.PI / 4
const LOW = 0.6
const TOP = 1.3
const NEAR = 31
const FAR = 42
const PATIENCE = 0.22
const RETURN = 0.9
const { clamp, damp, lerp, smoothstep } = MathUtils

export class Diorama {
  readonly eye = new Vector3()
  readonly target = new Vector3()
  fov = 25
  sheltered = false
  #blocked: (from: Vector3, to: Vector3) => number
  #azimuth = AZIMUTH
  #tilt = LOW
  #zoom = 1
  #climb = 0
  #raised = 0
  #hidden = 0
  #clear = 0
  #lead = new Vector3()
  #from = new Vector3()
  #probe = new Vector3()

  constructor(blocked: (from: Vector3, to: Vector3) => number) {
    this.#blocked = blocked
  }

  turn(azimuth: number, polar: number, zoom: number) {
    this.#azimuth += azimuth
    this.#tilt = clamp(this.#tilt - polar, 0.35, TOP)
    this.#zoom = clamp(this.#zoom * zoom, 0.5, 1.7)
  }

  snap(car: CarState) {
    this.#lead.set(0, 0, 0)
    this.#climb = this.#raised = this.#hidden = this.#clear = 0
    this.sheltered = false
    this.target.copy(car.position)
  }

  place(car: CarState, height: number, pace: number, stretch: number, dt: number) {
    const lead = this.#lead
    lead.x = damp(lead.x, car.velocity.x * 0.12, 2.4, dt)
    lead.z = damp(lead.z, car.velocity.z * 0.12, 2.4, dt)
    this.#climb = damp(this.#climb, this.#raised, 3.2, dt)
    const distance = lerp(NEAR, FAR, smoothstep(pace, 0.12, 1)) * this.#zoom * stretch
    this.target.set(car.position.x + lead.x, height + 0.9, car.position.z + lead.z)
    this.#put(this.eye, this.target, this.#tilt + this.#climb, distance)
    this.#search(car, distance, dt)
  }

  peek(car: CarState, height: number, dt: number) {
    this.target.set(car.position.x, height + 0.9, car.position.z)
    this.#from.set(car.position.x, car.position.y + 1.3, car.position.z)
    this.#put(this.#probe, this.target, TOP, 22)
    this.#clear = this.#blocked(this.#from, this.#probe) >= 1 ? this.#clear + dt : 0
    if (this.#clear < 0.5) return
    this.sheltered = false
    this.#hidden = this.#clear = 0
    this.#climb = this.#raised = TOP - this.#tilt
  }

  #put(out: Vector3, at: Vector3, tilt: number, distance: number) {
    const up = Math.min(tilt, TOP)
    const flat = Math.cos(up) * distance
    out.set(at.x + Math.sin(this.#azimuth) * flat, at.y + Math.sin(up) * distance, at.z + Math.cos(this.#azimuth) * flat)
  }

  #search(car: CarState, distance: number, dt: number) {
    const from = this.#from.set(car.position.x, car.position.y + 1.3, car.position.z)
    const probe = this.#probe
    this.#put(probe, this.target, this.#tilt + this.#raised, distance)
    if (this.#blocked(from, probe) < 1) {
      this.#clear = 0
      this.#hidden += dt
      if (this.#hidden < PATIENCE) return
      if (this.#tilt + this.#raised >= TOP) this.sheltered = this.#hidden > PATIENCE * 2
      else {
        this.#raised = Math.min(TOP - this.#tilt, this.#raised + 0.24)
        this.#hidden = PATIENCE * 0.6
      }
      return
    }
    this.#hidden = 0
    if (this.#raised <= 0) return
    this.#put(probe, this.target, this.#tilt + this.#raised - 0.24, distance)
    this.#clear = this.#blocked(from, probe) >= 1 ? this.#clear + dt : 0
    if (this.#clear < RETURN) return
    this.#clear = 0
    this.#raised = Math.max(0, this.#raised - 0.24)
  }
}
