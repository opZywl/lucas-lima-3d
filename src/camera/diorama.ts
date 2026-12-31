import { MathUtils, Vector3 } from 'three/webgpu'
import type { CarState } from '../types'
import { Glide } from './glide.ts'
import { LOST, MOST, type Lid } from './lid.ts'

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
const THROUGH = 0.95
const COVER = [0.3, 0.6, 0.9, 1.2]
const ROLLING = 5
const LATER = 0.6
const BETTER = 2
const CLIMB = { top: 1.3, push: 5 }
const HURRY = { top: 2, push: 10 }
const { clamp, damp, lerp, smoothstep } = MathUtils

export class Diorama {
  readonly eye = new Vector3()
  readonly target = new Vector3()
  fov = 25
  sheltered = false
  early = false
  veiled = false
  #blocked: (from: Vector3, to: Vector3) => number
  #lid: Lid
  #height: (x: number, z: number) => number
  #azimuth = AZIMUTH
  #tilt = LOW
  #zoom = 1
  readonly #climb = new Glide()
  #raised = 0
  #hidden = 0
  #clear = 0
  #stayed = 0
  #fresh = false
  #lost = false
  #pause = 0
  #odd = false
  #now = 0
  #soon = 0
  #under = false
  #nears = false
  #lead = new Vector3()
  #from = new Vector3()
  #probe = new Vector3()
  #at = new Vector3()

  constructor(lid: Lid, blocked: (from: Vector3, to: Vector3) => number, height: (x: number, z: number) => number) {
    this.#blocked = blocked
    this.#lid = lid
    this.#height = height
  }

  turn(azimuth: number, polar: number, zoom: number) {
    this.#azimuth += azimuth
    this.#tilt = clamp(this.#tilt - polar, 0.35, TOP)
    this.#zoom = clamp(this.#zoom * zoom, 0.5, 1.7)
  }

  snap(car: CarState) {
    this.#lead.set(0, 0, 0)
    this.#raised = this.#hidden = this.#clear = this.#stayed = this.#pause = 0
    this.#climb.reset(0)
    this.sheltered = this.early = this.#lost = false
    this.#fresh = true
    this.target.copy(car.position)
  }

  place(car: CarState, height: number, pace: number, stretch: number, dt: number) {
    const lead = this.#lead
    lead.x = damp(lead.x, car.velocity.x * 0.12, 2.4, dt)
    lead.z = damp(lead.z, car.velocity.z * 0.12, 2.4, dt)
    const { top, push } = this.#lost ? HURRY : CLIMB
    this.#climb.step(this.#raised, dt, top, push)
    const distance = this.#away(pace, stretch)
    this.target.set(car.position.x + lead.x, height + 0.9, car.position.z + lead.z)
    if (this.#fresh) {
      this.#fresh = false
      this.#hidden = UNDERPASS
      this.#search(car, distance, 0)
      this.#climb.reset(this.#raised)
    }
    this.#put(this.eye, this.target, this.#tilt + this.#climb.value, distance)
    this.#search(car, distance, dt)
    if (this.sheltered || dt === 0 || this.#soon < LOST || !this.#enters(car, distance) || !this.#covered(car, SOON, distance)) return
    this.sheltered = this.early = true
  }

  peek(car: CarState, height: number, pace: number, stretch: number, dt: number) {
    const distance = this.#away(pace, stretch)
    this.target.set(car.position.x, height + 0.9, car.position.z)
    this.#stayed += dt
    this.#clear = this.#cover(car, 0, TOP, distance) < MOST && !this.#enters(car, distance) ? this.#clear + dt : 0
    if (this.#clear < OPEN || this.#stayed < STAY) return
    this.sheltered = this.early = false
    this.#hidden = this.#clear = this.#stayed = 0
    this.#raised = TOP - this.#tilt
    this.#climb.reset(this.#raised)
  }

  #away(pace: number, stretch: number) {
    return lerp(NEAR, FAR, smoothstep(pace, 0.12, 1)) * this.#zoom * stretch
  }

  #put(out: Vector3, at: Vector3, tilt: number, distance: number) {
    const up = Math.min(tilt, TOP)
    const flat = Math.cos(up) * distance
    out.set(at.x + Math.sin(this.#azimuth) * flat, at.y + Math.sin(up) * distance, at.z + Math.cos(this.#azimuth) * flat)
  }

  #enters(car: CarState, distance: number) {
    const { position, velocity } = car
    if (!this.#rolls(car) || !this.#roofed(car, SOON, distance)) return false
    this.#from.set(position.x, position.y + SEAT, position.z)
    this.#probe.set(position.x + velocity.x * THROUGH, 0, position.z + velocity.z * THROUGH)
    this.#probe.y = Math.max(position.y + velocity.y * THROUGH, this.#height(this.#probe.x, this.#probe.z)) + SEAT
    return this.#blocked(this.#from, this.#probe) >= 1
  }

  #covered(car: CarState, after: number, distance: number) {
    for (const more of COVER) if (!this.#roofed(car, after + more, distance)) return false
    return true
  }

  #roofed(car: CarState, after: number, distance: number) {
    return this.#cover(car, after, this.#tilt + this.#raised, distance) >= LOST && this.#cover(car, after, TOP, distance) >= LOST
  }

  #cover({ position, velocity }: CarState, after: number, tilt: number, distance: number) {
    const from = this.#from
    const x = velocity.x * after
    const z = velocity.z * after
    from.set(position.x + x, position.y, position.z + z)
    if (after) from.y = Math.max(position.y + velocity.y * after, this.#height(from.x, from.z))
    const at = this.#at.copy(this.target)
    at.x += x
    at.y += from.y - position.y
    at.z += z
    from.y += SEAT
    this.#put(this.#probe, at, tilt, distance)
    return this.#lid.hides(from, this.#probe, this.fov)
  }

  #worst(car: CarState, tilt: number, distance: number) {
    const now = this.#cover(car, 0, tilt, distance)
    return this.#rolls(car) ? Math.max(now, this.#cover(car, LATER, tilt, distance)) : now
  }

  #rolls({ velocity }: CarState) {
    return Math.hypot(velocity.x, velocity.z) > ROLLING
  }

  #watch(car: CarState, distance: number, dt: number) {
    const tilt = this.#tilt + this.#raised
    this.#odd = !this.#odd
    if (this.#odd || dt === 0) {
      this.#now = this.#cover(car, 0, tilt, distance)
      this.#under = this.#lid.veiled
    }
    if (this.#odd && dt > 0) return
    const rolls = this.#rolls(car)
    this.#soon = rolls ? this.#cover(car, LATER, tilt, distance) : 0
    this.#nears = rolls && this.#lid.veiled
  }

  #search(car: CarState, distance: number, dt: number) {
    const most = TOP - this.#tilt
    this.#watch(car, distance, dt)
    this.veiled = this.#under || this.#nears
    this.#lost = this.#now >= LOST
    const own = Math.max(this.#now, this.#soon)
    if (own >= MOST) {
      this.#clear = 0
      this.#hidden += dt
      this.#pause -= dt
      if (this.#hidden < PATIENCE || this.#pause > 0) return
      this.#pause = PATIENCE
      let best = this.#raised
      let least = own - BETTER
      for (let raised = best; raised < most; ) {
        raised = Math.min(most, raised + STEP)
        const cover = this.#worst(car, this.#tilt + raised, distance)
        if (cover >= MOST && cover > least) continue
        best = raised
        least = cover - 1
        if (cover < MOST) break
      }
      if (best > this.#raised) {
        this.#raised = best
        this.#hidden = 0
        return
      }
      if (!this.#lost || !this.#roofed(car, 0, distance) || (this.#hidden < UNDERPASS && !this.#covered(car, 0, distance))) return
      this.#hidden = 0
      this.sheltered = true
      return
    }
    this.#hidden = this.#pause = 0
    if (this.#raised <= 0) return
    this.#clear = this.#cover(car, 0, this.#tilt + this.#raised - STEP, distance) < MOST ? this.#clear + dt : 0
    if (this.#clear < RETURN) return
    this.#clear = 0
    this.#raised = Math.max(0, this.#raised - STEP)
  }
}
