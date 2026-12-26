import { Color, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import type { World } from '../world/world'
import { readStore, writeStore } from '../ui/storage'
import { aimed, Bounce, GLOW, type Afloat } from './float'
import type { Piece, Stage } from './gear'
import { LABELS } from './labels'
import { arch } from './rules/build'
import type { Line, Moorings } from './rules/moorings'
import { ARCH, PAIRS, heading, type Gate } from './rules/play'
import { Raft } from './rules/raft'
import { PENALTY, Slalom } from './rules/slalom'
import { TOYS, toy } from './rules/toys'

export const PINS = PAIRS.length * 2
const SIGHT = 205
const SOLID = 46
const INVITE = 70
const RESET = 3
const [WAIT, NEXT, DONE, MISSED] = ['#ff5648', '#ffd23f', '#3fc463', '#aab0c6'].map((tone) => new Color(tone))
const BASE = new Matrix4()
const P = new Vector3()
const Q = new Quaternion()
const S = new Vector3()

interface Pin {
  line: Line
  piece: Piece
}

interface Pair {
  gate: Gate
  pins: Pin[]
  tone: Color
  goal: Color
  hop: Bounce
}

const clock = (seconds: number, comma: boolean) => {
  const text = seconds.toFixed(2)
  return comma ? text.replace('.', ',') : text
}

export class SlalomPark {
  readonly rules = new Slalom(ARCH, PAIRS)
  best = 0
  #world: World
  #float: Afloat
  #pairs: Pair[]
  #arch: Raft
  #gate: Piece
  #arrow: Piece
  #swell = new Bounce(9, 0.16)
  #yaw = heading(ARCH.dx, ARCH.dz)
  #over = 0
  #shown = false

  constructor(world: World, stage: Stage, float: Afloat, moorings: Moorings) {
    this.#world = world
    this.#float = float
    this.#pairs = PAIRS.map((gate, k) => ({
      gate,
      pins: [-1, 1].map((side) => {
        const x = gate.x - gate.dz * gate.half * side
        const z = gate.z + gate.dx * gate.half * side
        return { line: moorings.add(toy('pin', `pin ${k} ${side}`, x, z, k + side), TOYS.pin.anchor, TOYS.pin.crown), piece: stage.take('pin') }
      }),
      tone: WAIT.clone(),
      goal: WAIT,
      hop: new Bounce(11, 0.14)
    }))
    const { parts, feel } = arch()
    this.#arch = new Raft(world.physics, parts, feel)
    this.#gate = stage.take('arch')
    this.#arrow = stage.take('arrow')
    const saved = readStore<{ slalom?: number }>('water')?.slalom
    this.best = typeof saved === 'number' && saved > 5 ? saved : 0
  }

  update(dt: number) {
    const { car, climate } = this.#world.engine.ctx
    const { x, z } = car.position
    const away = Math.hypot(ARCH.x - 40 - x, ARCH.z - z)
    const show = away < SIGHT
    if (show !== this.#shown) {
      this.#shown = show
      if (!show) this.#hide()
    }
    if (!show) return
    const near = Math.hypot(ARCH.x - x, ARCH.z - z)
    if (near < SOLID) this.#arch.moor(ARCH.x, ARCH.z, this.#yaw)
    else if (near > SOLID + 10) this.#arch.rest()
    this.#play(dt, x, z)
    this.#draw(dt, near, climate.night)
  }

  dispose() {
    if (this.rules.running) this.#world.ui.lap(null)
    this.#arch.dispose()
  }

  #hide() {
    if (this.rules.running) this.#end()
    this.#arch.rest()
    this.#gate.hide()
    this.#arrow.hide()
    for (const { pins } of this.#pairs) for (const { piece } of pins) piece.hide()
  }

  #end() {
    this.rules.stop()
    this.#world.ui.lap(null)
    this.#over = RESET
  }

  #play(dt: number, x: number, z: number) {
    const { rules } = this
    const world = this.#world
    const { events, car } = world.engine.ctx
    if (this.#over > 0) {
      this.#over -= dt
      if (this.#over <= 0 && !rules.running) for (const pair of this.#pairs) pair.goal = WAIT
    }
    if (world.paused) return
    const passing = this.#pairs[rules.next]
    const busy = !rules.running && (world.game.course?.running ?? false)
    const news = busy ? null : rules.step(x, z, dt, (car.afloat ?? false) && !world.vehicle.wrecked)
    const total = rules.total
    if (news === 'start') {
      this.#over = 0
      this.#swell.speed = 5
      for (const pair of this.#pairs) pair.goal = WAIT
      this.#pairs[0].goal = NEXT
      events.emit('gate', { passed: 0, total })
      events.emit('toast', { text: LABELS.slalom, detail: LABELS.slalomStart })
      world.game.cheer(P.set(x, 3.5, z), 'spark')
    }
    if (news === 'gate' || news === 'missed') {
      passing.goal = news === 'gate' ? DONE : MISSED
      passing.hop.speed = news === 'gate' ? 13 : -5
      const next = this.#pairs[rules.next]
      if (next) {
        next.goal = NEXT
        next.hop.speed = 7
      } else this.#swell.speed = 4
      if (news === 'gate') {
        events.emit('gate', { passed: rules.next, total })
        world.game.cheer(P.set(x, 3, z), 'spark')
      } else {
        world.audio.play('thump', { position: P.set(x, 1, z), volume: 0.7, rate: 0.8 })
        events.emit('toast', { text: LABELS.slalomMissed, detail: { en: `+${PENALTY} s`, pt: `+${PENALTY} s` } })
      }
    }
    if (news === 'finish') this.#finish()
    if (news === 'lost') this.#end()
    if (rules.running) world.ui.lap(rules.time + rules.missed * PENALTY, this.best || undefined)
  }

  #finish() {
    const world = this.#world
    const { seconds } = this.rules
    const record = !this.best || seconds < this.best
    if (record) {
      this.best = seconds
      writeStore('water', { slalom: seconds })
    }
    this.#over = RESET
    this.#swell.speed = 9
    for (const { hop } of this.#pairs) hop.speed = 9
    world.ui.lap(null)
    const { en, pt } = record ? LABELS.slalomBest : LABELS.slalomDone
    world.engine.ctx.events.emit('toast', { text: { en: `${clock(seconds, false)} s`, pt: `${clock(seconds, true)} s` }, detail: { en, pt } })
    world.audio.play(record ? 'lapBest' : 'lapFinish', { volume: 0.85 })
    world.game.cheer(P.set(ARCH.x, 5.4, ARCH.z), 'lap')
    world.progress?.confetti(P.set(ARCH.x, 4.5, ARCH.z), record ? 1 : 0.6)
  }

  #draw(dt: number, near: number, night: number) {
    const float = this.#float
    const { rules } = this
    const beat = Math.abs(Math.sin(float.time * 4.2))
    this.#pairs.forEach(({ pins, tone, goal, hop }, k) => {
      const next = rules.running && rules.next === k
      tone.lerp(goal, 1 - Math.exp(-dt * 10))
      hop.step(dt)
      const squash = hop.value * 0.055 + (next ? beat * 0.09 : 0)
      S.set(1 - squash * 0.55, 1 + squash, 1 - squash * 0.55)
      for (const { line, piece } of pins) {
        float.toy(line, TOYS.pin.sits, dt, BASE, S)
        BASE.elements[13] += Math.max(0, hop.value) * 0.32 + (next ? beat * 0.22 : 0)
        piece.tint(tone).glow(next ? 0.24 + beat * 0.32 : GLOW + night * 0.25)
        piece.put(BASE)
      }
    })
    const swell = this.#swell.step(dt) * 0.12
    float.raft(this.#arch, ARCH.x, ARCH.z, this.#yaw, 0.9, BASE, S.set(1 - swell * 0.4, 1 + swell, 1 - swell * 0.4))
    this.#gate.glow(GLOW + night * 0.2)
    this.#gate.put(BASE)
    const last = rules.running && rules.next >= rules.total
    const invite = !rules.running && this.#over <= 0 && near < INVITE && near > 9
    if (!rules.running && !invite) return this.#arrow.hide()
    const { x, z, dx, dz } = rules.running ? rules.goal : ARCH
    const slide = ((float.time * 0.9) % 1) * 1.1 - 0.55
    const high = (rules.running && !last ? 4.7 : 7.4) + Math.sin(float.time * 2.6) * 0.14 + float.level(x, z) * 0.7
    P.set(x + dx * slide, high, z + dz * slide)
    BASE.compose(P, aimed(P, heading(dx, dz), this.#world.engine.ctx.camera.position, Q), S.setScalar(1.2 * Math.min(1, (0.55 - Math.abs(slide)) * 6 + 0.25)))
    this.#arrow.tint(NEXT).glow(0.25 + night * 0.4)
    this.#arrow.put(BASE)
  }
}
