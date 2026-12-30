import * as THREE from 'three/webgpu'
import line from '@shared/course.json'
import type { PointData } from '../biomes/data'
import type { Ctx } from '../core/context'
import { tempo } from '../core/tempo'
import type { Input } from '../input/input'
import type { Physics } from '../physics/world'
import type { Frame, Portfolio, Text } from '../types'
import { clock } from '../ui/amounts'
import type { MapPoint, Ui } from '../ui/ui'
import { Alley } from './alley'
import { Balls } from './ball'
import { Compass } from './compass'
import { Course } from './course'
import { crossing, type Gate, type Spot3 } from './gate'
import { carousel } from '../portfolio/carousel'
import { Guide } from './guide'
import { Jump } from './jump'
import { flat } from './keeper'
import { Lead } from './lead'
import { Pointers } from './pointers'
import { Portals } from './portals'
import { Rings } from './rings'
import { loadProgress, saveProgress } from './save'
import { Shot } from './shot'
import { Sparks } from './sparks'

export type RegionPoint = PointData & { region: string }
export type Cheer = (at: THREE.Vector3, kind: 'spark' | 'goal' | 'lap' | 'pop') => void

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
const INVITE = 3.1
const PLAYING = 60
const CLOSE = 5
const ARCH = 80
const PITCH = 70
const LANES = 45
const PINS = 10
const says = {
  go: { en: 'GO.', pt: 'VALENDO.' },
  gates: (n: number): Text => ({ en: `${n} gates around the island`, pt: `${n} portais em volta da ilha` }),
  home: { en: 'FINISH.', pt: 'CHEGADA.' },
  first: (own: number): Text => ({ en: `${clock(own, 'en')}, your first lap`, pt: `${clock(own, 'pt')}, sua primeira volta` }),
  record: (own: number): Text => ({ en: `${clock(own, 'en')}, your best lap`, pt: `${clock(own, 'pt')}, sua melhor volta` }),
  time: (own: number, best: number): Text => ({ en: `${clock(own, 'en')}, the best is ${clock(best, 'en')}`, pt: `${clock(own, 'pt')}, a melhor é ${clock(best, 'pt')}` }),
  off: { en: 'LAP CANCELED.', pt: 'VOLTA CANCELADA.' },
  again: { en: 'cross the arch to try again', pt: 'cruze o arco para tentar de novo' }
}

const gateOf = (point: RegionPoint): Gate => ({ at: { x: point.at[0], y: point.at[1], z: point.at[2] }, yaw: point.yaw, width: (point.width as number | undefined) ?? LANE, height: (point.height as number | undefined) ?? 6 })

export class Game {
  readonly group = new THREE.Group()
  readonly guide: Guide
  readonly sparks: Sparks
  readonly course: Course | null
  readonly alley: Alley | null
  cheer: Cheer = () => {}
  #options: GameOptions
  #progress = loadProgress()
  #rings: Rings
  #portals = new Portals()
  #compass = new Compass()
  #lead = new Lead(line.legs)
  #pointers: Pointers
  #balls: Balls | null = null
  #goals: Gate[]
  #track: Spot3[] = []
  #away: number[] = []
  #shots: Shot[] = []
  #jump = new Jump()
  #started = false
  #near = -1
  #held = 0
  #shown = -1
  #turn = 0
  #invite = INVITE
  #spot = new THREE.Vector3()
  #party = new THREE.Vector3()

  constructor(options: GameOptions) {
    this.#options = options
    const { ctx, ui, input, physics, portfolio, points } = options
    this.group.name = 'game'
    this.guide = new Guide(points('panel'), portfolio)
    this.sparks = new Sparks(ctx, points('spark').map(({ at, region }) => ({ id: `${region} ${Math.round(at[0])} ${Math.round(at[2])}`, x: at[0], y: at[1], z: at[2] })), this.#progress.sparks)
    this.#rings = new Rings(points('panel').length)
    this.#rings.lay(this.#seats())
    const start = points('start')[0]
    const gates = points('ring').sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0)).map(gateOf)
    this.course = start && gates.length ? new Course({ ...gateOf(start), width: Number(start.width ?? 11) }, gates) : null
    this.#portals.bare = this.course?.start ?? null
    this.#goals = points('goal').map((point) => ({ ...gateOf(point), width: Number(point.width ?? 7.3), height: Number(point.height ?? 2.44) }))
    const balls = points('ball').map(({ at, radius }) => ({ x: at[0], y: at[1], z: at[2], radius: radius ?? 0.9 }))
    if (balls.length) {
      this.#balls = new Balls(physics, balls)
      this.#track = balls.map(({ x, y, z }) => ({ x, y, z }))
      this.#away = balls.map(() => 0)
      this.#shots = balls.map(() => new Shot())
      this.group.add(this.#balls.mesh)
    }
    const pins = points('pins')[0]
    this.alley = pins
      ? new Alley(
          {
            physics,
            told: (down, again, at) => this.#bowled(down, again, at),
            poof: (at) => this.cheer(this.#party.set(at.x, at.y, at.z), 'pop')
          },
          pins.region,
          { x: pins.at[0], y: pins.at[1], z: pins.at[2] }
        )
      : null
    this.#pointers = new Pointers(balls.length + this.#goals.length + 4)
    this.group.add(this.sparks.group, this.#rings.mesh, this.#portals.mesh, this.#pointers.mesh, this.#compass.mesh)
    if (this.sparks.spots.length) ui.counter(this.sparks.taken.size, this.sparks.spots.length)
    ctx.events.on('start', () => (this.#started = true))
    ctx.events.on('travel', () => {
      this.#jump.cancel()
      if (!this.course?.running) return
      this.course.stop()
      ui.lap(null)
    })
    ctx.events.on('respawn', () => this.#jump.cancel())
    ctx.events.on('erase', () => this.#forget())
    ctx.events.on('turn', () => this.guide.setPortfolio(options.portfolio))
    input.on('interact', () => this.#open())
  }

  get landmarks(): MapPoint[] {
    return this.guide.landmarks
  }

  setPortfolio(portfolio: Portfolio) {
    this.#options.portfolio = portfolio
    this.guide.setPortfolio(portfolio)
    this.#rings.lay(this.#seats())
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

  #seats() {
    const { ground } = this.#options.ctx
    return this.guide.places.map(({ x, y, z, request }) => {
      const raised = Math.abs(ground.height(x, z) - y) > 0.35
      return { x, y, z, radius: 1.35, tilt: raised ? new THREE.Vector3(0, 1, 0) : ground.normal(x, z).clone().normalize(), purple: request.kind === 'project' || request.kind === 'projects' }
    })
  }

  #open() {
    const place = this.guide.places[this.#shown]
    if (!place) return
    this.#rings.burst(this.#shown)
    this.#options.ctx.events.emit('panel', { request: place.request })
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
      carousel.held = near >= 0 && this.guide.places[near].request.kind === 'project'
      ui.prompt(near < 0 ? null : this.guide.places[near].prompt)
    }
    this.#rings.update(dt)
    this.sparks.update(ctx.camera.position)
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
      this.cheer(this.#spot.copy(car.position).setY(car.position.y + 2), 'spark')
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
      events.emit('toast', { text: says.home, detail: best <= 0 ? says.first(course.seconds) : course.seconds < best ? says.record(course.seconds) : says.time(course.seconds, best) })
      if (!ui.settings.reduced) tempo.slow(0.35, 0.7, 0.06, 0.5)
      this.cheer(this.#spot.set(course.start.at.x, course.start.at.y + 5, course.start.at.z), 'lap')
    }
    if (news === 'lost') {
      ui.lap(null)
      events.emit('toast', { text: says.off, detail: says.again })
    }
    if (news && news !== 'lost') {
      this.#portals.burst()
      this.#compass.cheer()
    }
    const { running, start } = course
    if (running) ui.lap(course.seconds, this.#progress.best || undefined)
    const gap = flat(start.at, car.position)
    const inviting = !running && gap < ARCH
    this.#portals.show(running ? course.next : inviting ? start : null, course.after, dt)
    this.#compass.update(dt, car.position, running ? this.#lead.aim(course.passed, course.way, course.next.at, car.position) : null, ctx.camera.position)
    this.#pointers.aim(this.#pointers.mesh.count - 1, inviting && gap > CLOSE, start.at.x, start.at.y + start.height + 1.5, start.at.z, 1.5)
  }

  #serve(index: number) {
    const balls = this.#balls!
    balls.reset(index)
    const { home } = balls.keepers[index]
    Object.assign(this.#track[index], home)
    this.cheer(this.#party.set(home.x, home.y, home.z), 'pop')
  }

  #celebrate(at: Spot3) {
    this.cheer(this.#party.set(at.x, at.y, at.z), 'goal')
    if (!this.#options.ui.settings.reduced) tempo.slow(0.35, 0.45, 0.06, 0.35)
  }

  #football(dt: number) {
    const balls = this.#balls
    if (!balls) return
    const { physics, ctx } = this.#options
    const { position } = ctx.car
    balls.update(ctx.camera.position)
    balls.ids.forEach((id, i) => {
      if (this.#away[i] > 0) {
        this.#away[i] -= dt
        this.#pointers.aim(i, false)
        if (this.#away[i] <= 0) this.#serve(i)
        return
      }
      const before = this.#track[i]
      if (!physics.positionOf(id, this.#spot)) return
      const now = this.#spot
      const keeper = balls.keepers[i]
      if (keeper.update(dt, now, position)) return this.#serve(i)
      const gap = flat(now, position)
      this.#pointers.aim(i, gap < PLAYING && gap > CLOSE && keeper.quiet > 0.6, now.x, now.y + balls.spots[i].radius + 0.5, now.z)
      for (const goal of this.#goals) {
        if (!crossing(goal, before, now)) continue
        this.#away[i] = RETURN
        this.#progress.goals++
        saveProgress(this.#progress)
        ctx.events.emit('goal', { count: this.#progress.goals })
        this.#celebrate(now)
        break
      }
      const shot = this.#shots[i]
      if (shot.step(dt, before, now, this.#goals)) {
        const mass = physics.dynamics.masses[id]
        physics.kick(id, shot.push.x * mass, 0, shot.push.z * mass)
      }
      before.x = now.x
      before.y = now.y
      before.z = now.z
    })
    this.#goals.forEach(({ at, height }, i) => {
      const live = flat(at, position) < PITCH * 1.3 && balls.keepers.some((keeper, k) => this.#away[k] <= 0 && keeper.quiet < 3 && flat(at, keeper.home) < PITCH)
      this.#pointers.aim(balls.ids.length + i, live, at.x, at.y + height + 0.8, at.z, 1.15)
    })
  }

  #bowled(down: number, again: boolean, at: Spot3) {
    const total = this.alley?.deck?.homes.length ?? PINS
    if (!again) this.#options.ctx.events.emit('strike', { pins: down })
    this.#spot.set(at.x, at.y + 1, at.z)
    if (down >= total) this.#celebrate(this.#spot)
    else if (down >= total / 2) this.cheer(this.#spot, 'spark')
  }

  #bowl(dt: number) {
    const { alley } = this
    if (!alley) return
    const { position } = this.#options.ctx.car
    alley.update(dt, position)
    const { deck, bowls, spot, rolling } = alley
    const first = this.#pointers.mesh.count - 4
    if (!deck) return
    const near = deck.fresh && flat(spot, position) < LANES
    for (let i = 0; i < 2; i++) {
      const bowl = bowls[i]
      const home = bowl?.keeper.home
      this.#pointers.aim(first + i, !!bowl && near && !rolling && bowl.keeper.alone === 0 && flat(home!, position) > CLOSE, home?.x, (home?.y ?? 0) + 1.9, home?.z, 0.9)
    }
    this.#pointers.aim(first + 2, near && (rolling > 0 || flat(spot, position) < 20) && flat(spot, position) > CLOSE, spot.x, spot.y + 2.4, spot.z, 1.2)
  }

  #beckon(dt: number) {
    this.#invite -= dt
    if (this.#invite > 0 || !this.#balls) return
    this.#invite = INVITE
    const { position } = this.#options.ctx.car
    const { keepers } = this.#balls
    for (let i = 0; i < keepers.length; i++) {
      const index = (this.#turn + i) % keepers.length
      const keeper = keepers[index]
      const gap = flat(keeper.home, position)
      if (gap > PLAYING || gap < CLOSE + 2 || keeper.quiet < 1.5 || keeper.alone > 0 || this.#away[index] > 0) continue
      this.#balls.hop(index, 0.75)
      this.#turn = index + 1
      return
    }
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
    const { dt } = frame
    this.#portals.still = this.#compass.still = this.#pointers.still = this.#options.ui.settings.reduced
    this.#prompt(dt)
    if (!this.#started) return
    this.#collect()
    this.#race(dt)
    this.#football(dt)
    this.#bowl(dt)
    this.#beckon(dt)
    this.#leap(dt)
    this.#pointers.update(dt)
  }
}
