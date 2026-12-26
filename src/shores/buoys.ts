import { Color, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import type { Flow } from '../physics/water'
import type { Frame } from '../types'
import type { World } from '../world/world'
import { aimed, Bounce, GLOW, type Afloat } from './float'
import type { Piece, Stage } from './gear'
import { LABELS } from './labels'
import { EDGE, adrift, withRing } from './rules/current'
import { aims, nearest, type Door, type Way } from './rules/doors'
import type { Line, Moorings } from './rules/moorings'
import { MARKS, SIGNS } from './rules/spots'
import { TOYS, toy } from './rules/toys'

export const SIGN_VIEWS = 4
export const MARK_VIEWS = 3
const SIGN_SIGHT = 250
const MARK_SIGHT = 230
const LOOK = 0.35
const HIGH = 3.95
const LONG = 1.2
const TOLD = EDGE + 18
const FORGET = EDGE - 25
const DECK = 7
const SHALLOW = -0.8
const UP = new Vector3(0, 1, 0)
const BASE = new Matrix4()
const PART = new Matrix4()
const P = new Vector3()
const Q = new Quaternion()
const R = new Quaternion()
const S = new Vector3()
const TOP = new Vector3()

interface Post {
  line: Line
  way: Way | null
  color: Color
  yaw: number
  whirl: Bounce
  away: number
}

interface Mark {
  line: Line
  away: number
}

const ease = (t: number) => (t < 0.3 ? 1 - (1 - t / 0.3) ** 3 : 1 - ((t - 0.3) / 0.7) ** 2 * (3 - 2 * ((t - 0.3) / 0.7)))

export class Buoys {
  readonly posts: Post[]
  readonly marks: Mark[]
  lost: Door | null = null
  #world: World
  #float: Afloat
  #doors: readonly Door[]
  #signs: Piece[]
  #arrows: Piece[]
  #plates: Piece[]
  #seen: Post[] = []
  #hopping: Mark[] = []
  #wait = 0
  #told = false
  #flow: Flow | null = null
  #inner: Flow | null = null

  constructor(world: World, stage: Stage, float: Afloat, moorings: Moorings, doors: readonly Door[]) {
    this.#world = world
    this.#float = float
    this.#doors = doors
    const { ground } = world.engine
    const ways = aims(SIGNS, doors, (x, z) => ground.height(x, z))
    this.posts = SIGNS.map(([x, z], i) => {
      const way = ways[i]
      const yaw = way ? Math.atan2(-way.dx, -way.dz) : 0
      return { line: moorings.add(toy('sign', `sign ${i}`, x, z, yaw), TOYS.sign.anchor, TOYS.sign.crown), way, yaw, color: new Color(way?.door.color ?? '#ffffff'), whirl: new Bounce(2.4, 0.2), away: Infinity }
    })
    this.marks = MARKS.map(([x, z], i) => ({ line: moorings.add(toy('marker', `mark ${i}`, x, z, Math.atan2(x, z)), TOYS.marker.anchor, TOYS.marker.crown), away: Infinity }))
    this.#signs = Array.from({ length: SIGN_VIEWS }, () => stage.take('sign'))
    this.#arrows = Array.from({ length: SIGN_VIEWS }, () => stage.take('arrow'))
    this.#plates = Array.from({ length: MARK_VIEWS }, () => stage.take('marker'))
  }

  update({ dt }: Frame) {
    const { engine, physics } = this.#world
    const { car, climate } = engine.ctx
    const { x, z } = car.position
    if (physics.water.flow !== this.#flow) {
      this.#inner = physics.water.flow
      physics.water.flow = this.#flow = withRing(this.#inner)
    }
    this.#wait -= dt
    if (this.#wait <= 0) this.#survey(x, z)
    this.#warn(adrift(x, z))
    const night = climate.night
    for (let i = 0; i < SIGN_VIEWS; i++) this.#sign(i, dt, night)
    for (let i = 0; i < MARK_VIEWS; i++) this.#mark(i, dt, night)
  }

  dispose() {
    const { water } = this.#world.physics
    if (water.flow === this.#flow) water.flow = this.#inner
  }

  #survey(x: number, z: number) {
    this.#wait = LOOK
    const { ground, ctx } = this.#world.engine
    const look = (list: { line: Line; away: number }[], sight: number, most: number, out: { line: Line; away: number }[]) => {
      out.length = 0
      for (const item of list) {
        item.away = Math.hypot(item.line.x - x, item.line.z - z)
        if (item.away > sight) continue
        let at = out.length
        while (at > 0 && out[at - 1].away > item.away) at--
        if (at >= most) continue
        out.splice(at, 0, item)
        if (out.length > most) out.length = most
      }
    }
    look(this.posts, SIGN_SIGHT, SIGN_VIEWS, this.#seen)
    look(this.marks, MARK_SIGHT, MARK_VIEWS, this.#hopping)
    const { afloat, position, submerged } = ctx.car
    const sailing = afloat || submerged > 0.02 || (this.lost !== null && position.y < DECK)
    this.lost = sailing && ground.water(x, z) === 0 && ground.height(x, z) < SHALLOW ? nearest(x, z, this.#doors) : null
  }

  #warn(far: number) {
    if (far < FORGET) this.#told = false
    if (this.#told || far < TOLD || !this.lost) return
    this.#told = true
    this.#world.engine.ctx.events.emit('toast', { text: LABELS.current, detail: LABELS.currentHint })
  }

  #sign(i: number, dt: number, night: number) {
    const post = this.#seen[i]
    const sign = this.#signs[i]
    const arrow = this.#arrows[i]
    if (!post) {
      sign.hide()
      arrow.hide()
      return
    }
    const { line, whirl, color } = post
    const float = this.#float
    if (line.jolt > 1.6) {
      whirl.speed += (line.index % 2 ? 1 : -1) * Math.min(26, 8 + line.jolt * 2.2)
      this.#world.audio.play('plastic', { position: P.set(line.x, 1.5, line.z), volume: 0.5, rate: 1.5 })
    }
    line.jolt = 0
    whirl.step(dt)
    float.toy(line, TOYS.sign.sits, dt, BASE)
    sign.tint(color).glow(GLOW * 0.7 + night * 0.12)
    sign.put(BASE)
    const beat = (float.time * 0.85 + line.index * 0.37) % 1
    const push = ease(beat)
    const pull = beat < 0.3 ? Math.sin((beat / 0.3) * Math.PI) * 0.16 : Math.sin(((beat - 0.3) / 0.7) * Math.PI) * -0.07
    BASE.decompose(P, Q, S)
    TOP.set(0, 1, 0).applyQuaternion(Q)
    R.setFromUnitVectors(UP, TOP)
    P.addScaledVector(TOP, HIGH + Math.sin(float.time * 2.1 + line.index) * 0.08)
    R.multiply(aimed(P, post.yaw + whirl.value, this.#world.engine.ctx.camera.position, Q))
    PART.compose(P, R, S.set(LONG * (1 - pull * 0.5), LONG * (1 - pull * 0.5), LONG * (1 + pull)))
    BASE.makeTranslation(0, 0, 0.3 - push * 0.75)
    PART.multiply(BASE)
    arrow.tint(color).glow(0.22 + night * 0.45)
    arrow.put(PART)
  }

  #mark(i: number, dt: number, night: number) {
    const mark = this.#hopping[i]
    const plate = this.#plates[i]
    if (!mark) {
      plate.hide()
      return
    }
    const { line } = mark
    line.jolt = 0
    const close = Math.max(0, 1 - Math.max(0, mark.away - 30) / 60)
    const beat = (this.#float.time * 1.35 + i * 0.31) % 1
    const jump = Math.sin(Math.min(1, beat / 0.62) * Math.PI) * close
    const flat = beat > 0.62 ? Math.sin(((beat - 0.62) / 0.38) * Math.PI) * close * 0.16 : -jump * 0.07
    this.#float.toy(line, TOYS.marker.sits, dt, BASE, S.set(1 + flat * 0.6, 1 - flat, 1 + flat * 0.6))
    BASE.elements[13] += jump * 0.85
    plate.glow(GLOW * 0.7 + night * 0.3)
    plate.put(BASE)
  }
}
