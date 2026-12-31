import type { Group } from 'three/webgpu'
import type { Ctx } from '../../core/context.ts'
import { Sight } from '../../core/sight.ts'
import { Board, LOOKS_AT, PLACE_AT, SPIN_AT, TONES_AT } from '../../life/draw/board.ts'
import { Flock } from '../../life/draw/flock.ts'
import { openZoo, type Beast, type Run, type Zoo } from '../../life/draw/zoo.ts'
import { Puppet } from '../../life/skin/puppet.ts'
import { Rig } from '../../life/skin/rig.ts'
import type { Tier } from '../../types.ts'
import { clamp } from '../../wings/math.ts'
import { span } from '../ways.ts'
import { PROPS, dye, type Coat, type Prop } from './tones.ts'

const ROWS: Record<Tier, number> = { low: 72, medium: 92, high: 112, ultra: 128 }
const FINE: Record<Tier, number> = { low: 0.45, medium: 0.75, high: 1, ultra: 1.5 }
const SHADE: Record<Tier, number> = { low: 0, medium: 30, high: 46, ultra: 70 }
const REACH: Record<Prop, number> = { post: 230, judge: 250, owlet: 150, broom: 420, cape: 260, hat: 420, picnic: 170, wares: 190, cat: 70, books: 150, quilt: 190, glass: 60, mug: 60, camp: 170, letter: 210 }
const STEPS: Record<Prop, readonly [number, number, number]> = {
  post: [9, 26, 62],
  judge: [11, 32, 74],
  owlet: [7, 18, 44],
  broom: [10, 30, 90],
  cape: [10, 1e4, 1e4],
  hat: [10, 30, 90],
  picnic: [13, 26, 60],
  wares: [15, 28, 70],
  cat: [9, 18, 40],
  books: [12, 24, 60],
  quilt: [14, 30, 80],
  glass: [6, 12, 30],
  mug: [6, 12, 30],
  camp: [12, 26, 60],
  letter: [17, 40, 90]
}
const WIDE: Partial<Record<Prop, number>> = { broom: 6, picnic: 0.7, books: 0.4, letter: 2.6 }
const REST = 24
const NOTHING = -1e5
const EMPTY: Run = [0, 0]

interface Cast extends Beast {
  puppet: Puppet
  girth: number
  body: Run[]
  crown: Run[]
  plain: Run[]
}

export type Pose = (puppet: Puppet) => void
export type Touch = (data: Float32Array, start: number) => void

export class Part {
  readonly prop: Prop
  readonly tones: Float32Array
  row = -1
  seen = -99
  level = 1
  crown = false
  plain = false
  live = false
  still = false
  away = 0

  constructor(prop: Prop, coat: Coat) {
    this.prop = prop
    this.tones = dye(coat)
  }
}

export class Stage {
  readonly board: Board
  readonly flock: Flock
  readonly zoo: Zoo<string>
  readonly sight = new Sight()
  readonly casts = new Map<Prop, Cast>()
  drawn = 0
  shaded = false
  #ctx: Ctx
  #tick = 0
  #zoom = 1
  #held = new Set<Part>()
  #shadows: boolean

  static async open(ctx: Ctx, parent: Group) {
    return new Stage(ctx, await openZoo<string>(ctx.assets, 'flock', 'skies'), parent)
  }

  constructor(ctx: Ctx, zoo: Zoo<string>, parent: Group) {
    const { tier } = ctx.quality
    this.#ctx = ctx
    this.zoo = zoo
    this.board = new Board(ROWS[tier])
    this.#shadows = SHADE[tier] > 0
    this.flock = new Flock(zoo, this.board, parent, this.#shadows, 2560)
    this.flock.mesh.name = 'skies'
    const { species } = zoo.meta
    for (const prop of PROPS) {
      const beast = species[prop]
      if (!beast) continue
      const { box, parts } = beast
      const small = species[`${prop}2`]?.parts ?? { body: [parts.body[1], parts.body[1]], crown: [parts.crown[1], parts.crown[1]], plain: [parts.plain[1], parts.plain[1]] }
      this.casts.set(prop, {
        ...beast,
        puppet: new Puppet(new Rig(prop, beast)),
        girth: span(Math.max(-box[0], box[3]), Math.max(-box[1], box[4]), Math.max(-box[2], box[5])),
        body: [...parts.body, ...small.body],
        crown: [...parts.crown, ...small.crown],
        plain: [...parts.plain, ...small.plain]
      })
    }
  }

  bones<T extends string>(prop: Prop, names: readonly T[]) {
    const { rig } = this.casts.get(prop)!.puppet
    return Object.fromEntries(names.map((name) => [name, rig.index(name)])) as Record<T, number>
  }

  warm() {
    this.flock.begin()
    this.flock.push(0, this.casts.get('post')!.body[3])
    this.flock.end()
    this.flock.mesh.castShadow = this.#shadows
  }

  begin() {
    const { camera } = this.#ctx
    this.#tick++
    this.#zoom = Math.tan((camera.fov * Math.PI) / 360) / 0.4142
    this.sight.aim(camera)
    this.shaded = false
    this.drawn = 0
    this.flock.begin()
  }

  #level(part: Part, away: number) {
    const steps = STEPS[part.prop]
    const far = (away * this.#zoom) / FINE[this.#ctx.quality.tier]
    let level = 0
    while (level < 3 && far > steps[level] * (part.level > level ? 0.94 : 1.06)) level++
    return (part.level = level)
  }

  draw(part: Part, x: number, y: number, z: number, size: number, spin: ArrayLike<number>, pose: Pose, touch: Touch | null = null) {
    const cast = this.casts.get(part.prop)!
    const { position } = this.#ctx.camera
    const { tier } = this.#ctx.quality
    const away = span(x - position.x, y - position.y, z - position.z)
    const reach = REACH[part.prop]
    const fade = clamp((reach - away) / (reach * 0.08), 0, 1)
    const shade = away < SHADE[tier]
    part.away = away
    if (fade <= 0 || !this.sight.sees(x, y, z, cast.girth * size + (WIDE[part.prop] ?? 0) + (shade ? 7 : 0.4))) return null
    const fresh = part.row < 0 || this.#tick - part.seen > 1
    if (part.row < 0) {
      part.row = this.board.take(part.tones)
      if (part.row < 0) return null
      this.#held.add(part)
    }
    part.seen = this.#tick
    this.drawn++
    if (shade) this.shaded = true
    const level = this.#level(part, away)
    this.#push(part, cast, level)
    const { puppet } = cast
    const seem = away * this.#zoom
    const nap = part.still ? (seem > 80 ? 5 : seem > 34 ? 3 : 1) : seem > 130 ? 3 : seem > 60 ? 2 : 1
    const dull = !fresh && (this.#tick + part.row) % nap !== 0
    if (dull && part.still) return puppet
    const { data } = this.board
    const start = this.board.start(part.row)
    if (!dull) {
      if (part.live) data.set(part.tones, start + TONES_AT * 4)
      const { q } = puppet
      for (let i = 0; i < q.length; i++) q[i] = (i & 3) === 3 ? 1 : 0
      puppet.size.fill(1)
      pose(puppet)
      puppet.solve(data, start)
      if (touch) touch(data, start)
    }
    let at = start + PLACE_AT * 4
    data[at] = x
    data[at + 1] = y
    data[at + 2] = z
    data[at + 3] = size * fade
    at = start + SPIN_AT * 4
    for (let i = 0; i < 4; i++) data[at + i] = spin[i]
    at = start + LOOKS_AT * 4
    data[at] = 0
    data[at + 1] = NOTHING
    data[at + 2] = 0
    data[at + 3] = shade ? 1 : 0
    return puppet
  }

  #push(part: Part, cast: Cast, level: number) {
    this.flock.push(part.row, cast.body[level] ?? EMPTY)
    if (part.crown) this.flock.push(part.row, cast.crown[level] ?? EMPTY)
    if (part.plain) this.flock.push(part.row, cast.plain[level] ?? EMPTY)
  }

  end() {
    if (this.#tick % REST === 0) {
      for (const part of this.#held) {
        if (this.#tick - part.seen < REST) continue
        this.board.release(part.row)
        part.row = -1
        this.#held.delete(part)
      }
    }
    this.flock.end()
    this.flock.mesh.castShadow = this.#shadows && this.shaded
    if (this.flock.chunks) this.board.flush()
  }

  dispose() {
    this.flock.dispose()
    this.board.dispose()
  }
}
