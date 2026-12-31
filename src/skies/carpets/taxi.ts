import { Vector4, type Material, type Object3D } from 'three/webgpu'
import { toneOf } from '../../blast/fx/ink.ts'
import type { Prompt, Text } from '../../types.ts'
import type { World } from '../../world/world.ts'
import { clamp, ease, lerp } from '../../wings/math.ts'
import type { Scene } from '../owls/roost.ts'
import { SAYS } from '../texts.ts'
import { plan, span } from '../ways.ts'
import { Course, FROM, RIDES, type DockId, type RideId } from './course.ts'
import { Flight, type Phase } from './flight.ts'
import { Glass } from './glass.ts'
import { Lens } from './lens.ts'
import { Rug } from './rug.ts'

const ROUND = 2.1
const AWAY = 7
const HIGH = 1.6
const STILL = 1.1
const COUNT = 1
const CALL = 24
const REACH = 380
const SWAP = 34
const HOVER = 0.05
const SAME = 0.45
const STRAY = 3.5
const PULL = 0.3
const POP = 0.42
const GROW = 0.7
const THINK = 0.5
const EMPTY = 1.5
const LAKE = 15.06
const LOW = 5.5
const WONDER = 'carpettaxi'
const MINT = toneOf('#9dffe0')
const LILAC = toneOf('#c9a8ff')
const GOLD = toneOf('#ffd98a')
const LIE = 0.07
const DROP = 1.6
const DEEP = 4
const FEEL = 0.12
const NEAR = 70
const TOUCH = 1.1
const DOWN = { x: 0, y: -1, z: 0 }

export type Mood = 'rest' | 'ride' | 'empty' | 'pop' | 'grow'

export class Taxi {
  readonly rug: Rug
  readonly lens: Lens
  readonly courses: Record<RideId, Course>
  dock: DockId = 'shore'
  mood: Mood = 'rest'
  flight: Flight | null = null
  scene: Scene | null = null
  #world: World
  #glass: Glass | null
  #beds: Record<string, Vector4> = {}
  #feel = 0
  #corner = 0
  #from = { x: 0, y: 0, z: 0 }
  #open = new Set<DockId>()
  #next: DockId = 'shore'
  #time = 0
  #age = 0
  #count = 0
  #think = 0
  #armed = true
  #offer: Prompt | null = null
  #label: Text | null = null
  #pulled = 0
  #free = false
  #spark = 0
  #ripple = 0
  #told = false
  #off: (() => void)[]

  static open(world: World, material: Material, parent: Object3D) {
    const { docks, rides } = plan
    return RIDES.every((id) => rides[id] && docks[rides[id].from] && docks[rides[id].to]) ? new Taxi(world, material, parent) : null
  }

  constructor(world: World, material: Material, parent: Object3D) {
    this.#world = world
    this.rug = new Rug('taxi', material)
    this.rug.spread = 0.32
    parent.add(this.rug.group)
    this.lens = new Lens(world)
    this.#glass = Glass.open(world, this.rug)
    this.courses = Object.fromEntries(RIDES.map((id) => [id, new Course(id)])) as Record<RideId, Course>
    for (const id of Object.keys(plan.docks)) this.#beds[id] = new Vector4()
    this.#park('shore')
    this.rug.settle(this.#beds.shore)
    this.#off = [world.input.on('interact', () => this.#press())]
  }

  #touch(dock: DockId, dt: number) {
    const { car, ground } = this.#world.engine.ctx
    const [x, y, z, yaw] = plan.docks[dock]
    this.#feel -= dt
    if (this.#feel > 0 || span(car.position.x - x, car.position.y - y, car.position.z - z) > NEAR) return
    this.#feel = FEEL
    const corner = (this.#corner = (this.#corner + 1) % 4)
    const lx = (corner % 2 ? 0.5 : -0.5) * this.rug.wide
    const lz = (corner > 1 ? 0.5 : -0.5) * this.rug.long
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const from = this.#from
    from.x = x + lx * c + lz * s
    from.y = y + DROP
    from.z = z - lx * s + lz * c
    const hit = this.#world.physics.cast(from, DOWN, DEEP, 'solid')
    const top = Math.max(hit ? from.y - hit.distance : -1e3, ground.height(from.x, from.z))
    this.#beds[dock].setComponent(corner, clamp(top + LIE - y, -0.5, 0.6))
  }

  #park(dock: DockId) {
    const { rug } = this
    const [x, y, z, yaw] = plan.docks[dock]
    this.dock = dock
    rug.x = x
    rug.y = y
    rug.z = z
    rug.yaw = yaw
    rug.pitch = rug.roll = 0
  }

  #look() {
    const points = this.#world.regions.points('carpet')
    this.#open.clear()
    for (const { at, region, dock } of points as { at: readonly number[]; region: string; dock?: unknown }[]) {
      const spot = plan.docks[String(dock)]
      if (!spot || !this.#world.regions.ready.has(region)) continue
      if (span(at[0] - spot[0], at[2] - spot[2]) < STRAY && Math.abs(at[1] - spot[1]) < SAME) this.#open.add(dock as DockId)
    }
  }

  ready(dock: DockId) {
    return this.#open.has(dock) && this.#open.has(this.courses[FROM[dock]].to)
  }

  #press() {
    const { started, paused, input } = this.#world
    if (!started || paused || input.mode !== 'drive' || !this.#offer) return
    if (this.mood === 'ride') this.flight?.jump()
    else if (this.mood === 'rest') this.board()
  }

  board() {
    const { vehicle, blast } = this.#world
    if (this.mood !== 'rest' || vehicle.ride || vehicle.wrecked || !this.ready(this.dock)) return false
    const { rug } = this
    const flight = new Flight(vehicle, this.courses[FROM[this.dock]], rug, vehicle.body.translation(), vehicle.body.rotation())
    if (!vehicle.carry(flight)) return false
    this.flight = flight
    this.mood = 'ride'
    this.#count = this.#pulled = this.#spark = this.#ripple = 0
    this.#free = this.#armed = false
    flight.changed = (phase) => this.#turn(phase)
    this.lens.start(rug)
    this.#dress()
    rug.flap(3.5)
    blast?.show?.ring(rug.x, rug.y + 0.1, rug.z, 6.4, 0.8, MINT)
    this.scene?.say('spellFloat', { position: rug, volume: 0.7 })
    this.scene?.say('carpetFlap', { position: rug, volume: 0.9 })
    return true
  }

  #dress() {
    const wardrobe = this.#world.ui.achievements?.wardrobe
    const colors = wardrobe?.get(wardrobe.worn.paint)?.colors
    this.#glass?.dress(colors?.[0], colors?.[1])
  }

  #turn(phase: Phase) {
    const { rug, flight } = this
    const { ui, engine, blast, progress, rig } = this.#world
    const show = blast?.show
    if (phase === 'fly') {
      show?.ring(rug.x, rug.y, rug.z, 7.5, 0.7, LILAC)
      this.scene?.say('carpetFlap', { position: rug, volume: 1, rate: 0.9 })
      if (!this.#told) ui.toast(SAYS.wave, SAYS.waveHint, 'flag')
      this.#told = true
    } else if (phase === 'set') {
      this.scene?.say('carpetFlap', { position: rug, volume: 0.8, rate: 1.15 })
      show?.ring(rug.x, rug.y, rug.z, 6.5, 0.6, GOLD)
      rug.flap(-2.4)
    } else if (phase === 'done' && flight) {
      this.lens.stop()
      if (flight.jumped) {
        this.mood = 'empty'
        rug.flap(6)
        rig.kick(0.1)
        show?.stars(rug.x, rug.y + 1, rug.z, 7, 6, 0.34)
        this.scene?.say('carpetFlap', { position: rug, volume: 1, rate: 1.3 })
        return
      }
      this.#land()
      progress?.confetti(engine.ctx.car.position, 0.5)
      engine.ctx.events.emit('wonder', { id: WONDER })
    }
  }

  #land() {
    const { flight } = this
    if (!flight) return
    this.#park(flight.course.to)
    this.flight = null
    this.mood = 'rest'
    this.#age = this.#count = 0
  }

  honk(x: number, y: number, z: number) {
    const { rug } = this
    if (!rug.group.visible || span(x - rug.x, y - rug.y, z - rug.z) > 34) return
    rug.honk()
    this.scene?.say('carpetFlap', { position: rug, volume: 0.6, rate: 1.1 })
  }

  #propose(label: Text | null, hint?: Text) {
    const { ui } = this.#world
    if (this.#label === label) return
    this.#label = label
    this.#offer = label ? { id: 'carpet', label, hint } : null
    ui.prompt(this.#offer)
  }

  #wait(dt: number, calm: boolean) {
    const { rug, dock } = this
    const { started, paused, vehicle, input, engine } = this.#world
    const { position, speed } = engine.ctx.car
    const { goal } = rug
    const dx = position.x - rug.x
    const dz = position.z - rug.z
    const s = Math.sin(rug.yaw)
    const c = Math.cos(rug.yaw)
    const lx = dx * c - dz * s
    const lz = dx * s + dz * c
    const away = span(dx, dz)
    const level = Math.abs(position.y - rug.y) < HIGH
    const over = level && Math.abs(lx) < rug.wide / 2 + 0.6 && Math.abs(lz) < rug.long / 2 + 1.4
    const ready = this.ready(dock)
    if (away > AWAY) this.#armed = true
    const here = started && !paused && !vehicle.ride && !vehicle.wrecked && input.mode === 'drive' && ready
    const on = here && level && away < ROUND
    const pace = Math.abs(speed)
    this.#count = on && this.#armed && pace < STILL ? this.#count + dt : 0
    const count = clamp(this.#count / COUNT, 0, 1)
    if (on && pace < 6) this.#propose(this.#armed ? SAYS.board : SAYS.again, this.#armed ? SAYS.to[this.courses[FROM[dock]].to] : SAYS.off)
    else this.#propose(null)
    this.#touch(dock, dt)
    rug.bed.lerp(this.#beds[dock], Math.min(1, dt * 4))
    rug.lie = 1
    rug.press = over ? 1 : 0
    rug.y += (plan.docks[dock][1] - (over ? HOVER : 0) - rug.y) * Math.min(1, dt * 6)
    rug.swell = over ? 0.035 : 0.075
    rug.pace = 1.25 + count * 3
    rug.ripple = 1.1
    goal.left = goal.right = count * 0.95
    goal.front = count * 0.35
    goal.back = count * 0.3
    rug.point = count * 0.5
    rug.trail = -count * 0.2
    rug.corner = 0.05 + (over ? 0.08 : 0)
    if (ready && !over && level && away < CALL) {
      const sideways = Math.abs(lx) / rug.wide > Math.abs(lz) / rug.long
      const wave = calm ? 0.3 : 0.32 + 0.24 * Math.sin(this.#time * 5.2)
      const come = ease(CALL, CALL * 0.55, away) * ease(5.4, 8.5, away) * wave
      if (sideways) goal[lx < 0 ? 'left' : 'right'] += come
      else goal[lz < 0 ? 'front' : 'back'] += come * 1.5
      if (!sideways) {
        if (lz < 0) rug.point += come * 1.6
        else rug.trail += come * 1.6
      }
    }
    if (this.#count > COUNT) this.board()
  }

  #hold(dt: number, calm: boolean) {
    const { rug, flight, lens } = this
    if (!flight) return
    const { goal } = rug
    const { phase, course, way, time, left, pose, age } = flight
    const near = left < TOUCH
    rug.lie = phase === 'hug' || near ? 1 : 0
    if (left < TOUCH * 4) this.#touch(course.to, dt)
    if (near) rug.bed.copy(this.#beds[course.to])
    if (phase === 'hug') {
      const t = ease(0, 0.9, age)
      goal.left = goal.right = lerp(1, 2.05, t)
      goal.front = lerp(0.35, 0.75, t)
      goal.back = lerp(0.3, 0.6, t)
      rug.point = 0.35
      rug.trail = -0.3
      rug.press = 1
      rug.pace = 4
      rug.corner = 0.12
      return
    }
    const open = phase === 'set'
    const tight = Math.max(course.tight(way), 1 - ease(1.6, 4.4, time), ease(3.2, 1.4, left))
    const hold = open ? 0.12 : lerp(0.98, 2.05, tight)
    const slack = (1 - tight) * 0.62
    goal.left = hold * (1 - slack * Math.max(0, -lens.side))
    goal.right = hold * (1 - slack * Math.max(0, lens.side))
    goal.front = open ? 0.1 : lerp(0.44, 0.1, Math.max(0, lens.ahead))
    goal.back = open ? 0.1 : 0.32
    rug.press = 1
    rug.swell = calm ? 0.05 : 0.085 + pose.speed * 0.0035
    rug.pace = 1.6 + pose.speed * 0.24
    rug.ripple = 1.15
    rug.corner = 0.1
    rug.point = 0.22 - pose.pitch * 0.6
    rug.trail = -0.16 + Math.sin(this.#time * 6.1) * 0.12
  }

  #trail(dt: number) {
    const { rug, flight } = this
    const show = this.#world.blast?.show
    if (!show || !flight || flight.phase === 'hug') return
    const s = Math.sin(rug.yaw)
    const c = Math.cos(rug.yaw)
    this.#spark -= dt
    if (this.#spark < 0) {
      this.#spark = 0.07
      const side = Math.sin(this.#time * 97) > 0 ? 1 : -1
      const [lx, lz] = [side * 2.3, rug.long / 2 + 0.5]
      show.spark(rug.x + lx * c + lz * s, rug.y + 0.55, rug.z - lx * s + lz * c, 0.15)
    }
    this.#ripple -= dt
    if (this.#ripple < 0 && rug.y - LAKE < LOW && flight.course.open(flight.way)) {
      this.#ripple = 0.42
      show.ring(rug.x + s * 2.5, LAKE + 0.06, rug.z + c * 2.5, 5.2, 1.1, MINT)
    }
  }

  #keys(dt: number) {
    const { vehicle, input } = this.#world
    const { flight } = this
    if (!flight) return
    const pulled = input.mode === 'drive' && Number(vehicle.input.handbrake) > 0.5
    if (!pulled) this.#free = true
    this.#pulled = pulled && this.#free ? this.#pulled + dt : 0
    if (this.#pulled > PULL && flight.jump()) this.#pulled = 0
  }

  #choose(dt: number) {
    this.#think -= dt
    if (this.#think > 0) return
    this.#think = THINK
    this.#look()
    const { car } = this.#world.engine.ctx
    const { x, y, z } = car.position
    let best = this.dock
    let least = this.ready(this.dock) ? this.#gap(this.dock, x, y, z) - 14 : Infinity
    for (const dock of this.#open) {
      const gap = this.ready(dock) ? this.#gap(dock, x, y, z) : Infinity
      if (gap < least) {
        least = gap
        best = dock
      }
    }
    if (best === this.dock || (this.ready(this.dock) && this.#gap(this.dock, x, y, z) < 16)) return
    this.#next = best
    this.mood = 'pop'
    this.#age = 0
    this.#glitter()
  }

  #gap(dock: DockId, x: number, y: number, z: number) {
    const spot = plan.docks[dock]
    return span(x - spot[0], (y - spot[1]) * 1.6, z - spot[2])
  }

  #glitter() {
    const { rug } = this
    if (rug.away > 130) return
    const show = this.#world.blast?.show
    show?.stars(rug.x, rug.y + 0.8, rug.z, 8, 5, 0.3)
    show?.ring(rug.x, rug.y + 0.1, rug.z, 6, 0.6, LILAC)
    this.scene?.say('pop', { position: rug, volume: 0.7 })
  }

  update(dt: number, scene: Scene) {
    this.scene = scene
    this.#time += dt
    this.#age += dt
    const { rug, lens } = this
    const { vehicle } = this.#world
    const { calm, eye } = scene
    if (this.mood === 'ride' && this.flight) {
      const { flight } = this
      flight.calm = calm
      if (vehicle.ride !== flight && flight.phase !== 'done') {
        lens.stop(true)
        this.mood = 'empty'
      } else {
        this.#keys(dt)
        if (flight.phase === 'fly' && flight.course.open(flight.way)) this.#propose(SAYS.jump, this.#world.ui.device === 'touch' ? undefined : SAYS.jumpHint)
        else this.#propose(null)
        this.#hold(dt, calm)
        this.#trail(dt)
      }
    }
    if (this.mood === 'empty' && this.flight) {
      this.#propose(null)
      const ended = this.flight.tick(dt, EMPTY)
      const { goal } = rug
      goal.left = goal.right = 0.32 + 0.16 * Math.sin(this.#time * 3.1)
      goal.front = goal.back = 0.2
      rug.press = 0
      rug.swell = 0.17
      rug.pace = 5
      rug.point = 0.2
      rug.lie = this.flight.left < TOUCH ? 1 : 0
      if (rug.lie) rug.bed.copy(this.#beds[this.flight.course.to])
      this.#trail(dt)
      if (ended) this.#land()
    } else if (this.mood === 'rest') {
      this.#wait(dt, calm)
      if (this.mood === 'rest') this.#choose(dt)
    } else if (this.mood === 'pop') {
      const t = clamp(this.#age / POP, 0, 1)
      rug.size = 1 - t * t
      rug.yaw += dt * 9 * t
      if (t >= 1) {
        this.#park(this.#next)
        rug.settle(this.#beds[this.#next])
        this.mood = 'grow'
        this.#age = 0
        rug.away = span(rug.x - eye.x, rug.y - eye.y, rug.z - eye.z)
        this.#glitter()
      }
    } else if (this.mood === 'grow') {
      const t = clamp(this.#age / GROW, 0, 1)
      rug.size = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
      if (t >= 1) {
        rug.size = 1
        this.mood = 'rest'
      }
    }
    if (!this.#open.size && this.mood === 'rest') this.#look()
    rug.update(dt, calm)
    if (this.flight && this.mood === 'ride') lens.update(dt, this.flight, rug)
    const shown = rug.place(eye.x, eye.y, eye.z, SWAP, REACH)
    if (shown && this.mood === 'rest' && !this.#open.has(this.dock)) rug.group.visible = false
    this.#glass?.update(rug, this.mood === 'ride')
  }

  dispose() {
    for (const stop of this.#off) stop()
    this.lens.stop(true)
    this.#glass?.dispose()
    this.rug.group.removeFromParent()
  }
}
