import { clamp, mash, ramp, wander } from '../random.ts'
import { handAngle, localSeconds } from './clock.ts'
import { galeAt, type Gale, type Push } from './gale.ts'
import { gust, hang, swing, type Pendulum } from './pendulum.ts'
import { writePose } from './pose.ts'
import type { Track } from './track.ts'

export interface Stage {
  windX: number
  windZ: number
  wind: number
  carX: number
  carY: number
  carZ: number
  carVX: number
  carVZ: number
  carSpeed: number
  calm: boolean
  gales: readonly Gale[]
  water(x: number, z: number, time: number): number
  still(x: number, z: number): number
  ground(x: number, z: number): number
  seconds: number
}

export interface Slot {
  herd: { matrices: Float32Array }
  index: number
}

export type Axis = 'x' | 'y' | 'z'

export interface Home {
  x: number
  y: number
  z: number
  yaw: number
  scale: number
  seed: number
}

export abstract class Unit {
  readonly slots: Slot[] = []
  readonly home: Home
  readonly pose = new Float32Array(7)
  shown = true

  constructor(home: Home) {
    this.home = home
  }

  get roam() {
    return 0
  }

  range(reach: number): [number, number, number, number] {
    const { x, y, z, scale } = this.home
    return [x, y, z, reach * scale + this.roam]
  }

  abstract step(dt: number, time: number, stage: Stage): void

  protected put(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, scale: number) {
    const { pose } = this
    pose[0] = x
    pose[1] = y
    pose[2] = z
    pose[3] = yaw
    pose[4] = pitch
    pose[5] = roll
    pose[6] = scale
    for (const { herd, index } of this.slots) writePose(herd.matrices, index * 16, x, y, z, yaw, pitch, roll, scale)
  }

  protected spin(axis: Axis, angle: number, x = this.home.x, y = this.home.y, z = this.home.z) {
    const { yaw, scale } = this.home
    if (axis === 'y') this.put(x, y, z, yaw + angle, 0, 0, scale)
    else if (axis === 'x') this.put(x, y, z, yaw, angle, 0, scale)
    else this.put(x, y, z, yaw, 0, angle, scale)
  }
}

export class Still extends Unit {
  step() {
    const { x, y, z, yaw, scale } = this.home
    this.put(x, y, z, yaw, 0, 0, scale)
  }
}

const WAKE = 11
const SHAKE = 11
const push3: Push = { x: 0, z: 0, power: 0 }

export class Swinger extends Unit {
  readonly #axis: Axis
  readonly #p: Pendulum

  constructor(home: Home, axis: Axis, reach: number, period: number) {
    super(home)
    this.#axis = axis
    this.#p = hang(reach, period, home.seed)
  }

  step(dt: number, time: number, stage: Stage) {
    const { home } = this
    const { x, y, z, yaw, scale } = home
    const p = this.#p
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const sideways = this.#axis === 'z'
    const dirX = sideways ? c : -s
    const dirZ = sideways ? -s : -c
    const along = stage.windX * dirX + stage.windZ * dirZ
    const gain = p.beat * p.reach
    let push = 0
    let across = 0
    if (stage.carSpeed > 3) {
      const dx = x - stage.carX
      const dz = z - stage.carZ
      const away = Math.sqrt(dx * dx + dz * dz)
      const above = Math.abs(y - stage.carY)
      if (away < WAKE && above < 9) {
        const near = 1 - away / WAKE
        const level = near * near * gain * 0.85 * clamp(1.4 - above * 0.12, 0.25, 1)
        const flat = Math.max(away, 0.5)
        const blownX = stage.carVX * 0.8 + (dx / flat) * stage.carSpeed * 0.45
        const blownZ = stage.carVZ * 0.8 + (dz / flat) * stage.carSpeed * 0.45
        push = (blownX * dirX + blownZ * dirZ) * level
        across = (blownX * dirZ - blownZ * dirX) * level * 0.35
      }
    }
    if (stage.gales.length) {
      galeAt(stage.gales, time, x, z, push3)
      if (push3.power > 0) {
        const toss = push3.x * dirX + push3.z * dirZ
        push += (toss + push3.power * (home.seed > 0.5 ? 0.45 : -0.45)) * gain * SHAKE
        across += (push3.x * dirZ - push3.z * dirX) * gain * SHAKE * 0.4
      }
    }
    const strength = clamp(stage.wind, 0.35, 1.7) * (stage.calm ? 0.35 : 1)
    swing(p, time, dt, strength, push + along * p.reach * p.beat * p.beat * 0.05, 1, across)
    if (this.#axis === 'y') this.put(x, y, z, yaw + p.angle, p.side * 0.12, 0, scale)
    else if (sideways) this.put(x, y, z, yaw, p.side, p.angle, scale)
    else this.put(x, y, z, yaw, p.angle, p.side, scale)
  }
}

export class Spinner extends Unit {
  readonly #axis: Axis
  readonly #speed: number
  readonly #windy: boolean
  readonly #waits: readonly number[] | null
  #angle: number
  #rush = 0
  #going = 1

  constructor(home: Home, axis: Axis, speed: number, windy: boolean, waits: readonly number[] | null = null) {
    super(home)
    this.#axis = axis
    this.#speed = speed
    this.#windy = windy
    this.#waits = waits
    this.#angle = home.seed * Math.PI * 2
  }

  #clear({ carX, carY, carZ }: Stage, [wide, deep]: readonly number[]) {
    const { x, y, z, yaw } = this.home
    const dx = carX - x
    const dz = carZ - z
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    return carY > y || Math.abs(dx * c - dz * s) > wide || Math.abs(dx * s + dz * c) > deep
  }

  step(dt: number, time: number, stage: Stage) {
    let pace = 1
    if (this.#waits) {
      const wish = this.#clear(stage, this.#waits) ? 1 : 0
      this.#going += clamp(wish - this.#going, -dt * 4, dt * 0.7)
      pace = this.#going
    }
    if (this.#windy) {
      const { x, z } = this.home
      const dx = x - stage.carX
      const dz = z - stage.carZ
      const away = dx * dx + dz * dz
      if (away < WAKE * WAKE) this.#rush = Math.max(this.#rush, stage.carSpeed * 0.14 * (1 - Math.sqrt(away) / WAKE))
      if (stage.gales.length) this.#rush = Math.max(this.#rush, galeAt(stage.gales, time, x, z, push3).power * 6)
      this.#rush *= Math.exp(-dt * 0.8)
      pace = 0.62 + 0.3 * clamp(stage.wind, 0, 1.6) + 0.22 * wander(time * 0.19, this.home.seed) + 0.12 * gust(time * 0.6, this.home.seed) + this.#rush
    }
    this.#angle = (this.#angle + this.#speed * pace * dt) % (Math.PI * 2)
    this.spin(this.#axis, this.#angle)
  }
}

export class Turner extends Unit {
  readonly #axis: Axis
  readonly #period: number
  readonly #clock: boolean

  constructor(home: Home, axis: Axis, period: number, clock: boolean) {
    super(home)
    this.#axis = axis
    this.#period = period
    this.#clock = clock
  }

  step(_dt: number, time: number, stage: Stage) {
    const angle = this.#clock ? handAngle(this.#period, stage.seconds) : ((time / this.#period + this.home.seed) % 1) * Math.PI * 2
    this.spin(this.#axis, angle)
  }
}

const AFLOAT = 1.2

const STEEP = 0.42
const DRY = 0.3

class Wash {
  bow = 0
  stern = 0
  right = 0
  left = 0
  level = NaN
  #turn = -1

  read(stage: Stage, time: number, x: number, z: number, fx: number, fz: number, sx: number, sz: number) {
    const turn = this.#turn
    if (turn < 0 || turn === 0) this.bow = stage.water(x + fx, z + fz, time)
    if (turn < 0 || turn === 1) this.right = stage.water(x + sx, z + sz, time)
    if (turn < 0 || turn === 2) this.stern = stage.water(x - fx, z - fz, time)
    if (turn < 0 || turn === 3) this.left = stage.water(x - sx, z - sz, time)
    this.#turn = (Math.max(0, turn) + 1) % 4
    this.level = (this.bow + this.stern + this.right + this.left) / 4
    return this.level > -1e5
  }

  lowest(rim: number, rise: number, heel: number) {
    return Math.max(this.bow - rise, this.stern + rise, this.right - heel, this.left + heel) - rim * (1 - DRY)
  }
}

export class Bobber extends Unit {
  readonly #lift: number
  readonly #roll: number
  readonly #rate: number
  readonly #long: number
  readonly #wide: number
  readonly #rim: number
  readonly #spring: number
  readonly #wash = new Wash()
  #floats: boolean | null = null
  #y = 0
  #vy = 0
  #pitch = 0
  #vp = 0
  #tilt = 0
  #vt = 0
  #fresh = true

  constructor(home: Home, lift: number, roll: number, period: number, long: number, wide: number, rim = 0) {
    super(home)
    this.#lift = lift
    this.#roll = roll
    this.#rate = (Math.PI * 2) / Math.max(0.3, period)
    this.#long = Math.max(0.15, long * home.scale)
    this.#wide = Math.max(0.15, wide * home.scale)
    this.#rim = Math.max(0, rim * home.scale)
    this.#spring = clamp(6.4 / Math.sqrt(Math.max(0.35, (this.#long + this.#wide) / 1.4)), 2.2, 7)
  }

  override get roam() {
    return 1.2
  }

  step(dt: number, time: number, stage: Stage) {
    const { home } = this
    const { seed, scale } = home
    if (this.#floats === null) {
      const level = stage.still(home.x, home.z)
      this.#floats = level > -1e5 && Math.abs(level - home.y) < AFLOAT
    }
    const amount = stage.calm ? 0.35 : 1
    const beat = time * this.#rate + seed * 40
    const rock = this.#roll * amount
    if (!this.#floats) {
      this.put(home.x, home.y + this.#lift * amount * Math.sin(beat), home.z, home.yaw + rock * 0.4 * wander(beat * 0.31, seed), rock * wander(beat * 0.9, seed + 0.4), rock * wander(beat, seed + 0.7), scale)
      return
    }
    const x = home.x + 0.22 * wander(time * 0.23, seed + 0.2)
    const z = home.z + 0.22 * wander(time * 0.19, seed + 0.6)
    const yaw = home.yaw + 0.09 * wander(time * 0.21, seed + 0.9)
    const fx = -Math.sin(yaw) * this.#long
    const fz = -Math.cos(yaw) * this.#long
    const sx = Math.cos(yaw) * this.#wide
    const sz = -Math.sin(yaw) * this.#wide
    const wash = this.#wash
    const wet = wash.read(stage, time, x, z, fx, fz, sx, sz)
    const y = wet ? wash.level : home.y
    const pitch = wet ? clamp(Math.atan2(wash.bow - wash.stern, this.#long * 2), -STEEP, STEEP) : 0
    const tilt = wet ? clamp(Math.atan2(wash.right - wash.left, this.#wide * 2), -STEEP, STEEP) : 0
    if (this.#fresh) {
      this.#fresh = false
      this.#y = y
      this.#pitch = pitch
      this.#tilt = tilt
    }
    const h = Math.min(dt, 0.05)
    const k = this.#spring * this.#spring
    const drag = this.#spring * 0.9
    if (stage.gales.length) {
      galeAt(stage.gales, time, x, z, push3)
      if (push3.power > 0) {
        this.#vy += push3.power * 11 * h
        this.#vp += ((push3.x * fx + push3.z * fz) / this.#long) * 9 * h
        this.#vt += ((push3.x * sx + push3.z * sz) / this.#wide) * 11 * h
      }
    }
    this.#vy += ((y - this.#y) * k * 1.6 - this.#vy * drag * 1.5) * h
    this.#y += this.#vy * h
    this.#vp += ((pitch - this.#pitch) * k - this.#vp * drag) * h
    this.#pitch += this.#vp * h
    this.#vt += ((tilt - this.#tilt) * k * 1.3 - this.#vt * drag) * h
    this.#tilt += this.#vt * h
    if (this.#rim && wet) {
      const low = wash.lowest(this.#rim, this.#pitch * this.#long, this.#tilt * this.#wide)
      if (this.#y < low) {
        this.#y += (low - this.#y) * Math.min(1, h * 16)
        if (this.#vy < 0) this.#vy *= 0.5
      }
    }
    this.put(
      x,
      this.#y + this.#lift * 0.5 * amount * Math.sin(beat),
      z,
      yaw,
      this.#pitch + rock * 0.55 * wander(beat * 0.8, seed + 0.4),
      this.#tilt + rock * wander(beat, seed + 0.7),
      scale
    )
  }
}

export class Drifter extends Unit {
  readonly #radius: number
  readonly #height: number
  readonly #rate: number
  readonly #face: boolean
  #heading = 0
  #x = 0
  #z = 0
  #run: number
  #offX = 0
  #offZ = 0
  #rushX = 0
  #rushZ = 0

  constructor(home: Home, radius: number, height: number, speed: number, face: boolean) {
    super(home)
    this.#radius = radius
    this.#height = height
    this.#rate = speed / Math.max(0.2, radius * 0.75)
    this.#face = face
    this.#heading = home.yaw
    this.#x = home.x
    this.#z = home.z
    this.#run = home.seed * 60
  }

  override get roam() {
    return this.#radius + this.#height + 5
  }

  step(dt: number, time: number, stage: Stage) {
    const { home } = this
    const { seed } = home
    this.#run += dt * this.#rate * (stage.calm ? 0.4 : 1)
    const t = this.#run
    if (stage.gales.length) {
      galeAt(stage.gales, time, this.#x, this.#z, push3)
      this.#rushX += push3.x * 34 * dt
      this.#rushZ += push3.z * 34 * dt
    }
    this.#rushX += (-this.#offX * 1.1 - this.#rushX * 1.3) * dt
    this.#rushZ += (-this.#offZ * 1.1 - this.#rushZ * 1.3) * dt
    this.#offX += this.#rushX * dt
    this.#offZ += this.#rushZ * dt
    const x = home.x + this.#radius * wander(t, seed) + this.#offX
    const z = home.z + this.#radius * wander(t * 0.93, seed + 0.37) + this.#offZ
    const y = home.y + this.#height * wander(t * 0.71 + 3, seed + 0.61)
    let yaw = home.yaw + wander(time * 0.045, seed + 0.2) * 0.9
    if (this.#face) {
      const dx = x - this.#x
      const dz = z - this.#z
      if (dx * dx + dz * dz > 1e-7) {
        const wish = Math.atan2(-dx, -dz)
        const turn = Math.atan2(Math.sin(wish - this.#heading), Math.cos(wish - this.#heading))
        this.#heading += turn * Math.min(1, dt * 1.6)
      }
      yaw = this.#heading
    }
    this.#x = x
    this.#z = z
    const sway = 0.045 * (0.6 + stage.wind * 0.4)
    const c = Math.cos(yaw)
    const d = Math.sin(yaw)
    const leanX = clamp(this.#rushX * 0.05, -0.4, 0.4)
    const leanZ = clamp(this.#rushZ * 0.05, -0.4, 0.4)
    this.put(x, y, z, yaw, sway * wander(time * 0.55, seed + 0.5) + leanZ * c + leanX * d, sway * wander(time * 0.47, seed + 0.8) - leanX * c + leanZ * d, home.scale)
  }
}

const front = new Float32Array(3)
const rear = new Float32Array(3)
const ahead = new Float32Array(3)

export interface Ride {
  track: Track
  speed: number
  offset: number
  half: number
  wide: number
  tilt: number
  follow: 'water' | 'ground' | null
  bounce: boolean
  fade: number
  loop: number
  rim: number
}

const SOFT = 0.09
const REST = 2.6

export const glide = (share: number, soft = SOFT) => {
  const fast = 1 / (1 - soft)
  if (share <= 0) return 0
  if (share >= 1) return 1
  if (share < soft) return (0.5 * fast * share * share) / soft
  if (share > 1 - soft) return 1 - (0.5 * fast * (1 - share) * (1 - share)) / soft
  return fast * (share - soft / 2)
}

export class Runner extends Unit {
  readonly #ride: Ride
  readonly #wash = new Wash()
  #y = NaN
  #pitch = 0
  #roll = 0
  #at = NaN
  #pace = 0
  #sway = 0
  #reel = 0

  constructor(home: Home, ride: Ride) {
    super(home)
    this.#ride = ride
  }

  override range(reach: number): [number, number, number, number] {
    const { low, high } = this.#ride.track
    const room = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2
    return [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2, room + reach * this.home.scale + (this.#ride.follow ? 3 : 0.5)]
  }

  #where(time: number) {
    const { track, speed, offset, loop, bounce } = this.#ride
    const run = speed * time + offset
    if (track.closed) return run
    if (!bounce) {
      const rest = run % loop
      return rest < 0 ? rest + loop : rest
    }
    const trip = track.length + Math.abs(speed) * REST
    const turn = (run / trip) % 2
    const share = turn < 0 ? turn + 2 : turn
    const leg = ((share % 1) * trip) / track.length
    return (share < 1 ? glide(leg) : 1 - glide(leg)) * track.length
  }

  #swing(at: number, dt: number) {
    if (dt <= 0) return this.#sway
    const pace = Number.isNaN(this.#at) ? 0 : clamp((at - this.#at) / dt, -30, 30)
    const pull = clamp((pace - this.#pace) / dt, -6, 6)
    this.#at = at
    this.#pace = pace
    const h = Math.min(dt, 0.05)
    this.#reel += (-this.#sway * 7.2 - this.#reel * 0.75 - pull * 0.55) * h
    this.#sway = clamp(this.#sway + this.#reel * h, -0.5, 0.5)
    return this.#sway
  }

  step(dt: number, time: number, stage: Stage) {
    const { home } = this
    const { track, half, wide, tilt, follow, fade, speed, bounce, rim } = this.#ride
    const at = this.#where(time)
    track.at(at + half, front)
    track.at(at - half, rear)
    let shrink = 1
    if (!track.closed && !bounce) {
      const { length } = track
      shrink = ramp(-half, fade, at) * (1 - ramp(length - fade, length + half, at))
      if (at > length + half) shrink = 0
    }
    const x = (front[0] + rear[0]) / 2
    const z = (front[2] + rear[2]) / 2
    let y = (front[1] + rear[1]) / 2
    const dx = front[0] - rear[0]
    const dz = front[2] - rear[2]
    const flat = Math.sqrt(dx * dx + dz * dz)
    const yaw = Math.atan2(-dx, -dz)
    let pitch = Math.atan2(front[1] - rear[1], flat || 1e-4)
    track.at(at + half + 1.6, ahead)
    const wish = Math.atan2(-(ahead[0] - front[0]), -(ahead[2] - front[2]))
    const bend = Math.atan2(Math.sin(wish - yaw), Math.cos(wish - yaw)) / (half + 1.6)
    let roll = tilt * Math.tanh((bend * speed * speed) / 2.6) + tilt * 0.16 * wander(at * 1.3, home.seed)
    if (follow === 'ground') {
      const f = stage.ground(front[0], front[2])
      const r = stage.ground(rear[0], rear[2])
      y = (f + r) / 2
      pitch = Math.atan2(f - r, flat || 1e-4)
    } else if (follow === 'water') {
      const sx = (-dz / (flat || 1)) * wide
      const sz = (dx / (flat || 1)) * wide
      const wash = this.#wash
      const wet = wash.read(stage, time, x, z, front[0] - x, front[2] - z, sx, sz)
      if (wet) {
        y = wash.level
        pitch = Math.atan2(wash.bow - wash.stern, flat || 1e-4)
        roll += Math.atan2(wash.right - wash.left, wide * 2)
      }
      const pull = Number.isNaN(this.#y) ? 1 : 1 - Math.exp(-dt * 5)
      this.#y = Number.isNaN(this.#y) ? y : this.#y + (y - this.#y) * pull
      this.#pitch += (clamp(pitch, -STEEP, STEEP) - this.#pitch) * pull
      this.#roll += (clamp(roll, -STEEP, STEEP) - this.#roll) * pull
      if (rim && wet) {
        const low = wash.lowest(rim, this.#pitch * half, this.#roll * wide)
        if (this.#y < low) this.#y += (low - this.#y) * Math.min(1, dt * 14)
      }
      y = this.#y + 0.02 * wander(time * 2.1, home.seed)
      pitch = this.#pitch + 0.018 * wander(time * 2.3, home.seed + 0.3)
      roll = this.#roll
    }
    if (bounce) pitch = this.#swing(at, dt) + pitch * 0.15
    this.shown = shrink > 0.001
    this.put(x, y, z, yaw, pitch, roll, home.scale * shrink)
  }
}

export const seconds = (now: number, zone: number) => localSeconds(now, zone)
export const seedOf = (x: number, z: number, i: number) => mash(x * 0.913 + i * 7.31, z * 1.137)
