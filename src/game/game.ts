import * as THREE from 'three/webgpu'
import type { PointData } from '../biomes/data'
import type { Ctx } from '../core/context'
import type { Input } from '../input/input'
import type { Physics } from '../physics/world'
import type { Frame, Portfolio, Text } from '../types'
import type { MapPoint, Ui } from '../ui/ui'
import { Balls } from './ball'
import { Course } from './course'
import { crossing, type Gate, type Spot3 } from './gate'
import { Guide } from './guide'
import { Jump } from './jump'
import { Portals } from './portals'
import { Rings } from './rings'
import { loadProgress, saveProgress } from './save'
import { Sparks } from './sparks'

export type RegionPoint = PointData & { region: string }
export type Cheer = (at: THREE.Vector3, kind: 'spark' | 'goal' | 'lap') => void

export interface GameOptions {
  ctx: Ctx
  ui: Ui
  input: Input
  physics: Physics
  portfolio: Portfolio
  points: (name: string) => RegionPoint[]
}

const LANE = 9
const HOLD = 0.14
const TOO_FAST = 15
const RETURN = 3.4
const says = {
  go: { en: 'GO.', pt: 'VALENDO.' },
  gates: (n: number): Text => ({ en: `${n} gates around the island`, pt: `${n} portais em volta da ilha` }),
  off: { en: 'LAP OFF.', pt: 'VOLTA CANCELADA.' },
  again: { en: 'cross the arch to try again', pt: 'cruze o arco para tentar de novo' }
}

const gateOf = (point: RegionPoint): Gate => ({ at: { x: point.at[0], y: point.at[1], z: point.at[2] }, yaw: point.yaw, width: (point.width as number | undefined) ?? LANE, height: (point.height as number | undefined) ?? 6 })

export class Game {
  readonly group = new THREE.Group()
  readonly guide: Guide
  readonly sparks: Sparks
  readonly course: Course | null
  cheer: Cheer = () => {}
  #options: GameOptions
  #progress = loadProgress()
  #rings: Rings
  #portals = new Portals()
  #balls: Balls | null = null
  #goals: Gate[]
  #track: Spot3[] = []
  #away: number[] = []
  #jump = new Jump()
  #started = false
  #near = -1
  #held = 0
  #shown = -1
  #spot = new THREE.Vector3()

  constructor(options: GameOptions) {
    this.#options = options
    const { ctx, ui, input, physics, portfolio, points } = options
    this.group.name = 'game'
    this.guide = new Guide(points('panel'), portfolio)
    this.sparks = new Sparks(ctx, points('spark').map(({ at, region }) => ({ id: `${region} ${Math.round(at[0])} ${Math.round(at[2])}`, x: at[0], y: at[1], z: at[2] })), this.#progress.sparks)
    this.#rings = this.#drawRings()
    const start = points('start')[0]
    const gates = points('ring').sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0)).map(gateOf)
    this.course = start && gates.length ? new Course({ ...gateOf(start), width: Number(start.width ?? 11) }, gates) : null
    this.#goals = points('goal').map((point) => ({ ...gateOf(point), width: Number(point.width ?? 7.3), height: Number(point.height ?? 2.44) }))
    const balls = points('ball').map(({ at, radius }) => ({ x: at[0], y: at[1], z: at[2], radius: radius ?? 0.9 }))
    if (balls.length) {
      this.#balls = new Balls(physics, balls)
      this.#track = balls.map(({ x, y, z }) => ({ x, y, z }))
      this.#away = balls.map(() => 0)
      this.group.add(this.#balls.mesh)
    }
    this.group.add(this.sparks.group, this.#rings.mesh, this.#portals.mesh)
    if (this.sparks.spots.length) ui.counter(this.sparks.taken.size, this.sparks.spots.length)
    ctx.events.on('start', () => (this.#started = true))
    ctx.events.on('travel', () => this.#jump.cancel())
    ctx.events.on('respawn', () => this.#jump.cancel())
    ctx.events.on('erase', () => this.#forget())
    input.on('interact', () => this.#open())
  }

  get landmarks(): MapPoint[] {
    return this.guide.landmarks
  }

  setPortfolio(portfolio: Portfolio) {
    this.guide.setPortfolio(portfolio)
    this.group.remove(this.#rings.mesh)
    this.#rings.mesh.geometry.dispose()
    this.#rings = this.#drawRings()
    this.group.add(this.#rings.mesh)
    this.#near = this.#shown = -1
    this.#options.ui.prompt(null)
  }

  #forget() {
    const { ui } = this.#options
    this.#progress = { sparks: [], best: 0, goals: 0, leap: 0 }
    saveProgress(this.#progress)
    this.sparks.forget()
    if (this.sparks.spots.length) ui.counter(0, this.sparks.spots.length)
    this.course?.stop()
    ui.lap(null, 0)
  }

  #drawRings() {
    const { ground } = this.#options.ctx
    return new Rings(
      this.guide.places.map(({ x, y, z, request }) => {
        const flat = Math.abs(ground.height(x, z) - y) > 0.35
        return { x, y, z, radius: 1.35, tilt: flat ? new THREE.Vector3(0, 1, 0) : ground.normal(x, z).clone().normalize(), purple: request.kind === 'project' || request.kind === 'projects' }
      })
    )
  }

  #open() {
    const place = this.guide.places[this.#shown]
    if (place) this.#options.ctx.events.emit('panel', { request: place.request })
  }

  #prompt(dt: number) {
    const { ctx, ui } = this.#options
    const { position, speed } = ctx.car
    const near = this.#started && Math.abs(speed) < TOO_FAST ? this.guide.nearest(position.x, position.y, position.z) : -1
    this.#held = near === this.#near ? this.#held + dt : 0
    this.#near = near
    if (near !== this.#shown && (this.#held >= HOLD || near < 0)) {
      this.#shown = near
      this.#rings.active = near
      ui.prompt(near < 0 ? null : this.guide.places[near].prompt)
    }
    this.#rings.update(dt)
  }

  #collect() {
    const { ctx } = this.#options
    const { position } = ctx.car
    const spot = this.sparks.reach(position.x, position.y, position.z)
    if (!spot) return
    this.sparks.take(spot)
    this.#progress.sparks = [...this.sparks.taken]
    saveProgress(this.#progress)
    ctx.events.emit('collect', { id: spot.id, found: this.sparks.taken.size, total: this.sparks.spots.length })
    this.cheer(this.#spot.set(spot.x, spot.y + 1.2, spot.z), 'spark')
  }

  #race(dt: number) {
    const { course } = this
    if (!course) return
    const { ctx, ui } = this.#options
    const { events, car } = ctx
    const news = course.update(dt, car.position)
    if (news === 'start') {
      events.emit('gate', { passed: 0, total: course.gates.length })
      events.emit('toast', { text: says.go, detail: says.gates(course.gates.length) })
    }
    if (news === 'gate') {
      events.emit('gate', { passed: course.passed, total: course.gates.length })
      this.cheer(this.#spot.copy(car.position).setY(car.position.y + 2), 'spark')
    }
    if (news === 'finish') {
      const { best } = this.#progress
      this.#progress.best = best > 0 ? Math.min(best, course.seconds) : course.seconds
      saveProgress(this.#progress)
      events.emit('lap', { seconds: course.seconds, best: this.#progress.best })
      this.cheer(this.#spot.set(course.start.at.x, course.start.at.y + 5, course.start.at.z), 'lap')
    }
    if (news === 'lost') {
      ui.lap(null)
      events.emit('toast', { text: says.off, detail: says.again })
    }
    if (course.running) ui.lap(course.seconds, this.#progress.best || undefined)
    this.#portals.show(course.running ? course.next : null, course.after, dt)
  }

  #football(dt: number) {
    const balls = this.#balls
    if (!balls) return
    const { physics, ctx } = this.#options
    balls.update()
    balls.ids.forEach((id, i) => {
      if (this.#away[i] > 0) {
        this.#away[i] -= dt
        if (this.#away[i] <= 0) {
          balls.reset(i)
          physics.positionOf(id, this.#spot)
          this.#track[i] = { x: this.#spot.x, y: this.#spot.y, z: this.#spot.z }
        }
        return
      }
      const before = this.#track[i]
      if (!physics.positionOf(id, this.#spot)) return
      const now = this.#spot
      for (const goal of this.#goals) {
        if (crossing(goal, before, now) !== -1) continue
        this.#away[i] = RETURN
        this.#progress.goals++
        saveProgress(this.#progress)
        ctx.events.emit('goal', { count: this.#progress.goals })
        this.cheer(now, 'goal')
        break
      }
      before.x = now.x
      before.y = now.y
      before.z = now.z
    })
  }

  #leap(dt: number) {
    const { ctx } = this.#options
    const { airborne, position, submerged } = ctx.car
    const leap = this.#jump.update(dt, airborne && submerged < 0.1, position)
    if (!leap) return
    const record = leap.meters > this.#progress.leap
    if (record) {
      this.#progress.leap = leap.meters
      saveProgress(this.#progress)
    }
    ctx.events.emit('jump', { ...leap, record })
  }

  update(frame: Frame) {
    this.#prompt(frame.dt)
    if (!this.#started) return
    this.#collect()
    this.#race(frame.dt)
    this.#football(frame.dt)
    this.#leap(frame.dt)
  }
}
