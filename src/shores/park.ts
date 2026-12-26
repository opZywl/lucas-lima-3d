import { Color, MathUtils, Matrix4, Vector3 } from 'three/webgpu'
import type { World } from '../world/world'
import { Bounce, GLOW, type Afloat } from './float'
import type { PartName, Piece, Stage } from './gear'
import { bouncer } from './rules/build'
import type { Line, Moorings } from './rules/moorings'
import { BEAST, GUESTS, PARK } from './rules/play'
import { Raft } from './rules/raft'
import { TOYS, toy, type ToyName } from './rules/toys'
import { Trampoline } from './rules/trampoline'

const { clamp, damp, lerp } = MathUtils
const SIGHT = 210
const SOLID = 46
const POKED = 1.1
const DOZE = 5
const BREATH = 3.6
const SHELL: Partial<Record<ToyName, PartName>> = { ball: 'ball', tumbler: 'tumbler', donut: 'donut', roller: 'roller' }
const INKS = ['#9a5cf0', '#18b9b0', '#ff8f2e'].map((ink) => new Color(ink))
const BASE = new Matrix4()
const PART = new Matrix4()
const STEP = new Matrix4()
const P = new Vector3()
const S = new Vector3()

interface Guest {
  toy: ToyName
  line: Line
  piece: Piece
  puff: Bounce
}

export class Park {
  #world: World
  #float: Afloat
  #guests: Guest[]
  #raft: Raft
  #spring: Trampoline
  #deck: Piece
  #sag = new Bounce(13, 0.12)
  #kicks = 0
  #beast: Beast
  #shown = false

  constructor(world: World, stage: Stage, float: Afloat, moorings: Moorings) {
    this.#world = world
    this.#float = float
    const { parts, feel } = bouncer()
    this.#raft = new Raft(world.physics, parts, feel)
    this.#spring = new Trampoline(world.physics, world.vehicle.body, this.#raft)
    this.#deck = stage.take('bouncer')
    let tumblers = 0
    this.#guests = GUESTS.map(({ toy: name, x, z, yaw }, i) => {
      const piece = stage.take(SHELL[name]!)
      if (name === 'tumbler') piece.tint(INKS[tumblers++ % INKS.length])
      return { toy: name, line: moorings.add(toy(name, `toy ${i}`, x, z, yaw), TOYS[name].anchor, TOYS[name].crown), piece, puff: new Bounce(15, 0.12) }
    })
    this.#beast = new Beast(world, stage, float, moorings)
  }

  get beast() {
    return this.#beast
  }

  get pokes() {
    return this.#beast.pokes
  }

  update(dt: number) {
    const { car, climate } = this.#world.engine.ctx
    const { x, z } = car.position
    const away = Math.hypot(x - PARK.x, z - PARK.z)
    const show = away < SIGHT
    if (show !== this.#shown) {
      this.#shown = show
      if (!show) {
        this.#raft.rest()
        this.#deck.hide()
        for (const { piece } of this.#guests) piece.hide()
        this.#beast.hide()
      }
    }
    if (!show) return
    const float = this.#float
    const night = climate.night
    if (away < SOLID) this.#raft.moor(PARK.x, PARK.z)
    else if (away > SOLID + 10) this.#raft.rest()
    if (this.#spring.kicks !== this.#kicks) {
      this.#kicks = this.#spring.kicks
      this.#sag.speed = -12
      this.#raft.nudge(2.4)
      this.#world.audio.play('soft', { position: P.set(PARK.x, 1, PARK.z), volume: 1, rate: 0.75 })
      this.#world.audio.play('leap', { position: P, volume: 0.6, rate: 1.15 })
    }
    const sag = this.#sag.step(dt) * 0.09
    float.raft(this.#raft, PARK.x, PARK.z, 0, 0.9, BASE, S.set(1 - sag * 0.25, 1 + sag, 1 - sag * 0.25))
    this.#deck.glow(GLOW + night * 0.2)
    this.#deck.put(BASE)
    for (const guest of this.#guests) this.#guest(guest, dt, night)
    this.#beast.update(dt, car.position, night)
  }

  dispose() {
    this.#spring.dispose()
    this.#raft.dispose()
  }

  #guest({ toy: name, line, piece, puff }: Guest, dt: number, night: number) {
    if (line.jolt > 1.8) {
      puff.speed = -Math.min(9, 2.5 + line.jolt * 0.8)
      if (name === 'tumbler') this.#world.audio.play('soft', { position: P.set(line.x, 1.5, line.z), volume: 0.6, rate: 1.55 + (line.index % 3) * 0.16 })
    }
    line.jolt = 0
    const squash = clamp(puff.step(dt) * 0.12, -0.24, 0.24)
    this.#float.toy(line, TOYS[name].sits, dt, BASE, S.set(1 - squash * 0.6, 1 + squash, 1 - squash * 0.6))
    piece.glow(GLOW + night * 0.2)
    piece.put(BASE)
  }
}

export class Beast {
  awake = 0
  pokes = 0
  readonly line: Line
  #world: World
  #float: Afloat
  #body: Piece
  #lids: Piece
  #tail: Piece
  #cap: Piece
  #bubbles: Piece[]
  #squash = new Bounce(10, 0.11)
  #hat = new Bounce(7, 0.2)
  #tilt = new Bounce(8, 0.16)
  #wag = 0
  #blow = 0
  #blink = 2
  #squeak = 0
  #quiet = 0
  #swim = 0

  constructor(world: World, stage: Stage, float: Afloat, moorings: Moorings) {
    this.#world = world
    this.#float = float
    this.line = moorings.add(toy('beast', 'beast', BEAST.x, BEAST.z, BEAST.yaw), TOYS.beast.anchor, TOYS.beast.crown)
    this.#body = stage.take('beast')
    this.#lids = stage.take('lids')
    this.#tail = stage.take('tail')
    this.#cap = stage.take('cap')
    this.#bubbles = [stage.take('bubble'), stage.take('bubble')]
  }

  hide() {
    for (const piece of [this.#body, this.#lids, this.#tail, this.#cap, ...this.#bubbles]) piece.hide()
  }

  poke(force: number) {
    const { line } = this
    const world = this.#world
    if (this.#quiet > 0) return
    this.#quiet = 0.35
    this.pokes++
    this.awake = DOZE
    this.#blink = 1.4
    this.#squeak = 0.17
    this.#squash.speed = -Math.min(14, 6 + force * 1.1)
    this.#hat.speed = Math.min(17, 9 + force)
    this.#tilt.speed = line.index % 2 ? 5 : -5
    const { pose } = world.physics.dynamics
    P.set(pose[line.index * 7], 1.4, pose[line.index * 7 + 2])
    world.audio.play('ball', { position: P, volume: 1, rate: 2.1 })
    world.audio.play('soft', { position: P, volume: 0.9, rate: 1.7 })
    if (this.#blow > 0.12) world.game.cheer(P.setY(1.6), 'pop')
    this.#blow = -0.6
  }

  update(dt: number, car: Vector3, night: number) {
    const { line } = this
    const float = this.#float
    if (line.jolt > POKED) this.poke(line.jolt)
    line.jolt = 0
    this.#quiet -= dt
    if (this.#squeak > 0 && (this.#squeak -= dt) <= 0) this.#world.audio.play('ball', { position: P.set(line.x, 1.4, line.z), volume: 0.8, rate: 2.7 })
    const up = this.awake > 0
    this.awake = Math.max(0, this.awake - dt)
    this.#swim = damp(this.#swim, up ? 1 : 0, 5, dt)
    line.yaw = up ? Math.atan2(line.x - car.x, line.z - car.z) : BEAST.yaw
    const breath = Math.sin((float.time / BREATH) * Math.PI * 2)
    const squash = clamp(this.#squash.step(dt) * 0.13, -0.3, 0.3)
    const puff = breath * 0.022 * (1 - this.#swim) + Math.sin(float.time * 13) * 0.012 * this.#swim
    float.toy(line, 0, dt, BASE, S.set(1 + puff - squash * 0.5, 1 + puff * 1.6 + squash, 1 + puff * 0.4 - squash * 0.35))
    const body = this.#body
    body.glow(GLOW + night * 0.2)
    body.put(BASE)
    this.#blink -= dt
    if (this.#blink < -0.13) this.#blink = 1.2 + ((float.time * 7.3) % 1) * 1.6
    if (up && this.#blink > 0) this.#lids.hide()
    else {
      this.#lids.glow(GLOW + night * 0.2)
      this.#lids.put(BASE)
    }
    this.#wag += dt * lerp(1.5, 13, this.#swim)
    PART.copy(BASE).multiply(STEP.makeTranslation(0, -0.2, 3.55)).multiply(STEP.makeRotationX(Math.sin(this.#wag) * lerp(0.2, 0.42, this.#swim) - 0.08))
    this.#tail.glow(GLOW + night * 0.2)
    this.#tail.put(PART)
    const lift = Math.max(0, this.#hat.step(dt))
    PART.copy(BASE)
      .multiply(STEP.makeTranslation(0.46, 1.3 + lift * 0.75, -2.8))
      .multiply(STEP.makeRotationZ(-0.34 + this.#tilt.step(dt) * 0.14))
      .multiply(STEP.makeRotationX(-0.3 + lift * 0.25))
      .multiply(STEP.makeScale(0.8, 0.8 * (1 + Math.min(0.3, lift * 0.1)), 0.8))
    this.#cap.glow(GLOW + night * 0.2)
    this.#cap.put(PART)
    this.#snore(dt, up, breath)
  }

  #snore(dt: number, up: boolean, breath: number) {
    const [bubble, twin] = this.#bubbles
    this.#blow = up ? Math.min(this.#blow, 0) : damp(this.#blow, 0.4 + breath * 0.28, 3, dt)
    twin.hide()
    if (this.#blow < 0.04) return bubble.hide()
    const size = this.#blow
    PART.copy(BASE).multiply(STEP.makeTranslation(-0.5 - size * 0.5, 0.42 + size * 0.55, -4.6 - size * 0.85)).multiply(STEP.makeScale(size, size, size))
    bubble.glow(0.12)
    bubble.put(PART)
  }
}
