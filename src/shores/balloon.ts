import { MathUtils, Matrix4, Quaternion, Vector3, type Color } from 'three/webgpu'
import type { Piece, Stage } from './gear'

const { clamp, damp } = MathUtils
const UP = new Vector3(0, 1, 0)
const ONE = new Vector3(1, 1, 1)
const CLAWS = [0.95, Math.PI - 0.95, Math.PI + 0.95, -0.95]
const COG = 0.98
const MOUTH = 3.1
const LUG = 0.42

export interface Pull {
  hold: boolean
  length: number
  open: number
  burn: number
  yaw: number
  shake: number
  night: number
}

const spring = (value: number, speed: number, goal: number, quick: number, damping: number, dt: number) => speed + ((goal - value) * quick * quick - speed * 2 * damping * quick) * dt

export class Balloon {
  readonly anchor = new Vector3()
  readonly hook = new Vector3(0, 6, 0)
  readonly pivot = new Vector3()
  open = 1
  burn = 0.3
  size = 1
  shown = false
  #pieces: { balloon: Piece; winch: Piece; cogs: Piece[]; flame: Piece; cable: Piece; hub: Piece; arms: Piece[] }
  #hookSpeed = new Vector3()
  #rel = new Vector3(0, 1.8, 0)
  #relSpeed = new Vector3()
  #bounce = 0
  #bounceSpeed = 0
  #openSpeed = 0
  #sizeSpeed = 0
  #spin = 0
  #time = Math.random() * 20
  #face = 0
  #arms = 0
  #last = new Vector3()
  #drift = new Vector3()

  constructor(stage: Stage) {
    const many = (name: 'cog' | 'arm', count: number) => Array.from({ length: count }, () => stage.take(name))
    this.#pieces = { balloon: stage.take('balloon'), winch: stage.take('winch'), cogs: many('cog', 2), flame: stage.take('flame'), cable: stage.take('cable'), hub: stage.take('hub'), arms: many('arm', 4) }
  }

  dress(color: Color) {
    this.#pieces.balloon.tint(color)
  }

  settle(x: number, y: number, z: number, high: number, length: number) {
    this.anchor.set(x, y, z)
    this.hook.set(0, high, 0)
    this.#hookSpeed.set(0, 0, 0)
    this.#rel.set(0, length, 0)
    this.#relSpeed.set(0, 0, 0)
    this.#last.set(x, y + high, z)
    this.#drift.set(0, 0, 0)
    this.shown = true
  }

  pop() {
    this.size = 0.02
    this.#sizeSpeed = 0
  }

  move(x: number, y: number, z: number) {
    const { anchor, hook } = this
    hook.x += anchor.x - x
    hook.y += anchor.y - y
    hook.z += anchor.z - z
    anchor.set(x, y, z)
  }

  squeeze(force: number) {
    this.#bounceSpeed += force
  }

  update(dt: number, goal: Vector3, up: Vector3, pull: Pull, eye: Vector3, calm: boolean) {
    if (dt > 0) this.#step(Math.min(dt, 1 / 30), goal, up, pull, eye, calm)
    this.#draw(up, pull)
  }

  hide() {
    if (!this.shown) return
    this.shown = false
    const { balloon, winch, cogs, flame, cable, hub, arms } = this.#pieces
    for (const piece of [balloon, winch, ...cogs, flame, cable, hub, ...arms]) piece.hide()
  }

  #step(dt: number, goal: Vector3, up: Vector3, pull: Pull, eye: Vector3, calm: boolean) {
    this.#time += dt
    const time = this.#time
    const { hook, anchor, pivot } = this
    if (pull.hold) {
      hook.copy(goal)
      this.#hookSpeed.set(0, 0, 0)
    } else {
      for (const axis of ['x', 'y', 'z'] as const) {
        this.#hookSpeed[axis] = spring(hook[axis], this.#hookSpeed[axis], goal[axis], 6.4, 0.5, dt)
        hook[axis] += this.#hookSpeed[axis] * dt
      }
    }
    const rel = this.#rel
    const sway = calm ? 0 : pull.hold ? 0.06 : 0.16
    const wantX = up.x * pull.length + Math.sin(time * 0.8) * sway
    const wantZ = up.z * pull.length + Math.cos(time * 0.63) * sway
    for (const [axis, want] of [['x', wantX], ['y', up.y * pull.length], ['z', wantZ]] as const) {
      this.#relSpeed[axis] = spring(rel[axis], this.#relSpeed[axis], want, pull.hold ? 9 : 5, 0.36, dt)
      rel[axis] += this.#relSpeed[axis] * dt
    }
    const long = rel.length()
    const most = pull.length * 1.35 + 0.4
    if (long > most) rel.multiplyScalar(most / long)
    pivot.copy(anchor).add(hook).add(rel)
    const stretch = this.#relSpeed.y * 0.018
    this.#bounceSpeed = spring(this.#bounce, this.#bounceSpeed, clamp(stretch, -0.12, 0.12), 11, 0.24, dt)
    this.#bounce = clamp(this.#bounce + this.#bounceSpeed * dt, -0.3, 0.34)
    this.#openSpeed = spring(this.open, this.#openSpeed, pull.open, 17, 0.42, dt)
    this.open = clamp(this.open + this.#openSpeed * dt, -0.22, 1.5)
    this.#sizeSpeed = spring(this.size, this.#sizeSpeed, 1, 8, 0.4, dt)
    this.size = Math.max(0.02, this.size + this.#sizeSpeed * dt)
    this.burn = damp(this.burn, pull.burn, 9, dt)
    const drift = this.#drift
    const share = 1 - Math.exp(-dt * 5)
    drift.x += ((pivot.x - this.#last.x) / dt - drift.x) * share
    drift.y += ((pivot.y - this.#last.y) / dt - drift.y) * share
    drift.z += ((pivot.z - this.#last.z) / dt - drift.z) * share
    this.#last.copy(pivot)
    this.#spin += (this.#relSpeed.y * 0.5 + this.burn * 3.4 - 0.6 + drift.y * 0.12) * dt
    const face = Math.atan2(eye.x - anchor.x - hook.x, eye.z - anchor.z - hook.z)
    this.#face += (face - this.#face - Math.PI * 2 * Math.round((face - this.#face) / (Math.PI * 2))) * (1 - Math.exp(-dt * 3.2))
    const arms = pull.hold || pull.open < 0.5 ? pull.yaw : this.#face
    this.#arms += (arms - this.#arms - Math.PI * Math.round((arms - this.#arms) / Math.PI)) * (1 - Math.exp(-dt * (pull.hold ? 40 : 9)))
  }

  #draw(up: Vector3, pull: Pull) {
    const { balloon, winch, cogs, flame, cable, hub, arms } = this.#pieces
    const { anchor, hook, pivot, size } = this
    const time = this.#time
    const at = SPOT.copy(anchor).add(hook)
    const dir = LINE.copy(this.#rel).normalize()
    TURN.setFromUnitVectors(UP, dir)
    cable.put(BASE.compose(at, TURN, SIZE.set(1, Math.max(0.05, this.#rel.length()), 1)))
    const grip = clamp(pull.hold ? 1 : 0, 0, 1)
    LEAN.setFromUnitVectors(UP, grip ? up : dir)
    TWIST.setFromAxisAngle(UP, this.#face + Math.sin(time * 23) * 0.6 * pull.shake)
    hub.put(BASE.compose(at, TURN.multiplyQuaternions(LEAN, TWIST), ONE))
    TWIST.setFromAxisAngle(UP, this.#arms)
    BASE.compose(at, TURN.multiplyQuaternions(LEAN, TWIST), ONE)
    for (let k = 0; k < 4; k++) {
      const wave = pull.open > 0.8 ? Math.sin(time * 2.1 + k * 1.7) * 0.05 : 0
      PART.makeRotationY(CLAWS[k])
      PART.multiply(STEP.makeTranslation(LUG, -0.44, 0))
      PART.multiply(STEP.makeRotationZ(this.open * 0.66 - 0.07 + wave))
      arms[k].put(PART.premultiply(BASE))
    }
    const { x, y, z } = this.#drift
    const flat = Math.hypot(x, z)
    const lean = Math.min(0.3, flat * 0.008)
    LEAN.setFromAxisAngle(AXIS.set(flat > 0.01 ? -z / flat : 1, 0, flat > 0.01 ? x / flat : 0), lean * 0.5)
    LEAN.multiply(TWIST.setFromAxisAngle(UP, Math.sin(time * 0.31) * 0.5 + anchor.x * 0.01))
    BASE.compose(pivot, LEAN, SIZE.setScalar(size))
    winch.glow(pull.night * 0.2)
    winch.put(BASE)
    for (let k = 0; k < 2; k++) {
      PART.makeTranslation(k ? COG : -COG, 0.82, 0)
      if (!k) PART.multiply(STEP.makeRotationY(Math.PI))
      PART.multiply(STEP.makeRotationX(this.#spin * (k ? 1 : -1)))
      cogs[k].put(PART.premultiply(BASE))
    }
    const flicker = 1 + Math.sin(time * 31) * 0.14 + Math.sin(time * 47 + 2) * 0.1
    const hot = this.burn
    PART.makeTranslation(0, 1.62, 0)
    PART.multiply(STEP.makeRotationY(time * 5))
    PART.scale(SIZE.set(0.7 + hot * 0.7, Math.max(0.02, hot * 1.15 * flicker), 0.7 + hot * 0.7))
    flame.put(PART.premultiply(BASE))
    flame.glow(1.6)
    const b = this.#bounce
    const breath = Math.sin(time * 1.4) * 0.012
    PART.makeTranslation(0, MOUTH, 0)
    AXIS.set(flat > 0.01 ? -z / flat : 1, 0, flat > 0.01 ? x / flat : 0)
    PART.multiply(STEP.makeRotationAxis(AXIS, lean + clamp(y * 0.001, -0.05, 0.05)))
    PART.scale(SIZE.set(1 - b * 0.55 + breath, 1 + b - breath, 1 - b * 0.55 + breath))
    balloon.glow(pull.night * (0.16 + Math.min(1.2, hot) * 0.42 * flicker))
    balloon.put(PART.premultiply(BASE))
  }
}

const SPOT = new Vector3()
const LINE = new Vector3()
const SIZE = new Vector3()
const AXIS = new Vector3()
const TURN = new Quaternion()
const LEAN = new Quaternion()
const TWIST = new Quaternion()
const BASE = new Matrix4()
const PART = new Matrix4()
const STEP = new Matrix4()
