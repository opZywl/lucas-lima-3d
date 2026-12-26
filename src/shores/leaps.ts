import { Matrix4, Vector3 } from 'three/webgpu'
import { tempo } from '../core/tempo'
import type { World } from '../world/world'
import { Bounce, GLOW, type Afloat } from './float'
import type { Piece, Stage } from './gear'
import { HOLE, HOOP, hoop, kicker } from './rules/build'
import { AFTER, LEAPS, type Leap } from './rules/play'
import { Raft } from './rules/raft'
import { Springboard } from './rules/springboard'

const SIGHT = 210
const SOLID = 46
const CHAIN = 14
const SAVOUR = 12
const TAU = Math.PI * 2
const BASE = new Matrix4()
const PART = new Matrix4()
const P = new Vector3()
const S = new Vector3()

interface Jump {
  spec: Leap
  fx: number
  fz: number
  ramp: Raft
  ring: Raft
  board: Springboard
  kicker: Piece
  hoop: Piece
  sparks: Piece
  kick: Bounce
  flare: Bounce
  spin: number
  kicks: number
  rolls: number
  was: number
}

export class Leaps {
  passes = 0
  #world: World
  #float: Afloat
  #jumps: Jump[]
  #chain = 0
  #since = CHAIN
  #slow = 0
  #shown = false

  constructor(world: World, stage: Stage, float: Afloat) {
    this.#world = world
    this.#float = float
    const { physics, vehicle } = world
    this.#jumps = LEAPS.map((spec) => {
      const deck = kicker()
      const rim = hoop()
      const ramp = new Raft(physics, deck.parts, deck.feel)
      return {
        spec,
        fx: -Math.sin(spec.yaw),
        fz: -Math.cos(spec.yaw),
        ramp,
        ring: new Raft(physics, rim.parts, rim.feel),
        board: new Springboard(physics, vehicle.body, ramp, AFTER),
        kicker: stage.take('kicker'),
        hoop: stage.take('hoop'),
        sparks: stage.take('sparks'),
        kick: new Bounce(16, 0.13),
        flare: new Bounce(7, 0.3),
        spin: 0,
        kicks: 0,
        rolls: 0,
        was: 0
      }
    })
  }

  update(dt: number) {
    const { car } = this.#world.engine.ctx
    const { x, z } = car.position
    this.#since += dt
    this.#slow -= dt
    const show = Math.hypot(x - 87, z - 437) < SIGHT
    if (show !== this.#shown) {
      this.#shown = show
      if (!show)
        for (const { ramp, ring, kicker: deck, hoop: rim, sparks } of this.#jumps) {
          ramp.rest()
          ring.rest()
          deck.hide()
          rim.hide()
          sparks.hide()
        }
    }
    if (!show) return
    for (const jump of this.#jumps) this.#one(jump, dt, car.position)
  }

  dispose() {
    for (const { ramp, ring, board } of this.#jumps) {
      board.dispose()
      ramp.dispose()
      ring.dispose()
    }
  }

  #one(jump: Jump, dt: number, car: Vector3) {
    const { spec, fx, fz, ramp, ring, board, kick, flare } = jump
    const float = this.#float
    const [hx, hz] = spec.hoop
    const gap = Math.hypot(car.x - spec.x, car.z - spec.z)
    if (gap < SOLID) {
      ramp.moor(spec.x, spec.z, spec.yaw)
      ring.moor(hx, hz, spec.yaw)
    } else if (gap > SOLID + 10) {
      ramp.rest()
      ring.rest()
    }
    const { still } = this.#world.rig
    board.tricks = !still
    if (board.rolls !== jump.rolls) {
      jump.rolls = board.rolls
      if (this.#slow <= 0 && !still) {
        this.#slow = SAVOUR
        tempo.slow(0.42, 0.6, 0.1, 0.35)
      }
    }
    if (board.kicks !== jump.kicks) {
      jump.kicks = board.kicks
      kick.speed = -9
      ramp.nudge(3.2)
      this.#world.audio.play('leap', { position: P.set(spec.x, 2, spec.z), volume: 0.9 })
      this.#world.audio.play('plastic', { position: P, volume: 0.8, rate: 0.6 })
      this.#world.game.cheer(P.set(spec.x + fx * 4, 2.4, spec.z + fz * 4), 'pop')
    }
    const along = (car.x - hx) * fx + (car.z - hz) * fz
    const aside = (car.z - hz) * fx - (car.x - hx) * fz
    const middle = HOOP + (ring.active ? ring.seen.y : 0)
    if (jump.was < 0 && along >= 0 && along < 4 && Math.hypot(aside, car.y + 0.9 - middle) < HOLE + 0.2 && car.y > 0.9) this.#through(jump, hx, middle, hz)
    jump.was = along
    kick.step(dt)
    flare.step(dt)
    const flat = kick.value * 0.09
    float.raft(ramp, spec.x, spec.z, spec.yaw, 0.7, BASE, S.set(1 - flat * 0.3, 1 + flat, 1 - flat * 0.3))
    jump.kicker.glow(GLOW * 0.6)
    jump.kicker.put(BASE)
    const wide = Math.max(-0.12, flare.value * 0.05)
    float.raft(ring, hx, hz, spec.yaw, 0.85, BASE, S.set(1 + wide, 1 + wide, 1 + wide * 2))
    jump.hoop.glow(GLOW)
    jump.hoop.put(BASE)
    jump.spin = (jump.spin + dt * (0.5 + Math.max(0, flare.value) * 4)) % TAU
    const flick = 1 + Math.sin(float.time * 23 + spec.x) * 0.025 + Math.sin(float.time * 41) * 0.018
    const burst = 1 + Math.max(-0.05, flare.value) * 0.16
    BASE.multiply(PART.makeTranslation(0, HOOP, 0)).multiply(PART.makeRotationZ(jump.spin)).multiply(PART.makeScale(flick * burst, flick * burst, 1 + flare.value * 0.3))
    jump.sparks.glow(0.75 + Math.max(0, flare.value) * 0.5)
    jump.sparks.put(BASE)
  }

  #through(jump: Jump, x: number, y: number, z: number) {
    const world = this.#world
    this.#chain = this.#since < CHAIN ? this.#chain + 1 : 0
    this.#since = 0
    this.passes++
    jump.flare.speed = 16
    jump.ring.nudge(1.6)
    world.audio.play('gift', { position: P.set(x, y, z), volume: 0.8, rate: 1 + Math.min(4, this.#chain) * 0.09 })
    world.game.cheer(P, 'goal')
    world.progress?.confetti(P, 0.5 + Math.min(4, this.#chain) * 0.12)
  }
}
