import { Extra, type Pose } from '../draw/extra.ts'
import { Lids } from '../draw/lids.ts'
import type { Stage } from '../draw/stage.ts'
import { twist } from '../draw/turn.ts'
import { TAU, clamp, damp, ease, lerp, seeded, wrapAngle } from '../math.ts'

export interface Habit {
  size: number
  cruise: number
  slow: number
  fast: number
  turn: number
  climb: number
  beat: number
  reach: number
  hand: number
  raise: number
  droop: number
  sweep: number
  hip: number
  leg: number
  upright: number
  glide: number
}

export const HABITS = {
  gull: { size: 1.75, cruise: 9.5, slow: 6, fast: 15, turn: 1.35, climb: 0.7, beat: 2.2, reach: 0.72, hand: 0.55, raise: 0.2, droop: -0.26, sweep: 0.16, hip: 0.1, leg: 0.135, upright: 0.12, glide: 0.7 },
  dove: { size: 1.95, cruise: 9, slow: 5.5, fast: 15, turn: 2.1, climb: 0.95, beat: 4.4, reach: 1, hand: 0.6, raise: 0.42, droop: -0.12, sweep: 0.1, hip: 0.085, leg: 0.073, upright: 0.16, glide: 0.2 },
  toucan: { size: 1.75, cruise: 8.5, slow: 5.5, fast: 13, turn: 1.7, climb: 0.8, beat: 3.6, reach: 0.8, hand: 0.55, raise: 0.12, droop: -0.12, sweep: 0.12, hip: 0.095, leg: 0.082, upright: 0.36, glide: 0.4 },
  macaw: { size: 1.7, cruise: 11, slow: 6.5, fast: 16, turn: 1.4, climb: 0.7, beat: 3.1, reach: 0.65, hand: 0.45, raise: 0.1, droop: -0.14, sweep: 0.12, hip: 0.1, leg: 0.082, upright: 0.48, glide: 0.12 },
  owl: { size: 2, cruise: 7, slow: 4.5, fast: 11, turn: 1.2, climb: 0.6, beat: 1.8, reach: 0.65, hand: 0.45, raise: 0.16, droop: -0.08, sweep: 0.1, hip: 0.125, leg: 0.091, upright: 0.34, glide: 0.6 },
  goose: { size: 2.3, cruise: 11, slow: 8, fast: 16, turn: 0.7, climb: 0.5, beat: 1.35, reach: 0.6, hand: 0.5, raise: 0.12, droop: -0.12, sweep: 0.12, hip: 0.1, leg: 0.12, upright: 0.1, glide: 0.3 }
} satisfies Record<string, Habit>

export type Kind = keyof typeof HABITS

export interface Perch {
  x: number
  y: number
  z: number
  yaw: number
  taken: boolean
}

export const Mode = { Perched: 0, Leaping: 1, Flying: 2, Landing: 3 } as const
export type Mode = (typeof Mode)[keyof typeof Mode]

const RISE = 0.13
const SIDES = [1, -1]

export const BIRD_BONES = ['neck', 'head', 'jaw', 'tail', 'armR', 'armL', 'handR', 'handL', 'legR', 'legL', 'foldR', 'foldL'] as const
export type BirdBones = Record<(typeof BIRD_BONES)[number], number>

export class Bird {
  readonly habit: Habit
  readonly kind: Kind
  readonly extra: Extra
  readonly bones: BirdBones
  x = 0
  y = 0
  z = 0
  yaw = 0
  pitch = 0
  roll = 0
  speed = 0
  mode: Mode = Mode.Perched
  clock = 0
  call = 0
  size: number
  perch: Perch | null = null
  headYaw = 0
  headPitch = 0
  headLean = 0
  lookYaw = 0
  lookPitch = 0
  lookLean = 0
  walking = 0
  bow = 0
  #random: () => number
  #phase: number
  #power = 0
  #turning = 0
  #climbing = 0
  #fold = 1
  #tail = 0
  #cock = 0
  #legs = 1
  #glance = 0
  #burst = 0
  #boost = 0
  #from = new Float32Array(6)
  #long = 1
  #settle = 9
  #arm = 0
  #wrist = 0
  #trail = 0
  #twist = 0
  #tilt = 0
  #lids: Lids
  #shut = 0

  constructor(kind: Kind, bones: BirdBones, seed: number, pick = 0, crowned = false) {
    this.kind = kind
    this.habit = HABITS[kind]
    this.bones = bones
    this.extra = new Extra(kind, pick, crowned)
    this.#random = seeded(seed * 7919 + 13)
    this.#lids = new Lids(this.#random)
    this.#phase = this.#random() * TAU
    this.size = this.habit.size * (0.92 + this.#random() * 0.16)
    this.#glance = this.#random() * 2
  }

  get random() {
    return this.#random
  }

  get stand() {
    const { hip, leg, upright } = this.habit
    return (hip * Math.cos(upright) + leg) * this.size
  }

  sit(x: number, y: number, z: number, yaw: number, perch: Perch | null = null) {
    this.x = x
    this.y = y + this.stand
    this.z = z
    this.yaw = yaw
    this.pitch = this.habit.upright
    this.roll = this.speed = 0
    this.mode = Mode.Perched
    this.clock = 0
    this.#fold = 1
    this.#legs = 1
    this.#tail = 0
    this.#settle = 9
    this.perch = perch
  }

  soar(x: number, y: number, z: number, yaw: number) {
    this.x = x
    this.y = y
    this.z = z
    this.yaw = yaw
    this.pitch = this.roll = 0
    this.speed = this.habit.cruise
    this.mode = Mode.Flying
    this.#fold = this.#legs = 0
    this.#tail = 0.35
  }

  leap(yaw: number, force = 1) {
    if (this.mode !== Mode.Perched) return
    this.mode = Mode.Leaping
    this.call = 1
    this.clock = 0
    this.#boost = 1.1 + 0.9 * force
    this.lookYaw = 0
    this.#from[3] = yaw
    if (this.perch) this.perch.taken = false
    this.perch = null
  }

  land(perch: Perch) {
    const { habit } = this
    const cy = Math.cos(this.pitch) * this.speed
    this.mode = Mode.Landing
    this.clock = 0
    this.perch = perch
    perch.taken = true
    const from = this.#from
    from[0] = this.x
    from[1] = this.y
    from[2] = this.z
    from[3] = -Math.sin(this.yaw) * cy
    from[4] = Math.sin(this.pitch) * this.speed
    from[5] = -Math.cos(this.yaw) * cy
    const gap = Math.hypot(perch.x - this.x, perch.y - this.y, perch.z - this.z)
    this.#long = Math.max(0.9, gap / (habit.cruise * 0.62))
  }

  away(x: number, z: number) {
    return Math.hypot(this.x - x, this.z - z)
  }

  steer(x: number, y: number, z: number, wanted: number, dt: number) {
    const { habit } = this
    const dx = x - this.x
    const dy = y - this.y
    const dz = z - this.z
    const swing = wrapAngle(Math.atan2(-dx, -dz) - this.yaw)
    const slope = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -habit.climb, habit.climb)
    this.#turning += (clamp(swing * 2.2, -habit.turn, habit.turn) - this.#turning) * damp(4, dt)
    this.#climbing += (clamp((slope - this.pitch) * 2.6, -1.3, 1.3) - this.#climbing) * damp(5, dt)
    this.yaw = wrapAngle(this.yaw + this.#turning * dt)
    this.pitch += this.#climbing * dt
    const goal = clamp(wanted - Math.sin(this.pitch) * 5, habit.slow, habit.fast)
    this.speed += (goal - this.speed) * damp(1.3, dt)
    const bank = clamp(Math.atan((this.speed * this.#turning) / 9.81) * 1.15, -1.25, 1.25)
    this.roll += (bank - this.roll) * damp(5, dt)
    const flat = Math.cos(this.pitch) * this.speed * dt
    this.x -= Math.sin(this.yaw) * flat
    this.y += Math.sin(this.pitch) * this.speed * dt
    this.z -= Math.cos(this.yaw) * flat
    this.#burst -= dt
    this.#boost = Math.max(0, this.#boost - dt)
    if (this.#burst < -habit.glide * (1.2 + this.#random() * 5)) this.#burst = 0.7 + this.#random() * 1.6
    const effort = Math.max(this.#boost > 0 ? 1.15 : 0, this.#burst > 0 ? 0.85 : 0, clamp((this.pitch + 0.02) * 3.4 + (goal - this.speed) * 0.25, 0, 1.1), 1 - habit.glide * 1.6)
    this.#flap(dt, this.pitch < -0.3 ? 0 : effort, 1 + (this.#boost > 0 ? 0.3 : 0))
    this.#fold += (clamp(-this.pitch * 0.9 - 0.3, 0, 0.4) - this.#fold) * damp(6, dt)
    this.#legs += (0 - this.#legs) * damp(3, dt)
    this.#tail += (clamp(0.25 + Math.abs(this.#turning) * 0.4 + (this.#boost > 0 ? 0.4 : 0), 0, 1) - this.#tail) * damp(4, dt)
    this.#cock += (-this.#climbing * 0.16 - this.#cock) * damp(6, dt)
    this.lookYaw = clamp(this.#turning * 0.35, -0.5, 0.5)
    this.lookPitch = -this.pitch * 0.5
    this.lookLean = -this.roll * 0.45
  }

  #flap(dt: number, power: number, quick: number) {
    const { habit } = this
    this.#power += (power - this.#power) * damp(power > this.#power ? 9 : 4, dt)
    const p = this.#power
    this.#phase += TAU * habit.beat * quick * dt * (0.62 + 0.38 * Math.min(1, p))
    if (this.#phase > TAU) this.#phase -= TAU
    const w = this.#phase + 0.32 * Math.sin(this.#phase)
    const s = Math.sin(w)
    const c = Math.cos(w)
    const still = 1 - Math.min(1, p)
    this.#arm = habit.raise * (still * 1 + 0.55 * (1 - still)) + p * habit.reach * s
    this.#wrist = habit.droop * still + p * (habit.hand * Math.sin(w - 1.15) - 0.1)
    this.#trail = habit.sweep * still * 0.6 + p * (0.1 + 0.62 * Math.max(0, Math.sin(w + 0.9)) ** 2)
    this.#twist = p * (c < 0 ? 0.42 * c : 0.34 * c) + still * 0.03
    this.#tilt = clamp(this.#turning * 0.09, -0.16, 0.16)
  }

  update(dt: number) {
    this.clock += dt
    this.call = Math.max(0, this.call - dt * 1.5)
    this.#shut = this.#lids.tick(dt)
    if (this.mode === Mode.Landing) this.#settleIn(dt)
    else if (this.mode === Mode.Leaping) this.#spring(dt)
    else if (this.mode === Mode.Perched) this.#rest(dt)
    const quick = damp(this.mode === Mode.Perched ? 15 : 7, dt)
    this.headYaw += (this.lookYaw - this.headYaw) * quick
    this.headPitch += (this.lookPitch - this.headPitch) * quick
    this.headLean += (this.lookLean - this.headLean) * quick
  }

  #spring(dt: number) {
    const { habit, clock } = this
    const from = this.#from
    if (clock < RISE) {
      const t = clock / RISE
      this.pitch = lerp(this.pitch, habit.upright * 0.6 + 0.1, damp(20, dt))
      this.y -= this.stand * 0.3 * dt * (1 - t) * 6
      this.#fold = 1 - ease(0.3, 1, t)
      this.#arm = lerp(this.#arm, 1.15, damp(24, dt))
      this.#wrist = lerp(this.#wrist, 0.25, damp(24, dt))
      this.yaw += clamp(wrapAngle(from[3] - this.yaw), -1, 1) * damp(9, dt)
      return
    }
    const t = clock - RISE
    this.#fold = Math.max(0, this.#fold - dt * 9)
    this.yaw += wrapAngle(from[3] - this.yaw) * damp(7, dt)
    const up = 3.6 - t * 3.2
    const out = 1.6 + t * 9
    this.pitch = lerp(this.pitch, 0.72, damp(9, dt))
    this.x -= Math.sin(this.yaw) * out * dt
    this.z -= Math.cos(this.yaw) * out * dt
    this.y += up * dt
    this.#flap(dt, 1.35, 1.35)
    this.#legs = lerp(this.#legs, 0.55, damp(5, dt))
    this.#tail = lerp(this.#tail, 1, damp(10, dt))
    this.lookPitch = -0.4
    if (t > 0.42) {
      this.mode = Mode.Flying
      this.speed = Math.max(habit.slow, Math.hypot(up, out))
      this.pitch = Math.min(this.pitch, habit.climb)
      this.#turning = this.#climbing = 0
    }
  }

  #settleIn(dt: number) {
    const { habit } = this
    const perch = this.perch!
    const from = this.#from
    const long = this.#long
    const t = Math.min(1, this.clock / long)
    const t2 = t * t
    const t3 = t2 * t
    const a = 2 * t3 - 3 * t2 + 1
    const b = (t3 - 2 * t2 + t) * long
    const c = 3 * t2 - 2 * t3
    const d = (t3 - t2) * long
    const goalY = perch.y + this.stand
    const flat = Math.hypot(perch.x - from[0], perch.z - from[2]) || 1
    const ex = ((perch.x - from[0]) / flat) * 1.1
    const ez = ((perch.z - from[2]) / flat) * 1.1
    const x = a * from[0] + b * from[3] + c * perch.x + d * ex
    const y = a * from[1] + b * from[4] + c * goalY + d * 0.9
    const z = a * from[2] + b * from[5] + c * perch.z + d * ez
    const vx = (x - this.x) / Math.max(dt, 1e-4)
    const vy = (y - this.y) / Math.max(dt, 1e-4)
    const vz = (z - this.z) / Math.max(dt, 1e-4)
    const run = Math.hypot(vx, vz)
    const near = ease(0.55, 0.96, t)
    if (dt > 0) {
      if (run > 0.5) {
        const swing = wrapAngle(Math.atan2(-vx, -vz) - this.yaw)
        this.yaw = wrapAngle(this.yaw + clamp(swing, -4 * dt, 4 * dt))
        this.roll += (clamp(swing * 3, -0.8, 0.8) * (1 - near) - this.roll) * damp(5, dt)
      }
      const path = Math.atan2(vy, run + 0.6)
      this.pitch += (path * (1 - near) + near * (habit.upright * 0.4 + 0.75) - this.pitch) * damp(7, dt)
      this.speed = Math.hypot(run, vy)
    }
    this.x = x
    this.y = y
    this.z = z
    this.#flap(dt, near > 0.02 ? 0.35 + near * 0.95 : clamp(vy * 0.3, 0, 0.8), 1 + near * 0.25)
    this.#arm += near * 0.25
    this.#fold = lerp(this.#fold, 0, damp(6, dt))
    this.#legs = lerp(this.#legs, ease(0.45, 0.8, t), damp(9, dt))
    this.#tail = lerp(this.#tail, 0.3 + near * 0.7, damp(7, dt))
    this.#cock = lerp(this.#cock, near * 0.5, damp(6, dt))
    this.lookPitch = -this.pitch * 0.75
    this.lookYaw = this.lookLean = 0
    if (t >= 1) {
      this.mode = Mode.Perched
      this.clock = 0
      this.#settle = 0
      this.speed = 0
    }
  }

  #rest(dt: number) {
    const { habit } = this
    this.#settle += dt
    const s = this.#settle
    this.#fold = lerp(this.#fold, s > 0.18 ? 1 : 0.1, damp(s > 0.18 ? 9 : 5, dt))
    this.#arm = lerp(this.#arm, 0.5, damp(5, dt))
    this.#wrist = lerp(this.#wrist, 0, damp(5, dt))
    this.#trail = lerp(this.#trail, 0.5, damp(6, dt))
    this.#twist = lerp(this.#twist, 0, damp(6, dt))
    this.#tail = lerp(this.#tail, 0, damp(4, dt))
    this.#legs = 1
    const bounce = s < 1.2 ? Math.sin(s * 15) * Math.exp(-s * 5) : 0
    this.#cock = lerp(this.#cock, bounce * 0.5, damp(12, dt))
    const pose = habit.upright - this.bow
    this.pitch += (pose + bounce * 0.22 - this.pitch) * damp(9, dt)
    this.roll += (0 - this.roll) * damp(8, dt)
    this.#glance -= dt
    if (this.#glance < 0 && this.walking <= 0) {
      const r = this.#random
      const curious = r()
      this.#glance = 0.5 + r() * 2.4
      this.lookYaw = (r() - 0.5) * (curious > 0.8 ? 2.7 : 1.5)
      this.lookPitch = -pose * 0.82 + (r() - 0.45) * 0.35
      this.lookLean = curious < 0.25 ? (r() - 0.5) * 1.1 : 0
    }
  }

  stroll(x: number, y: number, z: number, pace: number, dt: number) {
    const dx = x - this.x
    const dz = z - this.z
    const gap = Math.hypot(dx, dz)
    if (gap < 0.12) {
      this.walking = 0
      return true
    }
    this.walking += dt
    const swing = wrapAngle(Math.atan2(-dx, -dz) - this.yaw)
    this.yaw = wrapAngle(this.yaw + clamp(swing, -5 * dt, 5 * dt))
    const go = pace * clamp(1 - Math.abs(swing) * 0.8, 0, 1) * dt
    const beat = this.walking * pace * 21
    this.x -= Math.sin(this.yaw) * go
    this.z -= Math.cos(this.yaw) * go
    this.y = y + this.stand + Math.abs(Math.sin(beat)) * 0.012 * this.size
    this.roll = Math.sin(beat) * 0.07
    this.lookYaw = 0
    this.lookPitch = -this.pitch * 0.82 + Math.max(0, Math.sin(beat * 2)) * 0.2 - 0.08
    return false
  }

  drift(x: number, y: number, z: number, power: number, dt: number) {
    const vx = (x - this.x) / dt
    const vy = (y - this.y) / dt
    const vz = (z - this.z) / dt
    const run = Math.hypot(vx, vz)
    const swing = wrapAngle(Math.atan2(-vx, -vz) - this.yaw)
    const rate = clamp(swing * 9, -4, 4)
    this.yaw = wrapAngle(this.yaw + clamp(swing, -5 * dt, 5 * dt))
    this.pitch += (clamp(Math.atan2(vy, run + 0.01), -0.9, 0.9) - this.pitch) * damp(9, dt)
    this.roll += (clamp(rate * 0.55, -1.2, 1.2) - this.roll) * damp(6, dt)
    this.x = x
    this.y = y
    this.z = z
    this.speed = Math.hypot(run, vy)
    this.#fold = clamp(0.35 - power * 0.5, 0, 0.35)
    this.#legs = 0
    this.#tail = 0.3
    this.#flap(dt, power, 1)
  }

  gaze(yaw: number, pitch: number, lean = 0) {
    this.lookYaw = clamp(wrapAngle(yaw - this.yaw), -2.4, 2.4)
    this.lookPitch = pitch - this.pitch * 0.82
    this.lookLean = lean
    this.#glance = 0.4
  }

  show(stage: Stage) {
    const heave = this.mode === Mode.Perched ? 0 : -this.#power * Math.sin(this.#phase + 0.6) * 0.045 * this.size
    this.extra.shut = this.#shut || -0.22 * this.call
    stage.draw(this.extra, this.x, this.y + heave, this.z, this.size, this.yaw, this.pitch, this.roll, this.#pose)
  }

  #pose: Pose = (puppet) => {
    const { bones: b, headPitch, headYaw, headLean } = this
    const { size } = puppet
    const fold = this.#fold
    const spread = Math.max(0.02, 1 - ease(0.45, 0.95, fold))
    const tucked = Math.max(0.02, ease(0.5, 1, fold))
    const sweep = this.#trail * 0.55 + Math.min(fold, 0.5) * 1.5
    const down = lerp(-1.35, -this.pitch, this.#legs)
    for (const side of SIDES) {
      const right = side > 0
      const arm = right ? b.armR : b.armL
      const hand = right ? b.handR : b.handL
      size[arm] = spread
      twist(puppet, arm, this.#twist, 0, 0)
      twist(puppet, arm, 0, -side * sweep, 0)
      twist(puppet, arm, 0, 0, side * this.#arm + this.#tilt)
      twist(puppet, hand, this.#twist * 0.6, 0, 0)
      twist(puppet, hand, 0, -side * sweep * 0.7, 0)
      twist(puppet, hand, 0, 0, side * this.#wrist)
      size[right ? b.foldR : b.foldL] = tucked
      const leg = right ? b.legR : b.legL
      const step = this.walking > 0 ? Math.sin(this.walking * 11) * 0.55 * side : 0
      twist(puppet, leg, down + step, 0, -this.roll * this.#legs)
      size[leg] = lerp(0.7, 1, this.#legs)
    }
    twist(puppet, b.tail, this.#cock, 0, this.#tail * this.roll * -0.4)
    twist(puppet, b.neck, headPitch * 0.45, headYaw * 0.4, headLean * 0.3)
    twist(puppet, b.head, headPitch * 0.55, headYaw * 0.6, headLean * 0.7)
    if (this.call > 0) twist(puppet, b.jaw, -0.55 * this.call * (0.6 + 0.4 * Math.sin(this.call * 34)), 0, 0)
  }
}
