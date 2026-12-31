import type { Puppet } from '../../life/skin/puppet.ts'
import { twine, undone, blend } from '../../wings/beasts/limb.ts'
import { Bird, Mode, type BirdBones, type Habit, type Perch } from '../../wings/birds/bird.ts'
import { twist } from '../../wings/draw/turn.ts'
import { TAU, attitude, clamp, damp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import { Part, type Stage } from '../draw/stage.ts'
import { JUDGE, OWLET, POST } from '../draw/tones.ts'
import { ACTS, CH, CHANNELS, RATES, type ActId } from './acts.ts'

export const UP = 1.12
export type Breed = 'post' | 'judge' | 'owlet'

const HABITS: Record<Breed, Habit> = {
  post: { size: 1.05, cruise: 8, slow: 4.6, fast: 12.5, turn: 1.5, climb: 0.75, beat: 2.3, reach: 0.78, hand: 0.55, raise: 0.2, droop: -0.1, sweep: 0.08, hip: 0.49, leg: 0, upright: UP, glide: 0.5 },
  judge: { size: 1.5, cruise: 7.5, slow: 4.6, fast: 12, turn: 1.1, climb: 0.6, beat: 1.6, reach: 0.66, hand: 0.5, raise: 0.18, droop: -0.1, sweep: 0.1, hip: 0.5, leg: 0, upright: UP, glide: 0.75 },
  owlet: { size: 0.6, cruise: 6.6, slow: 3.6, fast: 10, turn: 2.2, climb: 0.9, beat: 5.2, reach: 0.95, hand: 0.5, raise: 0.25, droop: 0, sweep: 0.1, hip: 0.44, leg: 0, upright: UP, glide: 0.06 }
}
const SOLE: Record<Breed, number> = { post: 0.49, judge: 0.5, owlet: 0.44 }
const LIDS: Record<Breed, number> = { post: 0.93, judge: 0.7, owlet: 1 }
const PUPIL: Record<Breed, number> = { post: 1, judge: 0.86, owlet: 1.12 }
const COATS = { post: POST, judge: JUDGE, owlet: OWLET }
const REACH = 2.36
const SNAP = 0.19
const SIDES = [1, -1] as const

const BONES = ['body', 'neck', 'head', 'jaw', 'tail', 'armR', 'armL', 'handR', 'handL', 'legR', 'legL', 'foldR', 'foldL', 'eyeR', 'eyeL', 'pupilR', 'pupilL', 'lidR', 'lidL', 'browR', 'browL', 'letter', 'bag'] as const
export type OwlBones = Record<(typeof BONES)[number], number>
export const owlBones = (stage: Stage, breed: Breed) => stage.bones(breed, BONES)

const lying = new Float32Array([Math.sin(UP / 2), 0, 0, Math.cos(UP / 2)])
const spin = new Float32Array(4)
const flat = new Float32Array(4)
const dive = new Float32Array(4)
const back = new Float32Array(4)
const face = new Float32Array(4)
const seen = new Float32Array(4)
const foot = new Float32Array(4)
const PACES = 6
const paces = new Float64Array(PACES).fill(-1)
const gains = Array.from({ length: PACES }, () => new Float32Array(CHANNELS))
let slot = 0
const gainsOf = (dt: number) => {
  for (let i = 0; i < PACES; i++) if (paces[i] === dt) return gains[i]
  slot = (slot + 1) % PACES
  paces[slot] = dt
  for (let i = 0; i < CHANNELS; i++) gains[slot][i] = damp(RATES[i], dt)
  return gains[slot]
}

export class Owl extends Bird {
  readonly breed: Breed
  readonly part: Part
  readonly parts: OwlBones
  readonly now = new Float32Array(CHANNELS)
  readonly wish = new Float32Array(CHANNELS)
  act: ActId = 'watch'
  t = 0
  span = 0
  side = 1
  letter = false
  aimYaw = 0
  aimPitch = 0
  aimLean = 0
  faceYaw = 0
  facePitch = 0
  faceLean = 0
  slide = 0
  drowsy = 0
  #goal = 0
  #still = 0
  #whip = 8
  #watched = 0
  #eyeYaw = 0
  #eyePitch = 0
  #blinkIn = 1
  #blinkR = 9
  #blinkL = 9
  #breath: number

  constructor(breed: Breed, bones: OwlBones, seed: number, coat = seed) {
    super('owl', bones as unknown as BirdBones, seed, 0, false, HABITS[breed])
    this.breed = breed
    this.parts = bones
    const coats = COATS[breed]
    this.part = new Part(breed, coats[coat % coats.length])
    this.part.crown = breed === 'post'
    this.side = this.random() > 0.5 ? 1 : -1
    this.#breath = this.random() * TAU
    this.now[CH.lidR] = this.now[CH.lidL] = LIDS[breed]
    this.now[CH.pupil] = 1
  }

  override get stand() {
    return SOLE[this.breed] * this.size
  }

  override sit(x: number, y: number, z: number, yaw: number, perch: Perch | null = null) {
    super.sit(x, y, z, yaw, perch)
    this.lookYaw = this.lookLean = this.faceYaw = this.#goal = 0
    this.lookPitch = -this.pitch * 0.82
  }

  play(act: ActId, side = this.side) {
    if (this.act === act && this.t < this.span) return
    this.act = act
    this.t = 0
    this.side = side
    this.span = ACTS[act].span
  }

  get calm() {
    return this.act === 'watch' || this.act === 'sleep'
  }

  blink(both = true) {
    if (this.#blinkR < 0.2) return
    this.#blinkR = this.side > 0 || both ? 0 : -0.13
    this.#blinkL = this.side < 0 || both ? 0 : -0.13
  }

  look(yaw: number, pitch: number, lean = 0, hold = 0.35) {
    this.aimYaw = clamp(wrapAngle(yaw - this.yaw), -REACH, REACH)
    this.aimPitch = clamp(pitch, -1.1, 0.7)
    this.aimLean = lean
    this.#watched = hold
  }

  override update(dt: number) {
    super.update(dt)
    const { wish, now, mode } = this
    const perched = mode === Mode.Perched
    this.t += dt
    this.#breath = (this.#breath + dt * (this.act === 'sleep' ? 1.5 : 2.3)) % TAU
    if (this.span > 0 && this.t >= this.span) this.play(this.drowsy > 0.5 ? 'sleep' : 'watch')
    if (!perched && this.act !== 'watch') this.play('watch')
    wish.fill(0)
    wish[CH.lidR] = wish[CH.lidL] = LIDS[this.breed]
    wish[CH.pupil] = PUPIL[this.breed]
    if (perched && (this.#watched -= dt) <= 0) {
      this.aimYaw = this.lookYaw
      this.aimPitch = this.lookPitch + this.pitch * 0.82
      this.aimLean = this.lookLean * 0.5
    }
    if (!perched) {
      this.aimYaw = this.lookYaw * 1.4
      this.aimPitch = clamp(this.pitch * 0.35 - 0.12, -0.6, 0.4)
      this.aimLean = 0
    }
    wish[CH.dip] = 0.012 * Math.sin(this.#breath)
    ACTS[this.act].play(this, this.t, wish)
    const gain = gainsOf(dt)
    for (let i = 0; i < CHANNELS; i++) now[i] += (wish[i] - now[i]) * gain[i]
    this.bow = perched ? now[CH.dip] : 0
    this.#head(dt, perched)
    this.#lids(dt)
    if (perched && this.perch) this.#shift(dt, this.perch.yaw)
  }

  #shift(dt: number, wanted: number) {
    const left = wrapAngle(wanted - this.yaw)
    if (Math.abs(left) < 0.02) return
    const step = clamp(left, -2.6 * dt, 2.6 * dt)
    this.yaw = wrapAngle(this.yaw + step)
    this.faceYaw = clamp(this.faceYaw - step, -REACH, REACH)
    this.#goal = clamp(this.#goal - step, -REACH, REACH)
    this.now[CH.hop] = Math.max(this.now[CH.hop], Math.abs(Math.sin(this.clock * 14)) * 0.05)
  }

  #head(dt: number, perched: boolean) {
    const gap = this.aimYaw - this.#goal
    this.#still += dt
    if (Math.abs(gap) > (perched ? SNAP : 0.02) || (this.#still > 0.8 && Math.abs(gap) > 0.04)) {
      const swing = Math.abs(this.aimYaw - this.faceYaw)
      this.#goal = this.aimYaw
      this.#still = 0
      this.#whip = 4.5 + swing * (this.act === 'sleep' ? 1 : 5.5)
      if (swing > 0.9 && perched) this.blink()
    }
    this.faceYaw += clamp(this.#goal - this.faceYaw, -this.#whip * dt, this.#whip * dt)
    const quick = damp(perched ? 17 : 8, dt)
    this.facePitch += (this.aimPitch - this.facePitch) * quick
    this.faceLean += (this.aimLean - this.faceLean) * damp(11, dt)
    this.#eyeYaw += (clamp(this.aimYaw - this.faceYaw, -0.42, 0.42) - this.#eyeYaw) * damp(26, dt)
    this.#eyePitch += (clamp(this.aimPitch - this.facePitch, -0.3, 0.3) - this.#eyePitch) * damp(26, dt)
  }

  #lids(dt: number) {
    this.#blinkR += dt
    this.#blinkL += dt
    this.#blinkIn -= dt
    if (this.#blinkIn > 0) return
    this.#blinkIn = 1.6 + this.random() * 4.6
    this.blink(this.random() > 0.3)
  }

  paint(stage: Stage) {
    const { now, part, breed, yaw } = this
    const perched = this.mode === Mode.Perched
    const tall = this.stand
    const lean = now[CH.lean]
    const fore = perched ? UP - this.pitch : 0
    attitude(yaw, 0, lean, flat)
    attitude(0, this.pitch, this.roll, dive)
    twine(flat, 0, dive, 0, spin, 0)
    undone(spin, 0, back)
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const across = this.slide + now[CH.side] * this.size - Math.sin(lean) * tall
    const ahead = Math.sin(fore) * tall * 0.62
    const puffed = 0.187 * now[CH.puff] * this.size
    const heave = perched ? now[CH.hop] * this.size + tall * (Math.cos(lean) - 1) + tall * 0.62 * (Math.cos(fore) - 1) + puffed : -this.power * Math.sin(this.phase + 0.6) * 0.05 * this.size
    const spread = Math.max(1 - ease(0.45, 0.95, this.fold), now[CH.armR], now[CH.armL])
    part.plain = spread > 0.04
    part.still = perched && this.calm
    part.crown = breed === 'post'
    stage.draw(part, this.x + cy * across - sy * ahead, this.y + heave, this.z - sy * across - cy * ahead, this.size, spin, this.stance)
  }

  stance = (puppet: Puppet) => {
    const { parts: b, now, breed, legs, fold } = this
    const { q, size } = puppet
    const perched = this.mode === Mode.Perched
    const puff = now[CH.puff]
    const k = 1 + 0.55 * puff + 0.012 * Math.sin(this.#breath)
    size[b.body] = k
    size[b.head] = (1 + (breed === 'owlet' ? 0.5 : 0.24) * puff) / k
    attitude(this.yaw + this.faceYaw, this.facePitch, this.faceLean, face)
    twine(back, 0, face, 0, seen, 0)
    twine(seen, 0, lying, 0, q, b.head * 4)
    attitude(this.yaw, UP, 0, face)
    twine(back, 0, face, 0, foot, 0)
    const flying = Math.max(0.02, 1 - ease(0.45, 0.95, fold))
    const sweep = this.trail * 0.55 + Math.min(fold, 0.5) * 1.5
    for (const side of SIDES) {
      const right = side > 0
      const arm = right ? b.armR : b.armL
      const hand = right ? b.handR : b.handL
      const shown = now[right ? CH.armR : CH.armL]
      const lift = now[right ? CH.liftR : CH.liftL]
      size[arm] = Math.max(flying * (perched ? 1 : 1.22), shown) / k
      if (perched) {
        twist(puppet, arm, 0, 0, side * -0.35 * shown)
        twist(puppet, arm, 0, side * lift, 0)
        twist(puppet, hand, 0, side * lift * 0.5, 0)
      } else {
        twist(puppet, arm, this.warp, 0, 0)
        twist(puppet, arm, 0, -side * sweep, 0)
        twist(puppet, arm, 0, 0, side * this.arm + this.tilt)
        twist(puppet, hand, this.warp * 0.6, 0, 0)
        twist(puppet, hand, 0, -side * sweep * 0.7, 0)
        twist(puppet, hand, 0, 0, side * this.wrist)
      }
      const tucked = right ? b.foldR : b.foldL
      size[tucked] = Math.max(0.02, ease(0.5, 1, fold) * (1 - 0.95 * ease(0.2, 0.7, shown)))
      twist(puppet, tucked, 0, side * 0.2 * puff, 0)
      const leg = right ? b.legR : b.legL
      const up = right ? now[CH.tuck] : 0
      twist(puppet, leg, -0.25, 0, 0)
      blend(q, leg * 4, foot[0], foot[1], foot[2], foot[3], clamp(legs, 0, 1))
      size[leg] = (lerp(0.8, 1, legs) * (1 - 0.7 * up)) / k
      const lid = right ? b.lidR : b.lidL
      const shut = blinking(right ? this.#blinkR : this.#blinkL)
      const open = clamp(now[right ? CH.lidR : CH.lidL] * (1 - shut), 0, 1.15)
      twist(puppet, lid, lerp(-1.12, 1.3, open), 0, 0)
      const eye = right ? b.eyeR : b.eyeL
      twist(puppet, eye, this.#eyePitch * 0.9, this.#eyeYaw, 0)
      size[eye] = lerp(0.84, 1, clamp(open * 2, 0, 1))
      size[right ? b.pupilR : b.pupilL] = clamp(now[CH.pupil], 0.4, 1.5)
      if (breed === 'judge') twist(puppet, right ? b.browR : b.browL, 0, 0, side * (0.1 - 0.35 * now[CH.brow]))
    }
    twist(puppet, b.tail, this.cock + now[CH.dip] * 0.8, 0, this.fan * this.roll * -0.4)
    size[b.tail] = 1 + 0.35 * this.fan
    const gape = Math.max(now[CH.beak], this.call > 0 ? this.call * (0.6 + 0.4 * Math.sin(this.call * 34)) : 0)
    if (gape > 0.02) twist(puppet, b.jaw, -0.55 * gape, 0, 0)
    if (breed === 'post') {
      size[b.letter] = this.letter ? 1 : 0.001
      twist(puppet, b.bag, 0, 0, 0.12 * Math.sin(this.phase) * (perched ? 0 : 1) - now[CH.lean] * 0.8)
    }
  }
}

const blinking = (t: number) => (t < 0 || t > 0.24 ? 0 : t < 0.07 ? t / 0.07 : t < 0.12 ? 1 : 1 - (t - 0.12) / 0.12)
