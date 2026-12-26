import * as THREE from 'three/webgpu'
import type { Events } from '../core/events'
import type { CarState, Frame, Ground, ImpactKind, WheelState } from '../types'
import { seeded } from './air'
import { blankShot, type Burst } from './burst'
import type { Crowns } from './crown'
import { FLAMES, FOAM, FUMES, HITS, KITS, SPARKS, STARS, WATER, type Kit, type Tone } from './kits'
import type { Ripples } from './ripples'
import { SHAPE } from './shapes'

const EXHAUST = new THREE.Vector3(0.605, 0.385, 2.05)
const UP = new THREE.Vector3(0, 1, 0)
const TAU = Math.PI * 2
const spot = new THREE.Vector3()
const side = new THREE.Vector3()
const back = new THREE.Vector3()

export class CarAir {
  calm = 1
  #burst: Burst
  #ripples: Ripples
  #crowns: Crowns
  #ground: Ground
  #random = seeded(90210)
  #shot = blankShot()
  #puffDebt = [0, 0.5, 0, 0.5]
  #grainDebt = [0, 0.5, 0, 0.5]
  #ringRun = 0
  #foamRun = 0
  #wet = 0
  #drip = 0
  #breath = 0
  #boosting = 0
  #splashed = -9
  #flown = 0
  #drop = 0
  #share: number
  #off: (() => void)[]
  #time = 0

  constructor(burst: Burst, ripples: Ripples, crowns: Crowns, ground: Ground, events: Events, share: number) {
    this.#burst = burst
    this.#ripples = ripples
    this.#crowns = crowns
    this.#ground = ground
    this.#share = share
    this.#off = [
      events.on('impact', ({ kind, force, position }) => this.#hit(kind, force, position)),
      events.on('splash', ({ force, position }) => this.#splash(force, position)),
      events.on('hop', () => (this.#flown = 0))
    ]
  }

  #spread(range: number) {
    return (this.#random() - 0.5) * 2 * range
  }

  #pick<T>(list: T[]) {
    return list[Math.floor(this.#random() * list.length)]
  }

  #many(count: number) {
    return Math.max(1, Math.round(count * this.#share * (0.4 + 0.6 * this.calm)))
  }

  #place(x: number, y: number, z: number, vx: number, vy: number, vz: number, [r, g, b]: Tone) {
    const shot = this.#shot
    shot.x = x
    shot.y = y
    shot.z = z
    shot.vx = vx
    shot.vy = vy
    shot.vz = vz
    shot.r = r
    shot.g = g
    shot.b = b
    shot.wait = 0
    shot.glow = 0
    return shot
  }

  #ball(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, tone: Tone, wait = 0) {
    const shot = this.#place(x, y, z, vx, vy, vz, tone)
    shot.wait = wait
    shot.glow = 0.2
    shot.life = life * (0.85 + this.#random() * 0.3)
    shot.from = size * 0.35
    shot.to = size
    shot.drag = 2.4
    shot.fall = -1.1
    this.#burst.puff(shot, this.#time)
  }

  #bit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, tone: Tone, cell: number, fall = 9.8, glow = 0) {
    const shot = this.#place(x, y, z, vx, vy, vz, tone)
    shot.life = life * (0.8 + this.#random() * 0.4)
    shot.from = size
    shot.to = size * 0.9
    shot.drag = cell === SHAPE.blade || cell === SHAPE.leaf || cell === SHAPE.petal ? 2.2 : 0.7
    shot.fall = fall
    shot.cell = cell
    shot.glow = glow
    this.#burst.bit(shot, this.#time)
  }

  #hit(kind: ImpactKind, force: number, at: THREE.Vector3) {
    if (force < 0.1) return
    const plan = HITS[kind]
    const random = this.#random
    const hard = Math.min(1.3, force)
    const balls = this.#many(1.5 + hard * 4.5)
    for (let i = 0; i < balls; i++) {
      const turn = (i / balls + random() * 0.12) * TAU
      const out = 1.2 + hard * 2.6
      this.#ball(at.x + Math.cos(turn) * 0.2, at.y + 0.15, at.z + Math.sin(turn) * 0.2, Math.cos(turn) * out, 0.8 + random() * 1.6, Math.sin(turn) * out, 0.2 + hard * 0.3 + random() * 0.16, 0.6, this.#pick(plan.dust), i * 0.012)
    }
    const chips = this.#many(3 + hard * 7)
    for (let i = 0; i < chips; i++) {
      const turn = random() * TAU
      const out = 1.6 + random() * 3.6 * (0.5 + hard)
      this.#bit(at.x, at.y + 0.1, at.z, Math.cos(turn) * out, 2 + random() * 3.6 * (0.6 + hard), Math.sin(turn) * out, 0.07 + random() * 0.07, 0.9, this.#pick(plan.bits), this.#pick(plan.shapes))
    }
    if (hard < 0.28) return
    const stars = Math.round((1.5 + hard * 4) * plan.stars)
    for (let i = 0; i < stars; i++) {
      const turn = (i / stars + random() * 0.15) * TAU
      const out = 2.2 + random() * 1.4 + hard
      this.#bit(at.x, at.y + 0.35, at.z, Math.cos(turn) * out, 2.6 + random() * 2.2, Math.sin(turn) * out, 0.16 + hard * 0.12 + random() * 0.05, 0.75, STARS[i % STARS.length], SHAPE.star, 5.5)
    }
    const sparks = Math.round(this.#many(12 * hard) * plan.sparks)
    for (let i = 0; i < sparks; i++) {
      const turn = random() * TAU
      const out = 3 + random() * 6 * (0.5 + hard)
      this.#bit(at.x, at.y, at.z, Math.cos(turn) * out, 1.4 + random() * 4.4, Math.sin(turn) * out, 0.06 + random() * 0.04, 0.45, this.#pick(SPARKS), SHAPE.strip, 9.8, 3)
    }
  }

  #splash(force: number, at: THREE.Vector3) {
    if (this.#time - this.#splashed < 0.22) return
    this.#splashed = this.#time
    const random = this.#random
    const level = this.#ground.water(at.x, at.z)
    const y = level > -1e5 ? Math.max(level, at.y - 0.6) : at.y
    const power = Math.min(1.5, 0.4 + force)
    this.#crowns.add(at.x, y, at.z, 1.1 + power * 0.9, 0.7 + power * 1.5, 0.75 + power * 0.25, random(), this.#time)
    const drops = this.#many(9 + 10 * power)
    for (let i = 0; i < drops; i++) {
      const turn = (i / drops + random() * 0.05) * TAU
      const out = 1.4 + random() * 2.6 * power
      this.#bit(at.x + Math.cos(turn) * 0.9, y + 0.1, at.z + Math.sin(turn) * 0.9, Math.cos(turn) * out, 3 + random() * 4.4 * power, Math.sin(turn) * out, 0.08 + random() * 0.09, 1.1, this.#pick(WATER), SHAPE.drop)
    }
    const balls = this.#many(4 + 4 * power)
    for (let i = 0; i < balls; i++) {
      const turn = (i / balls + random() * 0.1) * TAU
      const out = 1.6 + random() * 1.6 * power
      this.#ball(at.x + Math.cos(turn) * 0.8, y + 0.1, at.z + Math.sin(turn) * 0.8, Math.cos(turn) * out, 1.2 + random() * 1.8 * power, Math.sin(turn) * out, 0.24 + random() * 0.24 * power, 0.7, this.#pick(FOAM), random() * 0.08)
    }
    for (let i = 0; i < 3; i++) this.#ripples.add(at.x, y, at.z, 0.7, 2.6 + i * 1.5 * power, 1 + i * 0.45, 0.24 - i * 0.04, this.#time + i * 0.17)
  }

  #wheel(index: number, wheel: WheelState, car: CarState, dt: number) {
    const kit = KITS[wheel.surface]
    if (!kit || !wheel.contact || car.submerged > 0.1) return
    const random = this.#random
    const { x, y, z } = wheel.contactPoint
    const pace = Math.abs(car.speed)
    const rear = index > 1
    const slip = Math.min(1, wheel.slip)
    const drive = Math.min(1, pace / 15)
    const skid = kit.slip * Math.max(0, slip - (kit.plume ? 0.14 : 0.36))
    const rate = kit.plume * drive * Math.min(9, pace * 0.42) * (rear ? 1 : 0) + skid * 13 * (rear ? 1 : 0.5)
    this.#puffDebt[index] = Math.min(2, this.#puffDebt[index] + rate * (0.5 + this.#share * 0.5) * (0.5 + 0.5 * this.calm) * dt)
    const throwing = Math.min(1.2, 0.3 * drive + slip) * (rear ? 1 : 0.4)
    this.#grainDebt[index] = Math.min(4, this.#grainDebt[index] + kit.grains * throwing * 22 * this.#share * (0.5 + 0.5 * this.calm) * dt)
    const out = index % 2 ? 1 : -1
    const spun = slip * 4
    while (this.#puffDebt[index] >= 1) {
      this.#puffDebt[index]--
      const lag = random() * dt
      const gain = Math.min(1, drive * 0.6 + skid)
      this.#ball(
        x + side.x * out * 0.1 - car.velocity.x * lag,
        y + 0.14,
        z + side.z * out * 0.1 - car.velocity.z * lag,
        car.velocity.x * 0.2 + back.x * spun * 0.4 + side.x * out * (0.5 + random() * 0.7),
        0.9 + random() * 0.8 + gain * 0.6,
        car.velocity.z * 0.2 + back.z * spun * 0.4 + side.z * out * (0.5 + random() * 0.7),
        kit.girth * (0.62 + random() * 0.34 + gain * 0.32),
        0.62 + gain * 0.24,
        this.#pick(kit.dust)
      )
    }
    while (this.#grainDebt[index] >= 1) {
      this.#grainDebt[index]--
      this.#grain(kit, x + this.#spread(0.1), y + 0.05, z + this.#spread(0.1), pace * 0.2 + spun, car, out)
    }
  }

  #grain(kit: Kit, x: number, y: number, z: number, fast: number, car: CarState, out: number) {
    const random = this.#random
    const kick = fast * random()
    this.#bit(x, y, z, car.velocity.x * 0.4 + back.x * kick + side.x * out * random() * 1.4, 1.6 + random() * (1.8 + fast * 0.4), car.velocity.z * 0.4 + back.z * kick + side.z * out * random() * 1.4, kit.wide * (0.7 + random() * 0.7), 0.85, this.#pick(kit.bits), this.#pick(kit.shapes), 9.8 * kit.weight)
  }

  #land(car: CarState, dt: number) {
    if (car.airborne) {
      this.#flown += dt
      this.#drop = Math.min(this.#drop, car.velocity.y)
      return
    }
    const fell = -this.#drop
    const flown = this.#flown
    this.#flown = this.#drop = 0
    if (flown < 0.24 || fell < 2.4 || car.submerged > 0.1) return
    const kit = KITS[car.wheels.find((wheel) => wheel.contact)?.surface ?? 'dirt'] ?? KITS.dirt!
    const power = Math.min(1, fell / 11)
    const count = this.#many(7 + power * 7)
    for (let i = 0; i < count; i++) {
      const turn = (i / count + this.#random() * 0.04) * TAU
      const out = 2.4 + power * 3.4
      this.#ball(car.position.x + Math.cos(turn) * 1.3, car.position.y + 0.18, car.position.z + Math.sin(turn) * 1.3, Math.cos(turn) * out + car.velocity.x * 0.25, 0.7 + this.#random() * 1.1, Math.sin(turn) * out + car.velocity.z * 0.25, 0.34 + power * 0.42 + this.#random() * 0.12, 0.66 + power * 0.2, this.#pick(kit.dust))
    }
    for (let i = 0; i < count; i++) this.#grain(kit, car.position.x + this.#spread(1), car.position.y + 0.1, car.position.z + this.#spread(1), 2 + power * 3, car, this.#spread(2))
  }

  #wade(car: CarState, dt: number) {
    const random = this.#random
    const pace = Math.abs(car.speed)
    if (car.submerged > 0.02) {
      this.#wet = Math.min(4, this.#wet + dt * 6)
      const level = this.#ground.water(car.position.x, car.position.z)
      if (level < -1e5) return
      if (car.afloat && pace > 2) return this.#sail(car, level, pace, dt)
      const bow = Math.min(1, pace / 7)
      this.#ringRun += Math.max(pace, 0.9) * dt
      if (this.#ringRun > 1.7) {
        this.#ringRun = 0
        this.#ripples.add(car.position.x - car.forward.x * 0.6, level, car.position.z - car.forward.z * 0.6, 1.3, 2.7 + bow * 2.2, 1.2 + bow * 0.7, 0.13 + bow * 0.1, this.#time)
      }
      if (pace < 1.4) return
      this.#foamRun += bow * (3 + pace * 0.8) * this.#share * dt
      while (this.#foamRun >= 1) {
        this.#foamRun--
        const s = random() < 0.5 ? -1 : 1
        const front = random() < 0.65
        spot.copy(car.position).addScaledVector(car.forward, front ? 1.7 : -1.6).addScaledVector(side, s * 0.95)
        const out = s * (1.4 + random() * 2.2 * bow)
        this.#ball(spot.x, level + 0.05, spot.z, car.velocity.x * 0.5 + side.x * out, 1 + random() * 2 * bow, car.velocity.z * 0.5 + side.z * out, 0.2 + random() * 0.18 + bow * 0.14, 0.55, this.#pick(FOAM))
        for (let i = 0; i < 2; i++) this.#bit(spot.x, level + 0.1, spot.z, car.velocity.x * 0.55 + side.x * out * 1.4, 1.8 + random() * 3.6 * bow, car.velocity.z * 0.55 + side.z * out * 1.4, 0.06 + random() * 0.07, 0.8, this.#pick(WATER), SHAPE.drop)
      }
      return
    }
    if (this.#wet <= 0) return
    this.#wet -= dt
    this.#drip += Math.min(1, this.#wet / 3) * 11 * this.#share * dt
    while (this.#drip >= 1) {
      this.#drip--
      spot.copy(car.position).addScaledVector(car.forward, this.#spread(1.8)).addScaledVector(side, this.#spread(0.85))
      this.#bit(spot.x, car.position.y + 0.4, spot.z, car.velocity.x * 0.9, -0.1, car.velocity.z * 0.9, 0.045, 0.45, WATER[1], SHAPE.drop)
    }
  }

  #sail(car: CarState, level: number, pace: number, dt: number) {
    const random = this.#random
    const fast = Math.min(1, pace / 14)
    const { x: vx, z: vz } = car.velocity
    const low = Math.max(0, 1 - Math.max(0, car.position.y - level + 0.2) * 1.4)
    const lean = car.steer * fast
    this.#foamRun = Math.min(6, this.#foamRun + (3 + 17 * fast) * low * this.#share * (0.5 + 0.5 * this.calm) * dt)
    while (this.#foamRun >= 1) {
      this.#foamRun--
      const s = random() < 0.5 + lean * 0.9 ? 1 : -1
      const along = 1.9 - random() * 1.5
      const reach = 1.25 + (1.9 - along) * 0.28
      spot.copy(car.position).addScaledVector(car.forward, along).addScaledVector(side, s * reach)
      const out = s * (1.2 + random() * 2.6 * fast + Math.max(0, lean * s) * 2.4)
      const up = 0.9 + random() * 1.7 * fast + Math.max(0, lean * s) * 1.6
      if (random() < 0.55) this.#ball(spot.x, level + 0.08, spot.z, vx * 0.62 + side.x * out, up, vz * 0.62 + side.z * out, 0.1 + random() * 0.12 + fast * 0.08, 0.42, this.#pick(FOAM))
      this.#bit(spot.x, level + 0.12, spot.z, vx * 0.68 + side.x * out * 1.3, up * 1.5 + 0.6, vz * 0.68 + side.z * out * 1.3, 0.06 + random() * 0.07, 0.75, this.#pick(WATER), SHAPE.drop)
    }
    const drive = car.boost ? 1.6 : car.throttle
    this.#ringRun = Math.min(5, this.#ringRun + drive * (3 + 13 * fast) * low * this.#share * (0.5 + 0.5 * this.calm) * dt)
    while (this.#ringRun >= 1) {
      this.#ringRun--
      spot.copy(car.position).addScaledVector(car.forward, -3.1).addScaledVector(side, this.#spread(0.3))
      const high = (0.7 + random() * 0.8) * (0.6 + fast * 0.6) * (car.boost ? 1.45 : 1)
      const lag = 0.66 + random() * 0.14
      const wide = this.#spread(1.1)
      if (random() < 0.6) this.#ball(spot.x, level + 0.03, spot.z, vx * lag + side.x * wide, high * 1.5, vz * lag + side.z * wide, 0.12 + random() * 0.1 + fast * 0.07, 0.34, this.#pick(FOAM))
      this.#bit(spot.x, level + 0.08, spot.z, vx * lag + side.x * wide * 1.4, high * 2.7, vz * lag + side.z * wide * 1.4, 0.05 + random() * 0.06, 0.6, this.#pick(WATER), SHAPE.drop)
    }
  }

  #pipe(car: CarState, dt: number) {
    const random = this.#random
    const fresh = car.boost && this.#boosting <= 0
    this.#boosting = car.boost ? 0.12 : this.#boosting - dt
    const pull = car.throttle > 0.4 && Math.abs(car.speed) < 7
    this.#breath += dt * (car.boost ? 26 : pull ? 7 : Math.abs(car.speed) < 2 ? 1.7 : 0) + (fresh ? 4 : 0)
    if (this.#breath < 1 || car.submerged > 0.3) return
    spot.copy(EXHAUST).applyQuaternion(car.quaternion).add(car.position)
    while (this.#breath >= 1) {
      this.#breath--
      const hot = car.boost
      const fast = hot ? 3 + random() * 2 : 0.8 + random() * 0.6
      const shot = this.#place(spot.x, spot.y, spot.z, car.velocity.x * (hot ? 0.9 : 0.55) + back.x * fast, car.velocity.y * 0.6 + (hot ? 0.3 : 0.5), car.velocity.z * (hot ? 0.9 : 0.55) + back.z * fast, hot ? this.#pick(FLAMES) : this.#pick(FUMES))
      shot.life = hot ? 0.24 + random() * 0.1 : 0.7 + random() * 0.3
      shot.from = 0.05
      shot.to = hot ? 0.2 + random() * 0.08 : 0.15 + random() * 0.08
      shot.drag = 2.2
      shot.fall = -1.4
      shot.glow = hot ? 1.6 : 0.2
      this.#burst.puff(shot, this.#time)
    }
  }

  update(frame: Frame, car: CarState) {
    this.#time = frame.time
    const dt = Math.min(frame.dt, 0.05)
    back.copy(car.forward).multiplyScalar(car.reverse ? 1 : -1)
    side.crossVectors(car.forward, UP).normalize()
    for (let i = 0; i < 4; i++) this.#wheel(i, car.wheels[i], car, dt)
    this.#land(car, dt)
    this.#wade(car, dt)
    this.#pipe(car, dt)
  }

  dispose() {
    for (const off of this.#off) off()
  }
}
