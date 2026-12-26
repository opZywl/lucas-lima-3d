import { BP, BROW, BW, CURVE, FLIP, GAPE, HW, HY, LOOK_X, LOOK_Y, NP, NW, OPEN, PLANT, ROLL, SQ, TILT, WIDE, makePose, mixPose, mixUpper, resetPose, type Pose } from '../body/pose.ts'
import { Puppet, type Grip } from '../body/puppet.ts'
import { Springs } from '../body/springs.ts'
import { Steps, type Floor } from '../body/steps.ts'
import type { Look } from '../draw/wardrobe.ts'
import { GAITS, STYLES, type StyleId } from './gaits.ts'
import { act, chance, clamp, ease, type Act, type Foothold, type Hand, type Stage } from './kit.ts'
import { REAL } from '../real.ts'

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const REST = act({ write() {} })
const LOOSE: Grip = { hand: 'free', at: [0, 0, 0], turn: [0, 0, 0], follow: 0, size: 1 }
const goal = makePose()
const other = makePose()
const FLAT: Floor = (foot, body) => {
  foot.toY = body.y
}

export class Performer {
  look: Look
  readonly puppet: Puppet
  readonly steps: Steps
  readonly springs = new Springs()
  readonly face = new Float32Array(12)
  x = REAL
  y = REAL
  z = REAL
  yaw = REAL
  vx = REAL
  vz = REAL
  seat = 0.46
  beat = REAL
  pace = 1
  style: StyleId = 'relaxed'
  act: Act = REST
  t = REAL
  span = REAL
  over: Act | null = null
  clock: number
  seed: number
  gazeX = REAL
  gazeY = REAL
  gazeZ = REAL
  gaze = REAL
  emote = ''
  item = ''
  sunk = REAL
  grip: Grip | null = null
  hands: [Hand, Hand] = ['open', 'open']
  eyes = 0
  dizzy = REAL
  scale = REAL
  flip = REAL
  roll = REAL
  own = ''
  readonly stand: [Foothold, Foothold]
  readonly stage: Stage
  #emoteLeft = REAL
  #old: Act | null = null
  #oldT = REAL
  #fade = REAL
  #fading = 0.3
  #overT = REAL
  #overSpan = REAL
  #overWeight = REAL
  #watch = REAL
  #blinkAt: number
  #blink = REAL
  readonly #tuft = new Float64Array(4)
  #low = REAL
  #halo = REAL
  #haloRate = REAL
  #gripRate = REAL

  constructor(look: Look, seed: number) {
    this.look = look
    this.seed = seed
    this.clock = seed * 137
    this.scale = this.#fade = this.#blink = 1
    this.puppet = new Puppet(look.shape)
    this.steps = new Steps(look.shape)
    this.#blinkAt = 1 + seed * 3
    const ahead = seed > 0.5 ? 1 : -1
    this.stand = [{ x: 0.012 + 0.02 * seed, z: 0.03 * ahead, out: 0.14 + 0.18 * seed }, { x: 0.012 + 0.02 * seed, z: -0.03 * ahead, out: 0.32 - 0.18 * seed }]
    this.stage = { t: REAL, clock: this.clock, phase: REAL, speed: REAL, pace: 1, seed, beat: REAL, seat: 0.46, span: REAL, lean: REAL, air: 0.5, shape: look.shape, stand: this.puppet.stand, tall: look.shape.tall }
  }

  dress(look: Look, seed: number) {
    this.look = look
    this.seed = seed
    this.clock = seed * 137
    this.puppet.dress(look.shape)
    this.steps.dress(look.shape)
    this.springs.wake()
    this.act = REST
    this.over = this.#old = null
    this.#fade = 1
    this.#overT = this.#overSpan = this.#overWeight = this.#watch = this.#low = this.#halo = this.#haloRate = 0
    this.puppet.gripSize = 0
    this.grip = null
    this.item = this.emote = this.own = ''
    this.gaze = this.dizzy = this.sunk = 0
    this.vx = this.vz = 0
    this.scale = 1
    this.flip = this.roll = 0
    this.puppet.tiltX = this.puppet.tiltZ = 0
    Object.assign(this.stage, { seed, shape: look.shape, stand: this.puppet.stand, tall: look.shape.tall })
  }

  settle() {
    this.springs.wake()
    this.steps.reset()
    this.#fade = 1
    this.#old = null
    this.#low = 0
  }

  skip(dt: number) {
    this.clock += dt
    this.t += dt
    this.#overT += dt
    this.#emoteLeft -= dt
  }

  play(act: Act, span = 0, fade = act.fade) {
    if (act === this.act) {
      this.span = span
      return
    }
    this.#old = this.act
    this.#oldT = this.t
    this.#fade = 0
    this.#fading = fade
    this.act = act
    this.t = 0
    this.span = span
  }

  again(act: Act, span = 0) {
    if (act !== this.act) return this.play(act, span)
    this.t = 0
    this.span = span
  }

  walk(style: StyleId) {
    this.style = style
    this.play(GAITS[style])
  }

  layer(act: Act | null, span = 2) {
    if (!act) {
      this.#overSpan = Math.min(this.#overSpan, this.#overT + 0.18)
      return
    }
    if (this.over !== act) this.#overWeight = Math.min(this.#overWeight, 0.35)
    this.over = act
    this.#overT = 0
    this.#overSpan = span
  }

  feel(part: string, seconds: number) {
    this.emote = part
    this.#emoteLeft = seconds
  }

  watch(x: number, y: number, z: number, weight: number) {
    this.gazeX = x
    this.gazeY = y
    this.gazeZ = z
    this.gaze = weight
  }

  #gaze(p: Pose, dt: number) {
    const wish = this.gaze * (this.over ? Math.min(this.act.gaze, this.over.glance) : Math.min(this.act.gaze, 1))
    this.#watch += (wish - this.#watch) * Math.min(1, dt * 7)
    if (this.#watch < 0.01) return
    const now = this.springs.now
    const dx = this.gazeX - this.x
    const dz = this.gazeZ - this.z
    const far = Math.sqrt(dx * dx + dz * dz)
    if (far < 0.2) return
    const turn = wrap(Math.atan2(-dx, -dz) - this.yaw)
    const reach = turn > 0 ? Math.min(turn, 2.1) : Math.max(turn, -2.1)
    const w = this.#watch * clamp((2.75 - Math.abs(turn)) / 0.5)
    const eye = this.y + 1.42 * this.look.shape.tall
    const rise = Math.atan2(this.gazeY - eye, far)
    const bodyTurn = clamp(reach * 0.28, -0.5, 0.5)
    p[BW] += (bodyTurn - p[BW]) * w * 0.8
    p[NW] += (clamp(reach - bodyTurn - p[HW], -1.1, 1.1) - p[NW]) * w
    p[NP] += (clamp(-rise - p[BP] * 0.8, -0.6, 0.45) - p[NP]) * w * 0.9
    const rest = turn - now[NW] - now[BW] - now[HW]
    p[LOOK_X] += (clamp(-rest * 2.4, -1, 1) - p[LOOK_X]) * w
    p[LOOK_Y] += (clamp((rise + now[NP] + now[BP]) * 2, -1, 1) - p[LOOK_Y]) * w
  }

  #lids(p: Pose, dt: number) {
    if (this.#blink < 1) {
      this.#blink = Math.min(1, this.#blink + dt / 0.17)
      if (this.#blink >= 1) {
        const n = Math.floor(this.clock * 3.1)
        this.#blinkAt = this.clock + (chance(n, this.seed) > 0.82 ? 0.12 : 1.4 + chance(n + 9, this.seed) * 3.6)
      }
    } else if (this.clock > this.#blinkAt) this.#blink = 0
    if (this.#blink < 1) p[OPEN] *= 1 - Math.sin(this.#blink * Math.PI) ** 0.7
  }

  update(dt: number, floor: Floor = FLAT, coarse = false) {
    const { stage, springs, puppet, steps } = this
    this.clock += dt
    this.t += dt
    const speed = Math.sqrt(this.vx * this.vx + this.vz * this.vz)
    stage.clock = this.clock
    stage.phase = steps.phase
    stage.speed = speed
    stage.pace = this.pace
    stage.beat = this.beat
    stage.seat = this.seat
    stage.t = this.t
    stage.span = this.span
    resetPose(goal)
    this.act.write(goal, stage)
    if (this.#fade < 1 && this.#old) {
      this.#fade = Math.min(1, this.#fade + dt / Math.max(0.01, this.#fading))
      this.#oldT += dt
      stage.t = this.#oldT
      resetPose(other)
      this.#old.write(other, stage)
      mixPose(goal, other, goal, ease(this.#fade))
      if (this.#fade >= 1) this.#old = null
    }
    if (this.over) {
      this.#overT += dt
      const ending = this.#overT >= this.#overSpan
      this.#overWeight = clamp(this.#overWeight + (ending ? -dt / 0.3 : dt / 0.2))
      stage.t = this.#overT
      stage.span = this.#overSpan
      resetPose(other)
      this.over.write(other, stage)
      mixUpper(goal, other, ease(this.#overWeight))
      if (ending && this.#overWeight <= 0) this.over = null
    }
    const lead = this.over && this.#overWeight > 0.5 ? this.over : this.act
    this.#gaze(goal, dt)
    this.#lids(goal, dt)
    const { snap } = this.act
    springs.snap = this.over ? Math.max(snap, this.over.snap) : snap
    springs.follow(goal, dt, coarse ? 2 : 8)
    const now = springs.now
    steps.update(dt, this, STYLES[this.style], this.act.feet ?? this.stand, floor)
    const plant = clamp(now[PLANT])
    const low = clamp(steps.low(this), -0.22, 0.06) * plant
    this.#low += (low - this.#low) * Math.min(1, dt * 14)
    puppet.drop = this.#low
    this.#swing(dt, now)
    this.#hold(dt, lead)
    this.#mark(dt, lead)
    this.hands = lead.hands
    this.eyes = this.dizzy > 0 ? 2 : lead.eyes
    puppet.weight = plant
    puppet.solve(now, steps.out)
  }

  #swing(dt: number, now: Pose) {
    const { rate } = this.springs
    const tuft = this.#tuft
    const h = Math.min(dt, 1 / 30)
    const pushX = -(rate[NP] + rate[BP]) * 0.5 - rate[HY] * 1.6 - rate[SQ] * 0.7 - Math.min(2.4, this.stage.speed * 0.4) * 0.16
    const pushZ = rate[NW] * 0.12 + rate[BW] * 0.1
    tuft[1] += ((clamp(pushX, -1.6, 1.6) * 0.5 - tuft[0]) * 150 - tuft[1] * 7) * h
    tuft[0] += tuft[1] * h
    tuft[3] += ((clamp(pushZ, -1, 1) * 0.5 - tuft[2]) * 150 - tuft[3] * 7) * h
    tuft[2] += tuft[3] * h
    this.puppet.tuftX = clamp(tuft[0], -0.9, 0.7) * this.look.tuft
    this.puppet.tuftZ = clamp(tuft[2], -0.7, 0.7) * this.look.tuft
    void now
  }

  #hold(dt: number, lead: Act) {
    const { puppet } = this
    const wish = this.own ? LOOSE : (lead.grip ?? this.act.grip)
    const item = this.own || (lead.grip ? lead.item : this.act.item)
    const same = wish !== null && item === this.item
    if (!same && puppet.gripSize < 0.05 && wish) {
      this.item = item
      this.grip = wish
    }
    if (same) this.grip = wish
    const goalSize = same ? 1 : 0
    const h = Math.min(dt, 1 / 40)
    this.#gripRate += ((goalSize - puppet.gripSize) * 420 - this.#gripRate * (goalSize ? 24 : 40)) * h
    puppet.gripSize = Math.max(0, puppet.gripSize + this.#gripRate * h)
    if (!wish && puppet.gripSize < 0.03) {
      this.item = ''
      this.grip = null
      puppet.gripSize = 0
    }
    puppet.grip = this.grip
  }

  #mark(dt: number, lead: Act) {
    const { puppet } = this
    this.#emoteLeft -= dt
    const wanted = this.#emoteLeft > 0 ? this.emote : lead.halo
    if (wanted && wanted !== this.emote && this.#halo < 0.05) this.emote = wanted
    const goalSize = wanted && wanted === this.emote ? 1 : 0
    const h = Math.min(dt, 1 / 40)
    this.#haloRate += ((goalSize - this.#halo) * 380 - this.#haloRate * (goalSize ? 17 : 34)) * h
    this.#halo = Math.max(0, this.#halo + this.#haloRate * h)
    if (!wanted && this.#halo < 0.03) this.emote = ''
    puppet.halo = this.emote ? this.#halo : 0
    if (this.emote === 'stars') puppet.spin += dt * 3.4
    else puppet.spin = Math.sin(this.clock * 3) * 0.25
  }

  expression() {
    const { now } = this.springs
    const { face } = this
    face[0] = Math.max(0, now[OPEN])
    face[1] = now[LOOK_X]
    face[2] = now[LOOK_Y]
    face[3] = this.eyes
    face[4] = now[BROW]
    face[5] = now[TILT]
    face[8] = now[CURVE]
    face[9] = Math.max(0, now[GAPE])
    face[10] = Math.max(0.3, now[WIDE])
    return face
  }

  write(out: Float32Array, offset: number) {
    const { now } = this.springs
    now[FLIP] = this.flip
    now[ROLL] = this.roll
    this.puppet.grow = this.scale
    this.puppet.write(now, this.yaw, out, offset)
  }
}
