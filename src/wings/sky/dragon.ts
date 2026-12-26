import { Extra, type Pose } from '../draw/extra.ts'
import { Lids } from '../draw/lids.ts'
import type { Stage } from '../draw/stage.ts'
import { twist } from '../draw/turn.ts'
import { TAU, clamp, damp, lerp, seeded, wrapAngle } from '../math.ts'

export const DRAGON_BONES = [
  'chest', 'neck1', 'neck2', 'head', 'jaw', 'earR', 'earL', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'fan',
  'wing1R', 'wing1L', 'wing2R', 'wing2L', 'wing3R', 'wing3L', 'wing4R', 'wing4L', 'armR', 'armL', 'legR', 'legL'
] as const
export type DragonBones = Record<(typeof DRAGON_BONES)[number], number>

export interface Build {
  size: number
  head: number
  beat: number
  reach: number
}

export const ADULT: Build = { size: 7, head: 1, beat: 0.44, reach: 1 }
export const CHILD: Build = { size: 2.3, head: 1.4, beat: 1, reach: 1.12 }

const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'] as const
const WINGS = [['wing1R', 'wing2R', 'wing3R', 'wing4R'], ['wing1L', 'wing2L', 'wing3L', 'wing4L']] as const
const SWING = [0.62, 0.44, 0.38, 0.36]
const REST = [0.12, -0.05, -0.07, -0.06]
const LAG = 0.74
const CURIOUS = 130

export class Dragon {
  readonly extra: Extra
  readonly bones: DragonBones
  readonly build: Build
  readonly spot = new Float32Array(3)
  yaw = 0
  pitch = 0
  roll = 0
  speed = 15
  turning = 0
  climbing = 0
  call = 0
  power = 0.6
  #phase: number
  #clock: number
  #plan = 4
  #flapping = true
  #sway = new Float32Array(TAIL.length)
  #dip = new Float32Array(TAIL.length)
  #lookYaw = 0
  #lookPitch = 0
  #lids: Lids
  #random: () => number

  constructor(build: Build, bones: DragonBones, pick: number) {
    this.build = build
    this.bones = bones
    this.extra = new Extra('dragon', pick)
    this.#random = seeded(pick * 977 + 31)
    this.#lids = new Lids(this.#random, 5)
    this.#phase = pick * 2.1
    this.#clock = pick * 17
  }

  reset() {
    this.#sway.fill(0)
    this.#dip.fill(0)
  }

  update(dt: number, watch: Float32Array | number[]) {
    this.#clock += dt
    this.call = Math.max(0, this.call - dt * 0.55)
    this.#plan -= dt
    if (this.#plan < 0) {
      this.#flapping = !this.#flapping
      this.#plan = this.#flapping ? 5 + this.#random() * 5 : 2.4 + this.#random() * 2.6
    }
    const wish = clamp((this.#flapping ? 0.74 : 0.08) + this.climbing * 1.3 + this.pitch * 1.1, 0.05, 1)
    this.power += (wish - this.power) * damp(1.3, dt)
    this.#phase = (this.#phase + dt * TAU * this.build.beat * lerp(0.7, 1.22, this.power)) % (TAU * 64)
    let sway = clamp(-this.turning * 0.55, -0.34, 0.34)
    let dip = clamp(this.climbing * 0.5, -0.24, 0.24)
    for (let i = 0; i < TAIL.length; i++) {
      this.#sway[i] += (sway - this.#sway[i]) * damp(3.4, dt)
      this.#dip[i] += (dip - this.#dip[i]) * damp(3.4, dt)
      sway = this.#sway[i]
      dip = this.#dip[i]
    }
    const { spot } = this
    const dx = watch[0] - spot[0]
    const dy = watch[1] - spot[1]
    const dz = watch[2] - spot[2]
    const flat = Math.hypot(dx, dz)
    const away = Math.hypot(flat, dy)
    const bearing = wrapAngle(Math.atan2(-dx, -dz) - this.yaw)
    const keen = away < CURIOUS && Math.abs(bearing) < 2 ? 1 : 0
    const idle = Math.sin(this.#clock * 0.4) * 0.25
    this.#lookYaw += ((keen ? clamp(bearing, -1.15, 1.15) : idle + clamp(this.turning * 0.8, -0.4, 0.4)) - this.#lookYaw) * damp(1.8, dt)
    this.#lookPitch += ((keen ? clamp(Math.atan2(dy, flat) - this.pitch, -0.95, 0.5) : -this.pitch * 0.4) - this.#lookPitch) * damp(1.8, dt)
    this.extra.shut = this.#lids.tick(dt, 3.6) || -0.28 * Math.min(1, this.call * 2)
  }

  get heave() {
    return -Math.sin(this.#phase - 0.5) * this.power * 0.085 * this.build.size
  }

  show(stage: Stage) {
    const { spot, build } = this
    return stage.draw(this.extra, spot[0], spot[1] + this.heave, spot[2], build.size, this.yaw, this.pitch + Math.cos(this.#phase - 0.4) * 0.05 * this.power, this.roll, this.#pose)
  }

  #pose: Pose = (puppet) => {
    const { bones: b, build, power, call } = this
    const phase = this.#phase + Math.sin(this.#phase) * 0.25
    const clock = this.#clock
    const breeze = clock * 1.7
    for (let side = 0; side < 2; side++) {
      const out = side ? -1 : 1
      const lean = -this.roll * 0.12
      for (let i = 0; i < 4; i++) {
        const bone = b[WINGS[side][i]]
        const wave = phase - i * LAG - side * 0.05
        const rise = Math.cos(wave)
        const swing = REST[i] * (1 - power * 0.4) + SWING[i] * power * build.reach * Math.sin(wave) + Math.sin(breeze + i * 1.1 + side * 2) * 0.018 * (i + 1)
        twist(puppet, bone, power * (i ? 0.09 : 0.2) * rise, 0, 0)
        twist(puppet, bone, 0, -out * power * (i ? 0.12 : 0.06) * Math.max(0, rise), 0)
        twist(puppet, bone, 0, 0, out * swing + (i ? 0 : lean))
      }
      const flick = Math.max(0, Math.sin(clock * 0.9 + side * 1.9) - 0.93) * 6
      const ear = b[side ? 'earL' : 'earR']
      twist(puppet, ear, -0.22 - this.speed * 0.012 + Math.sin(breeze * 2.3 + side) * 0.05 + call * 0.5, -out * (0.12 + flick * 0.5), out * (Math.sin(phase - 1.2) * 0.12 * power - call * 0.25))
      twist(puppet, b[side ? 'armL' : 'armR'], -0.75 + Math.sin(phase - 0.8 + side) * 0.1 * power, 0, out * 0.12)
      twist(puppet, b[side ? 'legL' : 'legR'], -1.05 + Math.sin(phase - 1.3 + side * 0.7) * 0.12 * power, 0, out * 0.1)
    }
    const nod = Math.cos(phase - 0.9) * 0.07 * power
    twist(puppet, b.chest, Math.cos(phase - 0.4) * 0.04 * power, this.turning * 0.12, 0)
    twist(puppet, b.neck1, this.#lookPitch * 0.24 - nod, this.#lookYaw * 0.3, 0)
    twist(puppet, b.neck2, this.#lookPitch * 0.3 - nod * 0.6 + call * 0.12, this.#lookYaw * 0.32, 0)
    twist(puppet, b.head, this.#lookPitch * 0.46 + nod * 1.3 + call * 0.2, this.#lookYaw * 0.38, Math.sin(clock * 0.31) * 0.12 + this.#lookYaw * 0.14)
    twist(puppet, b.jaw, -0.62 * Math.min(1, call * 1.6) - (0.05 + 0.05 * Math.sin(breeze)) * power, 0, 0)
    puppet.size[b.head] = build.head
    for (let i = 0; i < TAIL.length; i++) {
      const wave = Math.sin(phase - 1.1 - i * 0.7) * 0.1 * power + Math.sin(clock * 1.1 - i * 0.8) * 0.035
      twist(puppet, b[TAIL[i]], this.#dip[i] * 0.4 + wave, this.#sway[i] * 0.42 + Math.sin(clock * 0.85 - i * 0.75) * 0.075, 0)
    }
    twist(puppet, b.fan, Math.sin(phase - 4.9) * 0.16 * power, 0, clamp(-this.roll, -0.5, 0.5) * 0.7)
  }
}
