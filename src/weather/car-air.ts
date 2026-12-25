import * as THREE from 'three/webgpu'
import type { Events } from '../core/events'
import type { CarState, Frame, Ground, ImpactKind, Surface, WheelState } from '../types'
import { seeded } from './air'
import { blankShot, type Burst } from './burst'
import type { Ripples } from './ripples'

interface Ground2 {
  dust: [number, number, number]
  haze: number
  girth: number
  plume: number
  slip: number
  grain: [number, number, number]
  cells: number[]
  grains: number
  weight: number
}

const KITS: Partial<Record<Surface, Ground2>> = {
  snow: { dust: [0.94, 0.97, 1], haze: 0.52, girth: 1.15, plume: 1, slip: 1.6, grain: [0.95, 0.97, 1], cells: [0, 1, 8, 11], grains: 1, weight: 0.8 },
  ice: { dust: [0.94, 0.97, 1], haze: 0.24, girth: 0.6, plume: 0.12, slip: 1.1, grain: [0.9, 0.96, 1], cells: [15, 11], grains: 0.25, weight: 0.8 },
  sand: { dust: [0.86, 0.68, 0.45], haze: 0.46, girth: 1.05, plume: 0.85, slip: 1.6, grain: [0.74, 0.56, 0.36], cells: [8, 9, 10], grains: 1.1, weight: 1.15 },
  wetsand: { dust: [0.6, 0.5, 0.36], haze: 0.16, girth: 0.6, plume: 0.25, slip: 0.7, grain: [0.4, 0.3, 0.2], cells: [8, 9, 4], grains: 0.8, weight: 1.2 },
  dirt: { dust: [0.58, 0.44, 0.3], haze: 0.44, girth: 1.1, plume: 0.8, slip: 1.5, grain: [0.27, 0.18, 0.11], cells: [8, 9, 10], grains: 0.55, weight: 1.15 },
  mud: { dust: [0.3, 0.22, 0.15], haze: 0.12, girth: 0.5, plume: 0.1, slip: 0.6, grain: [0.17, 0.11, 0.07], cells: [8, 9, 10, 11], grains: 1.2, weight: 1.25 },
  grass: { dust: [0.5, 0.45, 0.3], haze: 0.14, girth: 0.7, plume: 0.14, slip: 0.9, grain: [0.3, 0.42, 0.1], cells: [12, 13, 12, 13, 9], grains: 0.75, weight: 0.7 },
  asphalt: { dust: [0.78, 0.8, 0.84], haze: 0.4, girth: 0.95, plume: 0, slip: 1.7, grain: [0.1, 0.1, 0.1], cells: [10], grains: 0, weight: 1 },
  stone: { dust: [0.76, 0.76, 0.78], haze: 0.34, girth: 0.85, plume: 0, slip: 1.4, grain: [0.4, 0.38, 0.35], cells: [10], grains: 0.12, weight: 1.1 },
  wood: { dust: [0.7, 0.68, 0.64], haze: 0.22, girth: 0.7, plume: 0, slip: 1, grain: [0.4, 0.28, 0.16], cells: [13], grains: 0.08, weight: 0.8 },
  metal: { dust: [0.76, 0.78, 0.82], haze: 0.26, girth: 0.7, plume: 0, slip: 1.2, grain: [1, 0.6, 0.2], cells: [14], grains: 0, weight: 1 }
}

const EXHAUST = new THREE.Vector3(0.605, 0.385, 2.05)
const spot = new THREE.Vector3()
const side = new THREE.Vector3()
const back = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

export class CarAir {
  #burst: Burst
  #ripples: Ripples
  #ground: Ground
  #random = seeded(90210)
  #shot = blankShot()
  #puffDebt = [0, 0, 0, 0]
  #grainDebt = [0, 0, 0, 0]
  #ringRun = 0
  #wet = 0
  #drip = 0
  #breath = 0
  #boosting = 0
  #splashed = 0
  #share: number
  #off: (() => void)[]
  #time = 0

  constructor(burst: Burst, ripples: Ripples, ground: Ground, events: Events, share: number) {
    this.#burst = burst
    this.#ripples = ripples
    this.#ground = ground
    this.#share = share
    this.#off = [events.on('impact', ({ kind, force, position }) => this.#hit(kind, force, position)), events.on('splash', ({ force, position }) => this.#splash(force, position))]
  }

  #spread(range: number) {
    return (this.#random() - 0.5) * 2 * range
  }

  #hit(kind: ImpactKind, force: number, at: THREE.Vector3) {
    const shot = this.#shot
    const time = this.#time
    const random = this.#random
    const hard = kind === 'metal' || kind === 'stone'
    if (hard && force > 0.16) {
      const count = Math.round((kind === 'metal' ? 34 : 12) * Math.min(1.2, force + 0.25) * this.#share)
      for (let i = 0; i < count; i++) {
        const turn = random() * Math.PI * 2
        const fast = 2.4 + random() * 7.5 * (0.5 + force)
        shot.x = at.x + this.#spread(0.08)
        shot.y = at.y + this.#spread(0.08)
        shot.z = at.z + this.#spread(0.08)
        shot.vx = Math.cos(turn) * fast * 0.8
        shot.vy = 0.8 + random() * 5.2
        shot.vz = Math.sin(turn) * fast * 0.8
        shot.life = 0.35 + random() * 0.75
        shot.from = 0.02
        shot.to = 0.009
        shot.drag = 1.3
        shot.fall = 9.8
        shot.r = 9
        shot.g = 4.6
        shot.b = 1.5
        shot.alpha = 1
        shot.cell = 14
        shot.glow = true
        this.#burst.bit(shot, time)
      }
    }
    const soft = kind === 'snow' ? KITS.snow : kind === 'sand' ? KITS.sand : kind === 'stone' ? KITS.stone : kind === 'wood' ? KITS.wood : null
    if (!soft || force < 0.12) return
    const many = Math.round((kind === 'snow' ? 7 : 4) * (0.5 + force) * this.#share)
    for (let i = 0; i < many; i++) this.#cloud(soft, at.x + this.#spread(0.3), at.y + 0.15, at.z + this.#spread(0.3), this.#spread(1.6), 0.8 + random() * 1.6, this.#spread(1.6), 0.8 + force)
    for (let i = 0; i < many * 3; i++) this.#grain(soft, at.x, at.y + 0.1, at.z, this.#spread(3.4), 1 + random() * 3.4, this.#spread(3.4))
  }

  #cloud(kit: Ground2, x: number, y: number, z: number, vx: number, vy: number, vz: number, gain: number) {
    const shot = this.#shot
    const random = this.#random
    shot.x = x
    shot.y = y
    shot.z = z
    shot.vx = vx
    shot.vy = vy
    shot.vz = vz
    const small = random() < 0.42
    shot.life = small ? 0.5 + random() * 0.55 : 0.9 + random() * 1.25
    shot.from = 0.17 + random() * 0.16
    shot.to = kit.girth * (small ? 0.42 + random() * 0.3 : 0.85 + random() * 0.85) * (0.7 + 0.4 * gain)
    shot.drag = small ? 1.5 : 2.3
    shot.fall = -0.25
    shot.r = kit.dust[0]
    shot.g = kit.dust[1]
    shot.b = kit.dust[2]
    shot.alpha = Math.min(0.7, kit.haze * gain * (small ? 0.85 : 0.62))
    shot.glow = false
    this.#burst.puff(shot, this.#time)
  }

  #grain(kit: Ground2, x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const shot = this.#shot
    const random = this.#random
    const shade = 0.75 + random() * 0.5
    shot.x = x
    shot.y = y
    shot.z = z
    shot.vx = vx
    shot.vy = vy
    shot.vz = vz
    shot.life = 0.55 + random() * 0.75
    shot.cell = kit.cells[Math.floor(random() * kit.cells.length)]
    const wide = shot.cell === 12 || shot.cell === 13 ? 0.05 + random() * 0.04 : 0.014 + random() * random() * 0.05
    shot.from = wide
    shot.to = wide * 0.85
    shot.drag = 0.7
    shot.fall = 9.8 * kit.weight
    shot.r = kit.grain[0] * shade
    shot.g = kit.grain[1] * shade
    shot.b = kit.grain[2] * shade
    shot.alpha = 0.95
    shot.glow = false
    this.#burst.bit(shot, this.#time)
  }

  #drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number) {
    const shot = this.#shot
    const random = this.#random
    shot.x = x
    shot.y = y
    shot.z = z
    shot.vx = vx
    shot.vy = vy
    shot.vz = vz
    shot.life = life
    shot.cell = size > 0.07 ? (random() < 0.5 ? 5 : 7) : random() < 0.4 ? 4 : 6
    shot.from = size
    shot.to = size * (shot.cell === 6 ? 0.8 : 1.9)
    shot.drag = 0.5
    shot.fall = 9.8
    shot.r = 0.95
    shot.g = 1
    shot.b = 1.04
    shot.alpha = 0.85
    shot.glow = false
    this.#burst.bit(shot, this.#time)
  }

  #spray(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, alpha: number) {
    const shot = this.#shot
    shot.x = x
    shot.y = y
    shot.z = z
    shot.vx = vx
    shot.vy = vy
    shot.vz = vz
    shot.life = 0.55 + this.#random() * 0.5
    shot.from = size * 0.3
    shot.to = size
    shot.drag = 1.5
    shot.fall = 5
    shot.r = 0.9
    shot.g = 0.96
    shot.b = 1
    shot.alpha = alpha
    shot.glow = false
    this.#burst.puff(shot, this.#time)
  }

  #splash(force: number, at: THREE.Vector3) {
    if (this.#time - this.#splashed < 0.18) return
    this.#splashed = this.#time
    const random = this.#random
    const level = this.#ground.water(at.x, at.z)
    const y = level > -1e5 ? Math.max(level, at.y - 0.6) : at.y
    const power = Math.min(1.4, 0.35 + force)
    const count = Math.round(26 * power * this.#share)
    for (let i = 0; i < count; i++) {
      const turn = random() * Math.PI * 2
      const out = 1.2 + random() * 3.6 * power
      const px = at.x + Math.cos(turn) * 0.7
      const pz = at.z + Math.sin(turn) * 0.7
      this.#drop(px, y + 0.05, pz, Math.cos(turn) * out, 1.6 + random() * 5.4 * power, Math.sin(turn) * out, 0.03 + random() * random() * 0.12, 0.8 + random() * 0.7)
      if (i % 4 === 0) this.#spray(px, y + 0.1, pz, Math.cos(turn) * out * 0.8, 1.4 + random() * 3.2 * power, Math.sin(turn) * out * 0.8, 0.9 + random() * 0.8, 0.5)
    }
    for (let i = 0; i < 3; i++) this.#ripples.add(at.x + this.#spread(0.4), y, at.z + this.#spread(0.4), 0.4, 2.2 + i * 1.3 * power, 1.4 + i * 0.6, 0.9, this.#time)
  }

  #wheel(index: number, wheel: WheelState, car: CarState, dt: number) {
    const random = this.#random
    const { x, y, z } = wheel.contactPoint
    const pace = Math.abs(car.speed)
    const rear = index > 1
    const kit = KITS[wheel.surface]
    if (!kit || !wheel.contact || car.submerged > 0.1) return
    const slip = Math.min(1, wheel.slip)
    const drive = Math.min(1, pace / 17)
    const amount = kit.plume * drive * drive * (rear ? 1 : 0.45) + kit.slip * Math.max(0, slip - (kit.plume ? 0.16 : 0.42)) * (rear ? 1 : 0.6)
    this.#puffDebt[index] = Math.min(4, this.#puffDebt[index] + amount * 36 * this.#share * dt)
    const throwing = Math.min(1.2, (0.35 * drive + slip) * (rear ? 1 : 0.55))
    this.#grainDebt[index] = Math.min(7, this.#grainDebt[index] + kit.grains * throwing * 60 * this.#share * dt)
    const spun = slip * 5.5
    while (this.#puffDebt[index] >= 1) {
      this.#puffDebt[index]--
      const lag = random() * dt
      this.#cloud(kit, x + this.#spread(0.16) - car.velocity.x * lag, y + 0.12 + random() * 0.12, z + this.#spread(0.16) - car.velocity.z * lag, car.velocity.x * 0.34 - back.x * -spun * 0.35 + this.#spread(0.7), 0.7 + random() * 1.3 + drive * 0.9, car.velocity.z * 0.34 - back.z * -spun * 0.35 + this.#spread(0.7), 0.55 + Math.min(0.7, amount * 0.6))
    }
    while (this.#grainDebt[index] >= 1) {
      this.#grainDebt[index]--
      const fast = pace * 0.22 + spun
      this.#grain(kit, x + this.#spread(0.1), y + 0.04, z + this.#spread(0.1), car.velocity.x * 0.42 + back.x * fast * random() + side.x * this.#spread(1.2), 1 + random() * (1.8 + fast * 0.42), car.velocity.z * 0.42 + back.z * fast * random() + side.z * this.#spread(1.2))
    }
  }

  #wade(car: CarState, dt: number) {
    const random = this.#random
    const pace = Math.abs(car.speed)
    if (car.submerged > 0.02) {
      this.#wet = Math.min(7, this.#wet + dt * 9)
      const level = this.#ground.water(car.position.x, car.position.z)
      if (level < -1e5) return
      this.#ringRun += pace * dt
      const spacing = 0.62
      if (this.#ringRun > spacing) {
        this.#ringRun = 0
        const bow = Math.min(1, pace / 6)
        for (const s of [-1, 1]) {
          spot.copy(car.position).addScaledVector(car.forward, 1.7).addScaledVector(side, s * 0.85)
          this.#ripples.add(spot.x, level, spot.z, 0.3, 1.1 + bow * 1.5, 1.1 + bow * 1.3, 0.45 + bow * 0.5, this.#time)
        }
        spot.copy(car.position).addScaledVector(car.forward, -2)
        this.#ripples.add(spot.x, level, spot.z, 0.6, 2.1, 2.2, 0.35 + bow * 0.4, this.#time)
      }
      if (pace < 1.6) return
      const rate = Math.min(1, pace / 9) * Math.min(1, car.submerged * 5)
      this.#drip += rate * 90 * this.#share * dt
      while (this.#drip >= 1) {
        this.#drip--
        const s = random() < 0.5 ? -1 : 1
        const front = random() < 0.7
        spot.copy(car.position).addScaledVector(car.forward, front ? 1.55 : -1.3).addScaledVector(side, s * 0.92)
        const out = s * (1.6 + random() * 3.4 * rate)
        this.#drop(spot.x, level + 0.06, spot.z, car.velocity.x * 0.55 + side.x * out, 1.2 + random() * 4.2 * rate, car.velocity.z * 0.55 + side.z * out, 0.025 + random() * random() * 0.1, 0.6 + random() * 0.6)
        if (random() < 0.24) this.#spray(spot.x, level + 0.12, spot.z, car.velocity.x * 0.6 + side.x * out * 0.8, 1 + random() * 2.4 * rate, car.velocity.z * 0.6 + side.z * out * 0.8, 0.7 + random() * 0.8 * (0.5 + rate), 0.42 * (0.4 + rate))
      }
      return
    }
    if (this.#wet <= 0) return
    this.#wet -= dt
    this.#drip += Math.min(1, this.#wet / 4) * 26 * this.#share * dt
    while (this.#drip >= 1) {
      this.#drip--
      spot.copy(car.position).addScaledVector(car.forward, this.#spread(1.9)).addScaledVector(side, this.#spread(0.85))
      this.#drop(spot.x, car.position.y + 0.34 + random() * 0.2, spot.z, car.velocity.x * 0.9, -0.2, car.velocity.z * 0.9, 0.014 + random() * 0.012, 0.4)
    }
  }

  #pipe(car: CarState, dt: number) {
    const random = this.#random
    const fresh = car.boost && this.#boosting <= 0
    this.#boosting = car.boost ? 0.12 : this.#boosting - dt
    this.#breath += dt * (car.boost ? 34 : 0) + (fresh ? 9 : 0)
    if (this.#breath < 1) return
    spot.copy(EXHAUST).applyQuaternion(car.quaternion).add(car.position)
    const shot = this.#shot
    while (this.#breath >= 1) {
      this.#breath--
      const hot = random() < 0.55
      const fast = 2.2 + random() * 2.6
      shot.x = spot.x + this.#spread(0.02)
      shot.y = spot.y + this.#spread(0.02)
      shot.z = spot.z + this.#spread(0.02)
      shot.vx = car.velocity.x * 0.93 + back.x * fast
      shot.vy = car.velocity.y * 0.9 + 0.12
      shot.vz = car.velocity.z * 0.93 + back.z * fast
      shot.life = hot ? 0.13 + random() * 0.1 : 0.45 + random() * 0.35
      shot.from = hot ? 0.075 : 0.08
      shot.to = hot ? 0.2 : 0.5
      shot.drag = 2.4
      shot.fall = -0.5
      const blue = random()
      shot.r = hot ? 3.4 - blue * 2.2 : 0.42
      shot.g = hot ? 1.35 - blue * 0.3 : 0.43
      shot.b = hot ? 0.3 + blue * 2.6 : 0.46
      shot.alpha = hot ? 0.9 : 0.26
      shot.glow = hot
      this.#burst.puff(shot, this.#time)
    }
  }

  update(frame: Frame, car: CarState) {
    this.#time = frame.time
    const dt = Math.min(frame.dt, 0.05)
    back.copy(car.forward).multiplyScalar(car.reverse ? 1 : -1)
    side.crossVectors(car.forward, UP).normalize()
    for (let i = 0; i < 4; i++) this.#wheel(i, car.wheels[i], car, dt)
    this.#wade(car, dt)
    this.#pipe(car, dt)
  }

  dispose() {
    for (const off of this.#off) off()
  }
}
