import { Color, Euler, MathUtils, Matrix4, Vector3 } from 'three/webgpu'
import type { Piece, Stage } from '../shores/gear.ts'
import type { Line, Spot } from './line.ts'
import { blankPose, inside, middleOf, poseOf, type Pose } from './pose.ts'
import { TRAIN } from './timetable.ts'

const { clamp, damp, lerp, smoothstep } = MathUtils

export type RailPart =
  | 'engine' | 'wingl' | 'wingr' | 'drive' | 'small' | 'rod' | 'main' | 'driver' | 'arm' | 'lens' | 'pupil' | 'lidup' | 'lidlow' | 'tender' | 'cat' | 'tail'
  | 'wagon' | 'lamps' | 'claw' | 'coach' | 'diner' | 'lounge' | 'last' | 'panes' | 'panesb' | 'panesc' | 'panesd' | 'tailamp' | 'fire' | 'signal' | 'boom' | 'mark' | 'zed' | 'guest'

export type RailStage = Stage<RailPart>

export interface Mood {
  time: number
  speed: number
  push: number
  wait: boolean
  call: number
  merry: number
  wave: number
  greet: number
  express: number
  night: number
  stare: boolean
  gaze: Vector3 | null
}

export const ENGINE = 0
export const TENDER = 1
export const FLAT = 2
export const LAST = 6
export const FUNNEL = new Vector3(0, 4.42, -1.42)
export const PIPES = new Vector3(0, 4.25, 0.75)
export const CYLINDER = new Vector3(1.45, 0.75, -2.5)
export const EYE = new Vector3(0.63, 2.62, -3.47)
export const BEAK = new Vector3(0, 2.2, -4.1)

const BIG = 0.82
const LITTLE = 0.42
const PIN = 0.4
const STROKE = 1.75
const COACHES = ['coach', 'diner', 'lounge', 'last'] as const
const BOGIES: readonly (readonly [car: number, offsets: readonly number[]])[] = [
  [ENGINE, [-2.75, -1.85, 2.9]],
  [TENDER, [-0.95, 0.95]],
  [FLAT, [-3.72, -2.48, 2.48, 3.72]],
  [3, [-3.57, -2.33, 2.33, 3.57]],
  [4, [-3.57, -2.33, 2.33, 3.57]],
  [5, [-3.57, -2.33, 2.33, 3.57]],
  [LAST, [-3.57, -2.33, 0.63, 1.87]]
]
const AXLES = BOGIES.reduce((sum, [, list]) => sum + list.length, 0)
const WARM = new Color('#ffb955')
const COSY = new Color('#ff9f5c')
const RAINBOW = ['#ff6f91', '#ffb347', '#ffe95c', '#7dffb0', '#6fd3ff', '#b48bff'].map((ink) => new Color(ink))
const BLINK = 0.17

export const CAST: readonly (readonly [RailPart, number])[] = [
  ['engine', 1], ['wingl', 1], ['wingr', 1], ['drive', 2], ['small', AXLES], ['rod', 2], ['main', 2], ['driver', 1], ['arm', 2], ['lens', 2], ['pupil', 2], ['lidup', 2], ['lidlow', 2],
  ['tender', 1], ['cat', 1], ['tail', 1], ['wagon', 1], ['lamps', 1], ['claw', 4], ['coach', 1], ['diner', 1], ['lounge', 1], ['last', 1], ['panes', 3], ['panesb', 3], ['panesc', 1], ['panesd', 1],
  ['tailamp', 1], ['fire', 1], ['guest', 1]
]

interface Eye {
  side: number
  lens: Piece
  pupil: Piece
  up: Piece
  low: Piece
  x: number
  y: number
}

const TURN = new Euler(0, 0, 0, 'YXZ')
const PART = new Matrix4()
const HERE = new Matrix4()
const SIZE = new Vector3()
const SPOT: Spot = { x: 0, y: 0, z: 0 }
const INK = new Color()

const turnOf = (angle: number) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2))

const put = (piece: Piece, base: Matrix4, x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0, sx = 1, sy = sx, sz = sx) => {
  PART.makeRotationFromEuler(TURN.set(pitch, yaw, roll))
  if (sx !== 1 || sy !== 1 || sz !== 1) PART.scale(SIZE.set(sx, sy, sz))
  PART.setPosition(x, y, z)
  piece.put(HERE.multiplyMatrices(base, PART))
}

export class Train {
  readonly poses: Pose[] = TRAIN.map(blankPose)
  readonly frames = TRAIN.map(() => new Matrix4())
  readonly tints = COACHES.flatMap(() => [new Color(), new Color()])
  readonly line: Line
  grip = 0
  speed = 0
  #flat = new Matrix4()
  #parts: Record<Exclude<RailPart, 'drive' | 'small' | 'rod' | 'main' | 'arm' | 'claw' | 'lens' | 'pupil' | 'lidup' | 'lidlow' | 'panes' | 'panesb' | 'panesc' | 'panesd' | 'signal' | 'boom' | 'mark' | 'zed' | 'coach' | 'diner' | 'lounge'>, Piece>
  #coaches: Piece[]
  #panes: (readonly [Piece, Piece])[]
  #drives: Piece[]
  #axles: { car: number; z: number; piece: Piece }[] = []
  #rods: Piece[]
  #mains: Piece[]
  #arms: Piece[]
  #claws: Piece[]
  #eyes: Eye[]
  #details: Piece[]
  #shown = false
  #near = true
  #open = 0.8
  #blink = 3
  #lift = 0
  #wave = 0
  #hello = 0
  #glance = 0
  #glanceX = 0
  #glanceY = 0
  #turnCat = 0
  #veil = -1

  constructor(stage: RailStage, line: Line) {
    this.line = line
    const one = <T extends RailPart>(name: T) => stage.take(name)
    const some = (name: RailPart, count: number) => Array.from({ length: count }, () => stage.take(name))
    this.#parts = { engine: one('engine'), wingl: one('wingl'), wingr: one('wingr'), driver: one('driver'), tender: one('tender'), cat: one('cat'), tail: one('tail'), wagon: one('wagon'), lamps: one('lamps'), last: one('last'), tailamp: one('tailamp'), fire: one('fire'), guest: one('guest') }
    this.#coaches = COACHES.map((name) => (name === 'last' ? this.#parts.last : one(name)))
    this.#panes = COACHES.map((name) => (name === 'last' ? [one('panesc'), one('panesd')] : [one('panes'), one('panesb')]))
    this.#drives = some('drive', 2)
    this.#rods = some('rod', 2)
    this.#mains = some('main', 2)
    this.#arms = some('arm', 2)
    this.#claws = some('claw', 4)
    for (const [car, list] of BOGIES) for (const z of list) this.#axles.push({ car, z, piece: one('small') })
    this.#eyes = [-1, 1].map((side) => ({ side, lens: one('lens'), pupil: one('pupil'), up: one('lidup'), low: one('lidlow'), x: 0, y: 0 }))
    const { driver, cat, tail, guest } = this.#parts
    this.#details = [driver, cat, tail, guest, ...this.#rods, ...this.#mains, ...this.#arms, ...this.#claws, ...this.#axles.map(({ piece }) => piece)]
  }

  at(car: number, point: Vector3, out: Vector3) {
    return out.copy(point).applyMatrix4(this.frames[car])
  }

  stand(s: number, speed: number) {
    this.speed = speed
    for (let i = 0; i < TRAIN.length; i++) {
      const pose = poseOf(this.line, s, speed, i, this.poses[i])
      this.frames[i].makeRotationFromEuler(TURN.set(pose.pitch, pose.yaw, pose.roll)).setPosition(pose.x, pose.y, pose.z)
    }
  }

  hide() {
    if (!this.#shown) return
    this.#shown = false
    for (const piece of [...Object.values(this.#parts), ...this.#coaches, ...this.#panes.flat(), ...this.#drives, ...this.#details, ...this.#eyes.flatMap(({ lens, pupil, up, low }) => [lens, pupil, up, low])]) piece.hide()
  }

  #within(eye: Vector3) {
    for (let i = 0; i < TRAIN.length; i++) {
      if (i === ENGINE || i === FLAT) continue
      inside(this.poses[i], eye.x, eye.y, eye.z, SPOT)
      if (Math.abs(SPOT.x) < 1.9 && Math.abs(SPOT.z) < TRAIN[i].long / 2 + 0.4 && SPOT.y > -0.3 && SPOT.y < 4.7) return i
    }
    return -1
  }

  draw(s: number, mood: Mood, dt: number, near: boolean, eye: Vector3) {
    this.#shown = true
    this.#veil = near ? this.#within(eye) : -1
    if (this.#near && !near) for (const piece of this.#details) piece.hide()
    this.#near = near
    this.#head(s, mood, dt, near)
    this.#haul(mood, dt, near)
    this.#cabins(mood, dt)
    if (!near) return
    for (const { car, z, piece } of this.#axles) this.#axle(piece, s - middleOf(car) - z)
  }

  #axle(piece: Piece, s: number) {
    this.line.at(s, SPOT)
    PART.makeRotationFromEuler(TURN.set(-s / LITTLE, this.line.yaw(s), 0))
    PART.setPosition(SPOT.x, SPOT.y + LITTLE, SPOT.z)
    piece.put(PART)
  }

  #head(s: number, mood: Mood, dt: number, near: boolean) {
    const { time, speed, wait, call, express } = mood
    const { engine, wingl, wingr, fire, driver } = this.#parts
    const pose = this.poses[ENGINE]
    const base = this.frames[ENGINE]
    const breath = wait ? Math.sin(time * 1.9) * 0.008 : Math.sin((s / (Math.PI * BIG)) * Math.PI * 2) * 0.0035
    put(engine, base, 0, 0, 0, 0, 0, 0, 1 - breath * 0.6, 1 + breath, 1)
    const beat = speed > 0.4 ? Math.sin(s * 0.9) * 0.045 * Math.min(1, speed / 8) : 0
    const high = clamp(speed / 12, 0, 1.25) * 0.42 + call * 0.5 + express * 0.18
    this.#lift = damp(this.#lift, high, 4.5, dt)
    const flap = call > 0.05 ? Math.sin(time * 17) * 0.16 * call : 0
    put(wingl, base, -1.36, 2.62, -1.62, -(this.#lift + beat + flap))
    put(wingr, base, 1.36, 2.62, -1.62, -(this.#lift - beat + flap))
    put(fire, base, 0, 0, 0)
    fire.glow(1.7 + Math.sin(time * 11) * 0.3 + Math.sin(time * 23.7) * 0.2 + mood.push * 0.6)
    this.#gaze(mood, pose, base, dt)
    this.#flat.makeRotationFromEuler(TURN.set(pose.pitch, pose.yaw, 0)).setPosition(pose.x, pose.y, pose.z)
    const turn = -(s - middleOf(ENGINE)) / BIG
    const c = Math.cos(turn) * PIN
    const n = Math.sin(turn) * PIN
    put(this.#drives[0], this.#flat, 0, BIG, -0.75, turn)
    put(this.#drives[1], this.#flat, 0, BIG, 1.1, turn)
    if (!near) return
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const y = BIG + (i ? -n : c)
      const z = i ? c : n
      put(this.#rods[i], this.#flat, side * 1.13, y, 0.175 + z)
      const drop = y - 0.86
      const run = Math.sqrt(STROKE * STROKE - drop * drop)
      put(this.#mains[i], this.#flat, side * 1.24, 0.86 + drop / 2, 1.1 + z - run / 2, -Math.asin(drop / STROKE))
    }
    const nod = wait ? Math.sin(time * 1.3) * 0.05 : Math.sin(s * 1.1) * 0.03
    put(driver, base, 0.86, 1.32, 2.7, 0, mood.greet > 0.02 ? -0.5 * mood.greet : 0, nod)
    this.#wave = damp(this.#wave, mood.wave, 9, dt)
    const swing = lerp(-2.75, -0.62 + Math.sin(time * 11) * 0.42, this.#wave)
    put(this.#arms[0], base, 1.2, 2.04, 2.62, 0.18, 0, swing)
  }

  #gaze(mood: Mood, pose: Pose, base: Matrix4, dt: number) {
    const { time, wait, call, merry, stare, gaze } = mood
    this.#blink -= dt
    if (this.#blink < 0) this.#blink = wait ? 2.2 + ((time * 7.3) % 2.6) : 2.6 + ((time * 5.1) % 3.4)
    const shut = this.#blink < BLINK ? Math.sin((this.#blink / BLINK) * Math.PI) : 0
    const lids = stare ? 1.02 : lerp(wait ? 0.5 + Math.sin(time * 0.7) * 0.06 : 0.79, 1.04, Math.max(call, merry * 0.45))
    this.#open = damp(this.#open, lids, call > 0.3 || stare ? 18 : 3.4, dt)
    this.#glance -= dt
    if (this.#glance < 0) {
      this.#glance = 0.9 + ((time * 3.7) % 1.9)
      this.#glanceX = Math.sin(time * 12.9) * 0.45
      this.#glanceY = Math.sin(time * 7.7) * 0.22
    }
    let seen = false
    if (gaze) {
      inside(pose, gaze.x, gaze.y + 0.8, gaze.z, SPOT)
      seen = stare || (SPOT.z < -2 && Math.hypot(SPOT.x, SPOT.z) < 60)
    }
    const big = 1 + call * 0.13 + (stare ? 0.1 : 0)
    const small = lerp(1 + merry * 0.12, 0.72, Math.max(call, stare ? 0.8 : 0))
    for (const eye of this.#eyes) {
      const ex = eye.side * EYE.x
      let x = this.#glanceX
      let y = this.#glanceY
      if (seen) {
        const dx = SPOT.x - ex
        const dy = SPOT.y - EYE.y
        const dz = SPOT.z - EYE.z
        const far = Math.max(1.2, Math.hypot(dx, dy, dz))
        x = clamp((dx / far) * 1.5, -1, 1)
        y = clamp((dy / far) * 1.5, -1, 1)
      }
      const quick = seen ? 12 : 16
      eye.x = damp(eye.x, x, quick, dt)
      eye.y = damp(eye.y, y, quick, dt)
      const px = eye.x * 0.17
      const py = eye.y * 0.15
      const sink = (px * px + py * py) * 1.2
      put(eye.lens, base, ex, EYE.y, EYE.z, 0, 0, 0, big)
      eye.lens.glow((0.85 + 0.35 * mood.night + call * 1.1 + mood.express * 0.3) * (1 - shut * 0.7))
      put(eye.pupil, base, ex + px, EYE.y + py, EYE.z - 0.27 * big + sink, py * 1.4, -px * 1.4, 0, small)
      const open = this.#open * (1 - shut)
      put(eye.up, base, ex, EYE.y, EYE.z, open * 1.6, 0, 0, big * 1.01)
      const smile = clamp(1 - merry * 0.36 - (wait ? 0.12 : 0) - call * 0.02, 0, 1) * (1 - shut * 0.55)
      put(eye.low, base, ex, EYE.y, EYE.z, -smile * 1.62, 0, 0, big * 1.005)
    }
  }

  #haul(mood: Mood, dt: number, near: boolean) {
    const { time, speed, merry } = mood
    const { tender, cat, tail, wagon, lamps } = this.#parts
    const own = this.frames[TENDER]
    if (this.#veil === TENDER) tender.hide()
    else put(tender, own, 0, 0, 0)
    const deck = this.frames[FLAT]
    put(wagon, deck, 0, 0, 0)
    put(lamps, deck, 0, 0, 0)
    lamps.glow(1.35 + Math.sin(time * 6.1) * 0.07 + merry * 0.5)
    if (!near) return
    const gaze = mood.gaze
    let look = Math.sin(time * 0.5) * 0.5
    if (gaze) {
      inside(this.poses[TENDER], gaze.x, gaze.y, gaze.z, SPOT)
      if (Math.hypot(SPOT.x, SPOT.z) < 40) look = Math.atan2(-SPOT.x, -SPOT.z)
    }
    this.#turnCat += turnOf(look - this.#turnCat) * Math.min(1, dt * 5)
    const hop = Math.abs(Math.sin(time * (2.2 + merry * 5))) * (0.02 + merry * 0.1 + Math.min(1, speed / 12) * 0.025)
    const squash = 1 + Math.sin(time * 2.6) * 0.02
    put(cat, own, 0.1, 3.4 + hop, -0.3, 0, this.#turnCat, 0, 2 - squash, squash, 2 - squash)
    put(tail, own, 0.1 + Math.sin(this.#turnCat) * 0.24, 3.48 + hop, -0.3 + Math.cos(this.#turnCat) * 0.24, 0, this.#turnCat + Math.sin(time * 2.9) * 0.55, Math.sin(time * 2.9) * 0.3)
    const loose = lerp(-1.25, 0.04, this.grip)
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? 1 : -1
      const rattle = this.grip > 0.95 ? 0 : Math.sin(time * 13 + i) * 0.02 * Math.min(1, speed / 6)
      put(this.#claws[i], deck, side * 1.2, 1.12, i % 2 ? 1.3 : -1.3, 0, side > 0 ? 0 : Math.PI, loose + rattle)
    }
  }

  #cabins(mood: Mood, dt: number) {
    const { time, express, night } = mood
    const glow = 0.85 + night * 0.55
    const { tailamp, guest } = this.#parts
    for (let i = 0; i < COACHES.length; i++) {
      const base = this.frames[3 + i]
      const pair = this.#panes[i]
      if (this.#veil === 3 + i) {
        this.#coaches[i].hide()
        pair[0].hide()
        pair[1].hide()
        continue
      }
      put(this.#coaches[i], base, 0, 0, 0)
      for (let k = 0; k < 2; k++) {
        const pane = pair[k]
        put(pane, base, 0, 0, 0)
        const flick = 1 + Math.sin(time * (3.1 + i) + k * 2.2) * 0.03
        INK.copy(k ? COSY : WARM)
        if (express > 0.01) INK.lerp(RAINBOW[(((i * 2 + k + Math.floor(time * 2.2)) % RAINBOW.length) + RAINBOW.length) % RAINBOW.length], express)
        this.tints[i * 2 + k].copy(INK)
        pane.tint(INK)
        pane.glow(glow * flick * (1 + express * 0.35))
      }
    }
    const end = this.frames[LAST]
    put(tailamp, end, 0, 0, 0)
    tailamp.glow(1.5 + smoothstep(Math.sin(time * 3.4), 0.2, 1) * 1.2)
    if (!this.#near) return
    const sway = Math.sin(time * 1.7) * 0.06
    put(guest, end, -0.35, 1.08, 3.75, 0, sway * 2, sway * 0.5)
    this.#hello = damp(this.#hello, Math.max(mood.greet, mood.wave), 7, dt)
    put(this.#arms[1], end, -0.02, 1.86, 3.78, -0.2, 0, lerp(-2.6, -0.45 + Math.sin(time * 9) * 0.4, this.#hello))
  }
}
