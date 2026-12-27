import type { Puppet } from '../../life/skin/puppet.ts'
import type { Kin } from '../draw/coats.ts'
import { Extra, type Pose } from '../draw/extra.ts'
import { Lids } from '../draw/lids.ts'
import type { Stage } from '../draw/stage.ts'
import { TAU, clamp, damp, lerp, seeded, wrapAngle } from '../math.ts'
import type { Field } from './field.ts'
import { Flyer, type Agility } from './flyer.ts'
import { Springs } from './spring.ts'

export const POWER = 0
export const FOLD_FORE = 1
export const FOLD_HIND = 2
export const CROUCH = 3
export const FLARE = 4
export const FAN = 5
export const DROP = 6
export const ARMS = 7
export const LEGS = 8
export const LOOK_YAW = 9
export const LOOK_PITCH = 10
export const TILT = 11
export const JAW = 12
export const EARS = 13
export const SQUINT = 14
export const SHOW_R = 15
export const SHOW_L = 16
export const LEAN = 17
const COUNT = 18

export interface Wish {
  power: number
  fold: number
  crouch: number
  flare: number
  fan: number
  drop: number
  legs: number
  stand: number
  lookYaw: number
  lookPitch: number
  tilt: number
  jaw: number
  ears: number
  squint: number
  open: number
  lean: number
  pace: number
}

const calm = (): Wish => ({ power: 0.7, fold: 0, crouch: 0, flare: 0, fan: 0.4, drop: 0, legs: 0, stand: 0, lookYaw: 0, lookPitch: 0, tilt: 0, jaw: 0, ears: 0, squint: 0.14, open: 0, lean: 0, pace: 1 })
const REST_WISH = calm()

export interface Frame {
  size: number
  feet: number
  tail: number
  heave: number
  head: number
  rate: readonly [number, number]
  agility: Agility
}

export abstract class Limber {
  readonly extra: Extra
  readonly flyer: Flyer
  readonly frame: Frame
  readonly wish = calm()
  readonly random: () => number
  readonly springs = new Springs(COUNT)
  size: number
  chirp = 0
  shake = 0
  standing = 0
  protected phase: number
  protected clock: number
  protected flick = 0
  protected readonly sway: Float32Array
  protected readonly dip: Float32Array
  readonly #lids: Lids
  readonly #bend: Pose = (puppet) => this.pose(puppet)
  #flickWait = 2

  protected constructor(kin: Kin, field: Field, pick: number, frame: Frame, coat = pick) {
    this.frame = frame
    this.size = frame.size
    this.extra = new Extra(kin, coat)
    this.random = seeded(pick * 7919 + 101)
    this.flyer = new Flyer(field, frame.agility, (pick % 7) * 0.05)
    this.#lids = new Lids(this.random, 3.6)
    this.phase = pick * 2.3
    this.clock = pick * 11.7
    this.sway = new Float32Array(frame.tail)
    this.dip = new Float32Array(frame.tail)
    this.springs.set(FAN, 0.4)
    this.springs.set(POWER, 0.7)
  }

  protected abstract pose(puppet: Puppet): void

  easy() {
    Object.assign(this.wish, REST_WISH)
  }

  stand(share: number) {
    this.standing = share
  }

  get beat() {
    return this.phase
  }

  get feet() {
    return this.frame.feet * this.size
  }

  settle(fold: number) {
    this.springs.set(FOLD_FORE, fold)
    this.springs.set(FOLD_HIND, fold)
    this.springs.set(POWER, fold ? 0 : 0.7)
    this.sway.fill(0)
    this.dip.fill(0)
  }

  gaze(x: number, y: number, z: number, strength = 1) {
    const { spot, yaw, pitch } = this.flyer
    const dx = x - spot[0]
    const dy = y - spot[1] - 0.52 * this.size
    const dz = z - spot[2]
    const flat = Math.hypot(dx, dz)
    const bearing = wrapAngle(Math.atan2(-dx, -dz) - yaw)
    this.wish.lookYaw = clamp(bearing, -1.75, 1.75) * strength
    this.wish.lookPitch = clamp(Math.atan2(dy, flat) - pitch, -1.05, 0.8) * strength
    return Math.abs(bearing)
  }

  update(dt: number) {
    const { flyer, springs, wish } = this
    this.clock += dt
    this.chirp = Math.max(0, this.chirp - dt * 1.9)
    this.shake = Math.max(0, this.shake - dt * 1.1)
    const power = springs.pull(POWER, wish.power, 7, 0.9, dt)
    const rate = lerp(this.frame.rate[0], this.frame.rate[1], clamp(power, 0, 1.2)) * wish.pace
    this.phase = (this.phase + dt * TAU * rate) % (TAU * 64)
    springs.pull(FOLD_HIND, wish.fold, 7.5, 0.72, dt)
    springs.pull(FOLD_FORE, clamp(springs.at[FOLD_HIND] * 1.5 - (wish.fold > 0.5 ? 0.5 : 0), 0, 1), 9, 0.74, dt)
    springs.pull(CROUCH, wish.crouch, 13, 0.5, dt)
    springs.pull(FLARE, wish.flare, 6, 0.8, dt)
    springs.pull(FAN, wish.fan, 9, 0.6, dt)
    springs.pull(DROP, wish.drop, 7, 0.7, dt)
    springs.pull(ARMS, wish.legs, 8, 0.62, dt)
    springs.pull(LEGS, wish.legs, 7, 0.66, dt)
    springs.pull(LOOK_YAW, wish.lookYaw, 7.5, 0.82, dt)
    springs.pull(LOOK_PITCH, wish.lookPitch, 7.5, 0.84, dt)
    springs.pull(TILT, wish.tilt, 8, 0.6, dt)
    springs.pull(JAW, wish.jaw + (this.chirp > 0.35 ? 0.8 : 0), 22, 0.8, dt)
    springs.pull(EARS, wish.ears + this.chirp * 0.6, 12, 0.45, dt)
    springs.pull(SQUINT, wish.squint, 9, 0.9, dt)
    springs.pull(SHOW_R, Math.max(0, wish.open), 6, 0.6, dt)
    springs.pull(SHOW_L, Math.max(0, -wish.open), 6, 0.6, dt)
    springs.pull(LEAN, wish.lean, 6, 0.7, dt)
    let sway = clamp(-flyer.turning * 0.34, -0.6, 0.6)
    let dip = clamp(flyer.climbing * 0.3, -0.42, 0.42)
    for (let i = 0; i < this.sway.length; i++) {
      this.sway[i] += (sway - this.sway[i]) * damp(7.5, dt)
      this.dip[i] += (dip - this.dip[i]) * damp(7.5, dt)
      sway = this.sway[i]
      dip = this.dip[i]
    }
    this.#flickWait -= dt
    if (this.#flickWait < 0) {
      this.#flickWait = 0.8 + this.random() * 3.4
      this.flick = 1
    }
    this.flick = Math.max(0, this.flick - dt * 3.2)
    const blink = this.#lids.tick(dt, 6)
    this.extra.shut = Math.max(blink, springs.at[SQUINT] - this.chirp * 0.3)
  }

  get heave() {
    const { at } = this.springs
    return -Math.sin(this.phase - 0.35) * at[POWER] * (1 - at[FOLD_HIND]) * this.frame.heave * this.size
  }

  show(stage: Stage) {
    const { flyer, springs, size } = this
    const { spot, yaw, pitch, roll } = flyer
    const { at } = springs
    const lift = this.heave - at[CROUCH] * 0.3 * size * this.standing
    const shiver = this.shake > 0 ? Math.sin(this.shake * 46) * this.shake * 0.24 : 0
    return stage.draw(this.extra, spot[0], spot[1] + lift, spot[2], size, yaw, pitch + at[FLARE] * 0.75 + at[LEAN] + Math.cos(this.phase - 0.3) * 0.05 * at[POWER], roll + shiver, this.#bend)
  }
}
