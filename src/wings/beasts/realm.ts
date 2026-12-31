import type { Ctx } from '../../core/context.ts'
import type { Fleet } from '../../hunt/pact.ts'
import { peakHeight } from '../../lair/bulk.ts'
import type { Stage } from '../draw/stage.ts'
import { damp, ease } from '../math.ts'
import { Crown } from './crown.ts'
import type { Field } from './field.ts'
import type { Rover } from './flyer.ts'
import { Lanes } from './lanes.ts'
import { Traffic, type Mover } from './traffic.ts'

export interface Mist {
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait?: number): void
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait?: number): void
  spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait?: number, fall?: number): void
  dust(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait?: number): void
  ash(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait?: number, hot?: boolean): void
  soot(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, wait?: number): void
  ring(x: number, y: number, z: number, from: number, to: number, life: number, wait?: number): void
  crown(x: number, y: number, z: number, radius: number, height: number, life: number, wait?: number): void
  burst(x: number, y: number, z: number, power: number, vx?: number, vz?: number): void
}

export interface Joined {
  physics: any
  rig: { kick(force: number): void; heed?(at: { x: number; y: number; z: number }): void; survey?(at: { x: number; y: number; z: number }, high: number, aside: number, dt: number, facing?: boolean): void }
  audio: { play(name: any, options?: any): unknown; learn?(sheet: { file: string; mark: number; clips: Record<string, number[][]> }): void }
  ui: { settings: { reduced: boolean } }
}

export type Kind = 'cub' | 'brasa' | 'breu' | 'ilheu' | 'marulho' | 'fossa' | 'lume' | 'nimbo' | 'pedregulho'
export interface Tale {
  kin: Kind
  act: string
  position: { x: number; y: number; z: number }
}

const STORMS = ['storm', 'blizzard', 'tornado']
const spot = { x: 0, y: 0, z: 0 }
const BEYOND = 900
const COARSE = 6
const HULLS = 6
const notice = { x: 0, y: 0, z: 0 }
const goal = { x: 0, y: 0, z: 0 }

export class Realm {
  readonly ctx: Ctx
  readonly stage: Stage
  readonly mist: Mist
  readonly field: Field
  readonly lanes: Lanes
  readonly rovers: Rover[] = []
  family: readonly Rover[] = []
  joined: Joined | null = null
  fleet: Fleet | null = null
  time = 0
  storm = 0
  view = 0
  aboard = false
  rushed = false
  raid = false
  readonly #hulls = Array.from({ length: HULLS }, () => this.rover(0))
  #raging = false
  #train: Traffic | null = null
  #crown: Crown | null = null
  #off: () => void

  constructor(ctx: Ctx, stage: Stage, mist: Mist, field: Field, roads: Record<string, { points: number[][]; width: number }>) {
    this.lanes = new Lanes(roads, field.rest)
    this.ctx = ctx
    this.stage = stage
    this.mist = mist
    this.field = field
    field.tower = peakHeight
    this.#off = ctx.events.on('happening', ({ id, state }) => {
      if (STORMS.includes(id)) this.#raging = state === 'start'
    })
  }

  get calm() {
    return this.joined?.ui.settings.reduced ?? false
  }

  get deep() {
    const { position } = this.ctx.car
    return position.z < -430 || position.x < -500
  }

  get train() {
    if (this.#train) return this.#train
    const packs = (this.joined as any)?.regions?.data as Map<string, { movers?: Mover[] }> | undefined
    const movers = packs?.get('natal')?.movers
    if (movers) this.#train = new Traffic(movers, ({ name }) => name === 'trem')
    return this.#train
  }

  get crown() {
    if (this.#crown) return this.#crown
    const giant = (this.joined as any)?.sanctuary?.giant
    if (giant?.root && giant.blades) this.#crown = new Crown(giant)
    return this.#crown
  }

  get dark() {
    const { climate, car } = this.ctx
    const night = (climate.weights.natal ?? 0) * ease(0.45, 0.7, climate.night)
    const sea = this.deep && (car.afloat || Math.hypot(car.position.x, car.position.z) > 405) ? 1 : 0
    return Math.max(night, ease(0.4, 0.8, this.storm), sea)
  }

  get wild() {
    const { car } = this.ctx
    const out = Math.hypot(car.position.x, car.position.z)
    return car.afloat || out > 405
  }

  rover(r: number): Rover {
    const own = { x: 0, y: -1e4, z: 0, r }
    this.rovers.push(own)
    return own
  }

  update(dt: number, time: number) {
    this.time = time
    this.storm += ((this.#raging ? 1 : 0) - this.storm) * damp(0.5, dt)
    const e = this.ctx.camera.matrixWorld.elements
    this.view = Math.atan2(e[8], e[10])
    this.#sail()
  }

  #sail() {
    const ships = this.fleet?.quarries
    this.#hulls.forEach((hull, i) => {
      const ship = ships?.[i]
      hull.r = ship ? ship.radius * 0.6 + ship.mast * 0.42 : 0
      hull.x = ship?.x ?? 0
      hull.y = ship ? ship.y + ship.mast * 0.4 : -1e4
      hull.z = ship?.z ?? 0
    })
  }

  hidden(x: number, y: number, z: number, r: number) {
    return !this.stage.sight.sees(x, y, z, r)
  }

  away(x: number, y: number, z: number) {
    const { position } = this.ctx.camera
    return Math.hypot(x - position.x, y - position.y, z - position.z)
  }

  views(x: number, y: number, z: number, slack = 4) {
    const { position: eye } = this.ctx.camera
    const physics = this.joined?.physics
    if (!physics?.clearance) return this.field.open(eye.x, eye.y, eye.z, x, y, z)
    goal.x = x
    goal.y = y
    goal.z = z
    const long = this.away(x, y, z)
    return physics.clearance(eye, goal, 'camera') * long > long - slack
  }

  clear(x: number, y: number, z: number) {
    const { position: eye } = this.ctx.camera
    const dx = x - eye.x
    const dy = y - eye.y
    const dz = z - eye.z
    const long = Math.hypot(dx, dy, dz) || 1
    const reach = dy < 0 ? Math.min(BEYOND, ((y - 1) * long) / -dy) : BEYOND
    if (reach < COARSE * 6) return true
    const k = reach / long
    return this.field.open(x, y, z, x + dx * k, y + dy * k, z + dz * k, COARSE)
  }

  tell(kin: Kind, act: string, x: number, y: number, z: number) {
    ;(this.ctx.events as unknown as { emit(name: string, tale: Tale): void }).emit('dragon', { kin, act, position: { x, y, z } })
  }

  heed(x: number, y: number, z: number) {
    if (this.rushed) return
    notice.x = x
    notice.y = y
    notice.z = z
    this.joined?.rig.heed?.(notice)
  }

  sound(name: string, x: number, y: number, z: number, volume: number, rate = 1, near = 12, tone?: number) {
    const audio = this.joined?.audio
    if (!audio) return
    spot.x = x
    spot.y = y
    spot.z = z
    audio.play(name, { position: spot, volume, rate, near, tone })
  }

  dispose() {
    this.#off()
  }
}
