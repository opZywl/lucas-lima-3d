import { MathUtils, Vector3 } from 'three/webgpu'
import type { CarState } from '../types'

const AZIMUTH = Math.PI / 4
const LOW = 0.6
const TOP = 1.3
const NEAR = 31
const FAR = 42
const PATIENCE = 0.16
const UNDERPASS = 0.65
const RETURN = 0.9
const STAY = 1.8
const OPEN = 0.9
const STEP = 0.24
const SEAT = 1.3
const SOON = 0.45
const COVER = [0.3, 0.6, 0.9, 1.2]
const ROLLING = 5
const { clamp, damp, lerp, smoothstep } = MathUtils

export class Diorama {
  readonly eye = new Vector3()
  readonly target = new Vector3()
  fov = 25
  sheltered = false
  early = false
  #blocked: (from: Vector3, to: Vector3) => number
  #height: (x: number, z: number) => number
  #azimuth = AZIMUTH
  #tilt = LOW
  #zoom = 1
  #climb = 0
  #raised = 0
  #hidden = 0
  #clear = 0
  #stayed = 0
  #fresh = false
  #lead = new Vector3()
  #from = new Vector3()
  #probe = new Vector3()

  constructor(blocked: (from: Vector3, to: Vector3) => number, height: (x: number, z: number) => number) {
    this.#blocked = blocked
    this.#height = height
  }

  turn(azimuth: number, polar: number, zoom: number) {
    this.#azimuth += azimuth
    this.#tilt = clamp(this.#tilt - polar, 0.35, TOP)
    this.#zoom = clamp(this.#zoom * zoom, 0.5, 1.7)
  }

  snap(car: CarState) {
    this.#lead.set(0, 0, 0)
    this.#climb = this.#raised = this.#hidden = this.#clear = this.#stayed = 0
    this.sheltered = this.early = false
    this.#fresh = true
    this.target.copy(car.position)
  }

  place(car: CarState, height: number, pace: number, stretch: number, dt: number) {
    const lead = this.#lead
    lead.x = damp(lead.x, car.velocity.x * 0.12, 2.4, dt)
    lead.z = damp(lead.z, car.velocity.z * 0.12, 2.4, dt)
    this.#climb = damp(this.#climb, this.#raised, 4.5, dt)
    const distance = lerp(NEAR, FAR, smoothstep(pace, 0.12, 1)) * this.#zoom * stretch
    this.target.set(car.position.x + lead.x, height + 0.9, car.position.z + lead.z)
    if (this.#fresh) {
      this.#fresh = false
      this.#hidden = UNDERPASS
      this.#search(car, distance, 0)
      this.#climb = this.#raised
    }
    this.#put(this.eye, this.target, this.#tilt + this.#climb, distance)
    this.#search(car, distance, dt)
    if (this.sheltered || dt === 0 || !this.#enters(car, distance) || !this.#covered(car, SOON, distance)) return
    this.sheltered = this.early = true
  }

  peek(car: CarState, height: number, dt: number) {
    this.target.set(car.position.x, height + 0.9, car.position.z)
    this.#from.set(car.position.x, car.position.y + SEAT, car.position.z)
    this.#put(this.#probe, this.target, TOP, 22)
    this.#stayed += dt
    this.#clear = this.#blocked(this.#from, this.#probe) >= 1 && !this.#enters(car, 22) ? this.#clear + dt : 0
    if (this.#clear < OPEN || this.#stayed < STAY) return
    this.sheltered = this.early = false
    this.#hidden = this.#clear = this.#stayed = 0
    this.#climb = this.#raised = TOP - this.#tilt
  }

  #put(out: Vector3, at: Vector3, tilt: number, distance: number) {
    const up = Math.min(tilt, TOP)
    const flat = Math.cos(up) * distance
    out.set(at.x + Math.sin(this.#azimuth) * flat, at.y + Math.sin(up) * distance, at.z + Math.cos(this.#azimuth) * flat)
  }

  #enters(car: CarState, distance: number) {
    const { position, velocity } = car
    if (Math.hypot(velocity.x, velocity.z) < ROLLING || !this.#roofed(car, SOON, distance)) return false
    this.#probe.copy(this.#from)
    this.#from.set(position.x, position.y + SEAT, position.z)
    return this.#blocked(this.#from, this.#probe) >= 1
  }

  #covered(car: CarState, after: number, distance: number) {
    for (const more of COVER) if (!this.#roofed(car, after + more, distance)) return false
    return true
  }

  #roofed(car: CarState, after: number, distance: number) {
    const { position, velocity } = car
    const from = this.#from
    from.x = position.x + velocity.x * after
    from.z = position.z + velocity.z * after
    from.y = Math.max(position.y + velocity.y * after, this.#height(from.x, from.z)) + SEAT
    this.#put(this.#probe, from, this.#tilt + this.#raised, distance)
    if (this.#blocked(from, this.#probe) >= 1) return false
    this.#put(this.#probe, from, TOP, distance)
    return this.#blocked(from, this.#probe) < 1
  }

  #search(car: CarState, distance: number, dt: number) {
    const from = this.#from.set(car.position.x, car.position.y + SEAT, car.position.z)
    const probe = this.#probe
    this.#put(probe, this.target, this.#tilt + this.#raised, distance)
    if (this.#blocked(from, probe) < 1) {
      this.#clear = 0
      this.#hidden += dt
      if (this.#hidden < PATIENCE) return
      const most = TOP - this.#tilt
      let raised = this.#raised
      while (raised < most) {
        raised = Math.min(most, raised + STEP)
        this.#put(probe, this.target, this.#tilt + raised, distance)
        if (this.#blocked(from, probe) < 1) continue
        this.#raised = raised
        this.#hidden = 0
        return
      }
      if (this.#hidden < UNDERPASS && !this.#covered(car, 0, distance)) return
      this.#hidden = 0
      this.sheltered = true
      return
    }
    this.#hidden = 0
    if (this.#raised <= 0) return
    this.#put(probe, this.target, this.#tilt + this.#raised - STEP, distance)
    this.#clear = this.#blocked(from, probe) >= 1 ? this.#clear + dt : 0
    if (this.#clear < RETURN) return
    this.#clear = 0
    this.#raised = Math.max(0, this.#raised - STEP)
  }
}
