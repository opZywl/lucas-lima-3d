import { Box3, Color, MathUtils, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import type { ClipName, PlayOptions } from '../audio/audio'
import type { Frame } from '../types'
import type { World } from '../world/world'
import { Balloon, type Pull } from './balloon'
import type { Piece, Stage } from './gear'
import { LABELS } from './labels'
import { Lens } from './lens'
import { DECK, DOCK, FREEBOARD, STEP_IN, dockPoints, padSolids } from './rules/build'
import { Climb } from './rules/climb'
import { EXITS, LIFT, type Line, type Stand } from './rules/exits'
import { Flight, GRAB, HOOK, travelled } from './rules/flight'
import { Raft } from './rules/raft'
import { fling } from './rules/release'
import { Route, type Way } from './rules/route'

const { clamp } = MathUtils
export const INKS = ['#ff5648', '#18b9b0', '#ffb521', '#3b8dff', '#f0498a', '#46bd62', '#925fe8']
export const BLOOD = '#c8143a'
const BALLOONS = 3
const DOCKS = 2
const PADS = 3
const WHIPS = 6
const WAIT = 6.8
const SLACK = 1.7
const TAUT = 1.35
const HOLD = 3.62
const SIGHT = 950
const CALL = 340
const BUSY = 0.22
const SHY = 2.4
const PEEK = 0.07
const TWICE = 0.5
const UP = new Vector3(0, 1, 0)

type Side = 'sea' | 'land'
type Mode = 'wait' | 'come' | 'fly' | 'leave'
type Choice = 'drop' | 'back' | null

export interface Exit {
  spec: Line
  route: Way
  low: Stand | null
  color: Color
  side: Side
  away: number
  dock: number
  pad: number
}

interface Seat {
  exit: Exit
  stand: Stand | null
  end: 'dock' | 'pad'
}

interface Slot {
  exit: Exit | null
  balloon: Balloon
  mode: Mode
  time: number
  from: number
}

class Berth {
  seat: Seat | null = null
  readonly base: Piece
  readonly ramp: Piece | null
  #whips: Piece[]
  #lean = new Float32Array(WHIPS * 4)
  #land: boolean
  #time = 0

  constructor(stage: Stage, land: boolean) {
    this.#land = land
    this.base = stage.take(land ? 'pad' : 'dock')
    this.ramp = land ? stage.take('ramp') : null
    this.#whips = Array.from({ length: WHIPS }, () => stage.take('whip'))
  }

  show(seat: Seat | null) {
    if (this.seat === seat) return
    this.seat = seat
    this.#lean.fill(0)
    if (!seat) {
      this.base.hide()
      this.ramp?.hide()
      for (const whip of this.#whips) whip.hide()
      return
    }
    const { color } = seat.exit
    this.base.tint(color)
    this.ramp?.tint(color)
    for (const whip of this.#whips) whip.tint(color)
  }

  update(dt: number, at: Vector3, turn: Quaternion, car: Vector3) {
    const { seat } = this
    if (!seat) return
    this.#time += dt
    BASE.compose(at, turn, ONE)
    this.base.put(BASE)
    if (this.ramp && seat.stand) {
      const { stand } = seat
      const run = 4.4 + stand.ramp - STEP_IN
      const drop = stand.pad[1] - stand.foot
      PART.makeTranslation(0, -0.01, -STEP_IN + 0.02)
      PART.multiply(STEP.makeRotationX(-Math.atan2(drop, run)))
      PART.scale(SIZE.set(1, 1, Math.hypot(run, drop) + 0.12))
      this.ramp.put(PART.premultiply(BASE))
    }
    const radius = this.#land ? DECK - 0.28 : DOCK + 0.5
    const high = this.#land ? 0 : FREEBOARD - 0.16
    for (let k = 0; k < WHIPS; k++) {
      const whip = this.#whips[k]
      const angle = ((k + 0.5) / WHIPS) * Math.PI * 2
      if (this.#land && (k === 2 || k === 3) && Math.cos(angle) < -0.8) {
        whip.hide()
        continue
      }
      const spot = SPOT.set(Math.sin(angle) * radius, high, Math.cos(angle) * radius).applyMatrix4(BASE)
      const o = k * 4
      const lean = this.#lean
      const dx = spot.x - car.x
      const dz = spot.z - car.z
      const far = Math.hypot(dx, dz)
      const near = Math.abs(car.y - spot.y) < 2.4 ? clamp((2.5 - far) / 0.9, 0, 1) : 0
      const wind = 0.05 + Math.sin(this.#time * 2.3 + k * 1.9 + spot.x) * 0.045
      const goalX = near * (dx / (far || 1)) * 1.25 + wind
      const goalZ = near * (dz / (far || 1)) * 1.25
      const quick = near > 0 ? 26 : 13
      const damping = near > 0 ? 0.7 : 0.13
      const step = Math.min(dt, 1 / 30)
      lean[o + 2] += ((goalX - lean[o]) * quick * quick - lean[o + 2] * 2 * damping * quick) * step
      lean[o + 3] += ((goalZ - lean[o + 1]) * quick * quick - lean[o + 3] * 2 * damping * quick) * step
      lean[o] = clamp(lean[o] + lean[o + 2] * step, -1.45, 1.45)
      lean[o + 1] = clamp(lean[o + 1] + lean[o + 3] * step, -1.45, 1.45)
      const size = Math.hypot(lean[o], lean[o + 1])
      TURN.setFromAxisAngle(AXIS.set(size > 1e-4 ? lean[o + 1] / size : 1, 0, size > 1e-4 ? -lean[o] / size : 0), Math.min(1.45, size))
      whip.put(PART.compose(spot, TURN, ONE))
    }
  }
}

export class Winch {
  readonly exits: Exit[]
  readonly lens: Lens
  flights = 0
  jumps = 0
  flight: Flight | null = null
  #world: World
  #slots: Slot[]
  #docks: Berth[]
  #pads: Berth[]
  #shores: Seat[]
  #lands: Seat[]
  #raft: Raft
  #moored: Exit | null = null
  #solids: number[]
  #riding: Slot | null = null
  #offered: Slot | null = null
  #choice: Choice = null
  #peek = 0
  #toss = { x: 0, y: 0, z: 0 }
  #look = 0
  #quiet = 0
  #hold = HOLD
  #shake = 0
  #shown: object | null = null
  #grabbed = false
  #left = false
  #hop = false
  #thrown = false
  #off: () => void
  #goal = new Vector3()
  #up = new Vector3(0, 1, 0)
  #at = new Vector3()
  #still = new Quaternion()
  #sway = new Quaternion()
  #pull: Pull = { hold: false, length: SLACK, open: 1, burn: 0.3, yaw: 0, shake: 0, night: 0 }
  #box = new Box3()
  #prompts: Record<'up' | 'down' | 'climb' | 'sink' | 'drop' | 'back', { id: string; label: typeof LABELS.up; hint: typeof LABELS.up }>

  constructor(world: World, stage: Stage) {
    this.#world = world
    this.lens = new Lens(world)
    const exit = (spec: Line, route: Way, ink: string, low: Stand | null): Exit => ({ spec, route, low, color: new Color(ink), side: 'land', away: Infinity, dock: Infinity, pad: Infinity })
    this.exits = [...EXITS.map((spec, i) => exit(spec, new Route(spec), INKS[i % INKS.length], null)), exit(LIFT, new Climb(LIFT), BLOOD, LIFT.base)]
    this.#shores = this.exits.filter(({ low }) => !low).map((exit) => ({ exit, stand: null, end: 'dock' }))
    this.#lands = this.exits.flatMap((exit, i): Seat[] => [{ exit, stand: EXITS[i] ?? LIFT, end: 'pad' }, ...(exit.low ? [{ exit, stand: exit.low, end: 'dock' } as const] : [])])
    this.#slots = Array.from({ length: BALLOONS }, () => ({ exit: null, balloon: new Balloon(stage), mode: 'wait', time: 0, from: -1 }))
    this.#docks = Array.from({ length: DOCKS }, () => new Berth(stage, false))
    this.#pads = Array.from({ length: PADS }, () => new Berth(stage, true))
    this.#solids = world.physics.addStatics(this.#lands.flatMap(({ stand }) => padSolids(stand!)))
    this.#raft = new Raft(world.physics, [{ shape: 'hull', points: dockPoints() }], { spread: 4.2, heave: 1, tilt: 0.95, quick: 6 })
    this.#prompts = {
      up: { id: 'balloon-up', label: LABELS.up, hint: LABELS.upHint },
      down: { id: 'balloon-down', label: LABELS.down, hint: LABELS.downHint },
      climb: { id: 'balloon-climb', label: LABELS.up, hint: LABELS.climbHint },
      sink: { id: 'balloon-sink', label: LABELS.down, hint: LABELS.sinkHint },
      drop: { id: 'balloon-drop', label: LABELS.drop, hint: LABELS.dropHint },
      back: { id: 'balloon-back', label: LABELS.back, hint: LABELS.backHint }
    }
    this.#off = world.input.on('interact', () => {
      if (this.flight) this.#letGo()
      else if (this.#offered) this.go(this.#offered.exit!, this.#offered.exit!.side === 'sea')
    })
    world.engine.ctx.events.on('travel', () => this.#abandon())
  }

  get busy() {
    return this.flight !== null
  }

  update(frame: Frame) {
    const world = this.#world
    const dt = world.paused ? 0 : frame.dt
    const { car, camera } = world.engine.ctx
    this.#look -= frame.dt
    if (this.#look <= 0) {
      this.#look = BUSY
      this.#survey(car.position)
    }
    this.#quiet = Math.max(0, this.#quiet - dt)
    this.#ride(dt)
    this.#float(dt, car.position)
    for (const slot of this.#slots) this.#fly(slot, dt, camera.position)
    this.#offer(car.position, car.speed)
    if (this.flight) this.lens.update(this.flight, dt)
  }

  go(exit: Exit, up: boolean) {
    const world = this.#world
    const { vehicle, engine, rig } = world
    const { car } = engine.ctx
    const slot = this.#slots.find((item) => item.exit === exit)
    if (!slot || slot.mode !== 'wait' || this.flight || vehicle.wrecked) return false
    const calm = rig.still
    const flight = new Flight(exit.route, up, vehicle.body.translation(), vehicle.body.rotation(), calm)
    if (!up && !exit.low) flight.berth = this.#berth(exit)
    if (!vehicle.carry(flight)) return false
    this.flight = flight
    this.#riding = slot
    this.#hold = this.#tall()
    this.#grabbed = this.#left = false
    this.#hop = true
    this.#shake = 0
    slot.mode = 'fly'
    slot.time = 0
    this.#show(null)
    this.lens.start(flight)
    this.#sound('open', car.position, { volume: 0.5, rate: 0.7 })
    return true
  }

  dispose() {
    this.#off()
    if (this.flight) this.#world.vehicle.carry(null)
    this.lens.stop()
    this.#show(null)
    this.#raft.dispose()
    this.#world.physics.removeStatics(this.#solids)
  }

  #berth(exit: Exit) {
    if (this.#moored !== exit) {
      this.#moored = exit
      this.#raft.moor(exit.spec.dock[0], exit.spec.dock[1], exit.spec.sea)
    }
    return this.#raft
  }

  #survey({ x, z }: Vector3) {
    for (const exit of this.exits) {
      const { dock, pad } = exit.spec
      exit.dock = Math.hypot(dock[0] - x, dock[1] - z)
      exit.pad = Math.hypot(pad[0] - x, pad[2] - z)
      exit.away = Math.min(exit.dock, exit.pad)
    }
    const { flight } = this
    const riding = this.#riding?.exit ?? null
    const [close] = this.#assign(this.#docks, this.#shores, 460, riding)
    this.#assign(this.#pads, this.#lands, 340, riding)
    if (!flight) {
      if (close.dock < 95) this.#berth(close)
      else if (this.#moored && this.#moored.dock > 130) {
        this.#moored = null
        this.#raft.rest()
      }
    }
    const wanted = [...this.exits].sort((a, b) => a.away - b.away).slice(0, BALLOONS)
    for (const slot of this.#slots) if (slot.exit && !wanted.includes(slot.exit) && slot !== this.#riding && slot.exit.away > wanted[BALLOONS - 1].away + 40) slot.exit = null
    for (const exit of wanted) {
      if (exit.away > SIGHT || this.#slots.some((slot) => slot.exit === exit)) continue
      const slot = this.#slots.find((item) => !item.exit)
      if (!slot) continue
      slot.exit = exit
      slot.mode = 'wait'
      slot.time = 0
      exit.side = exit.dock < exit.pad ? 'sea' : 'land'
      slot.balloon.dress(exit.color)
      this.#place(slot)
      slot.balloon.settle(this.#at.x, this.#at.y, this.#at.z, WAIT, SLACK)
      if (exit.away < 200) slot.balloon.pop()
    }
    for (const slot of this.#slots) {
      const { exit } = slot
      if (!exit || slot.mode !== 'wait' || this.#quiet > 0) continue
      const other: Side = exit.side === 'sea' ? 'land' : 'sea'
      const here = exit.side === 'sea' ? exit.dock : exit.pad
      const there = exit.side === 'sea' ? exit.pad : exit.dock
      if (there + 45 > here) continue
      exit.side = other
      if (there < CALL) {
        slot.mode = 'come'
        slot.from = -1
        slot.time = 0
      } else {
        this.#place(slot)
        slot.balloon.settle(this.#at.x, this.#at.y, this.#at.z, WAIT, SLACK)
      }
    }
  }

  #assign(berths: Berth[], seats: Seat[], reach: number, riding: Exit | null) {
    const far = ({ exit, end }: Seat) => (exit === riding ? -1 : exit[end])
    seats.sort((a, b) => far(a) - far(b))
    const wanted = seats.slice(0, berths.length).filter((seat) => far(seat) < reach)
    for (const berth of berths) if (berth.seat && !wanted.includes(berth.seat)) berth.show(null)
    for (const seat of wanted) if (!berths.some((berth) => berth.seat === seat)) berths.find((berth) => !berth.seat)?.show(seat)
    return seats.map(({ exit }) => exit)
  }

  #float(dt: number, car: Vector3) {
    const { water } = this.#world.physics
    for (const berth of this.#docks) {
      if (!berth.seat) continue
      const { exit } = berth.seat
      const [x, z] = exit.spec.dock
      if (this.#moored === exit) {
        const { seen } = this.#raft
        this.#sway.set(seen.qx, seen.qy, seen.qz, seen.qw).normalize()
        berth.update(dt, this.#at.set(seen.x, seen.y, seen.z), this.#sway, car)
      } else berth.update(dt, this.#at.set(x, water.height(x, z), z), this.#still.setFromAxisAngle(UP, exit.spec.sea), car)
    }
    for (const berth of this.#pads) {
      const stand = berth.seat?.stand
      if (!stand) continue
      const [x, y, z] = stand.pad
      berth.update(dt, this.#at.set(x, y, z), this.#still.setFromAxisAngle(UP, stand.yaw), car)
    }
  }

  #place(slot: Slot) {
    const { spec, side, low } = slot.exit!
    const pad = side === 'land' ? spec.pad : low?.pad
    if (pad) return this.#at.set(pad[0], pad[1], pad[2])
    const y = this.#moored === slot.exit ? this.#raft.seen.y : this.#world.physics.water.height(spec.dock[0], spec.dock[1])
    return this.#at.set(spec.dock[0], y + FREEBOARD, spec.dock[1])
  }

  #fly(slot: Slot, dt: number, eye: Vector3) {
    const { exit, balloon } = slot
    if (!exit) {
      balloon.hide()
      return
    }
    slot.time += dt
    const pull = this.#pull
    const goal = this.#goal
    const { car } = this.#world.engine.ctx
    pull.hold = false
    pull.length = SLACK
    pull.open = 1
    pull.burn = 0.32 + Math.max(0, Math.sin(slot.time * 0.9) - 0.7) * 2.4
    pull.yaw = 0
    pull.shake = 0
    pull.night = this.#world.engine.ctx.climate.night
    this.#up.copy(UP)
    if (slot.mode === 'fly' && this.flight) this.#lift(slot, this.flight, goal, pull)
    else if (slot.mode === 'come') {
      const { route, side } = exit
      const end = side === 'land' ? route.length : 0
      const begin = slot.from < 0 ? route.length - end : slot.from
      const long = Math.abs(end - begin) / 46 + 1.6
      const share = slot.time / long
      route.at(begin + (end - begin) * travelled(share), goal)
      balloon.move(goal.x, goal.y, goal.z)
      goal.set(0, WAIT, 0)
      pull.burn = 1
      if (share >= 1) {
        slot.mode = 'wait'
        slot.time = 0
        slot.from = -1
        balloon.squeeze(-1.6)
      }
    } else {
      const { x, y, z } = this.#place(slot)
      balloon.move(x, y, z)
      const near = exit.away < 26 && !this.flight
      const greet = near ? Math.max(0, Math.sin(slot.time * 5.2)) * 0.5 : 0
      goal.set(0, WAIT + Math.sin(slot.time * 1.1) * 0.22 - (near ? 0.4 : 0), 0)
      pull.open = slot.mode === 'leave' && slot.time < 0.5 ? 1.35 : 1 - greet * 0.55
      if (slot.mode === 'leave' && slot.time > 1.4) slot.mode = 'wait'
      if (this.#riding === slot) pull.yaw = Math.atan2(-car.forward.x, -car.forward.z)
    }
    balloon.update(dt, goal, this.#up, pull, eye, this.#world.rig.still)
  }

  #lift(slot: Slot, flight: Flight, goal: Vector3, pull: Pull) {
    const { balloon } = slot
    const { car } = this.#world.engine.ctx
    const { position, quaternion } = car
    const { time } = flight
    balloon.move(position.x, position.y, position.z)
    const up = this.#up.copy(UP).applyQuaternion(quaternion)
    pull.yaw = Math.atan2(-car.forward.x, -car.forward.z)
    const held = time > GRAB
    if (!held) {
      const reach = clamp(time / (GRAB - 0.08), 0, 1)
      goal.set(0, this.#hold - 0.18 * reach, 0)
      pull.open = time < 0.3 ? 1.35 : time < GRAB - 0.12 ? 1.1 : 0
      pull.length = 2.9
      pull.burn = 0.2
      up.copy(UP)
      return
    }
    if (!this.#grabbed) {
      this.#grabbed = true
      balloon.squeeze(-2.6)
      this.#sound('metal', position, { volume: 0.55, rate: 1.5 })
      this.#sound('open', position, { volume: 0.4, rate: 1.5 })
      this.#world.rig.kick(0.16)
    }
    if (!this.#left && time > HOOK) {
      this.#left = true
      balloon.squeeze(4.2)
      this.#sound('leap', position, { volume: 0.55, rate: 0.72 })
      if (car.submerged > 0.02 || car.afloat) this.#world.physics.splash(0.55, vehicleSpot(position))
    }
    goal.copy(up).multiplyScalar(this.#hold)
    pull.hold = true
    pull.shake = this.#shake / 0.7
    pull.open = 0
    pull.length = time < HOOK ? 1.5 + (time - GRAB) * 0.6 : TAUT
    pull.burn = time < HOOK ? 1.15 : 0.55 + 0.7 * clamp((car.velocity.y + 4) / 16, 0, 1)
  }

  #ride(dt: number) {
    const { flight } = this
    const world = this.#world
    if (!flight) return
    const { vehicle, input } = world
    const { car } = world.engine.ctx
    const hop = Number(vehicle.input.hop) > 0.5
    if (hop && !this.#hop) this.#letGo()
    this.#hop = hop
    this.#shake = Math.max(0, this.#shake - dt)
    if (vehicle.ride === flight) {
      this.#peek -= dt
      if (this.#peek > 0) return
      this.#peek = PEEK
      const choice = this.#may(flight)
      if (choice !== this.#choice) this.#show(choice ? this.#prompts[choice] : null)
      this.#choice = choice
      return
    }
    const slot = this.#riding!
    this.flight = this.#riding = null
    this.#choice = null
    this.#peek = 0
    this.#show(null)
    this.lens.stop()
    const exit = slot.exit!
    slot.time = 0
    this.#quiet = SHY
    if (flight.state === 'landed') {
      exit.side = flight.ends
      slot.mode = 'leave'
      slot.balloon.squeeze(3.4)
      this.#sound('thump', car.position, { volume: 0.5, rate: 1.25 })
      this.#sound('close', car.position, { volume: 0.5, rate: 1.3 })
      if (flight.turned) return
      this.flights++
      if (exit.low && flight.up) {
        world.rig.kick(0.3)
        return
      }
      world.game?.cheer(this.#at.copy(car.position).addScaledVector(UP, 1.6), 'goal')
      world.progress?.confetti(this.#at.copy(car.position).addScaledVector(UP, 1.2), 0.4)
      return
    }
    slot.mode = 'wait'
    exit.side = exit.dock < exit.pad ? 'sea' : 'land'
    if (flight.state === 'dropped') {
      const thrown = this.#thrown
      this.#thrown = false
      if (thrown) this.jumps++
      slot.balloon.squeeze(5)
      exit.side = thrown || flight.up ? 'sea' : 'land'
      this.#sound('open', car.position, { volume: 0.6, rate: 1.4 })
      slot.mode = 'come'
      slot.from = flight.way
      return
    }
    this.#place(slot)
    slot.balloon.settle(this.#at.x, this.#at.y, this.#at.z, WAIT, SLACK)
    slot.balloon.pop()
  }

  #abandon() {
    if (this.flight) this.#world.vehicle.carry(null)
  }

  #may(flight: Flight): Choice {
    const { physics, engine } = this.#world
    if (fling(physics, engine.ctx.ground, flight, engine.ctx.car.position, this.#toss)) return 'drop'
    return flight.returns ? 'back' : null
  }

  #letGo() {
    const { flight } = this
    const { car } = this.#world.engine.ctx
    if (!flight || flight.time < TWICE) return
    if (flight.time < HOOK) {
      flight.drop(0, 0, 0)
      return
    }
    const choice = this.#may(flight)
    if (choice === 'drop') {
      const { x, y, z } = this.#toss
      this.#thrown = flight.drop(x, y, z)
      return
    }
    const slot = this.#riding!
    if (choice === 'back' && flight.back(flight.up && !slot.exit!.low ? this.#berth(slot.exit!) : null)) {
      slot.balloon.squeeze(3)
      this.#sound('open', car.position, { volume: 0.5, rate: 1.2 })
      return
    }
    if (this.#shake > 0) return
    this.#shake = 0.7
    this.#sound('close', car.position, { volume: 0.45, rate: 0.8 })
  }

  #offer({ x, y, z }: Vector3, speed: number) {
    if (this.flight) return
    const world = this.#world
    let found: Slot | null = null
    if (world.started && !world.paused && !world.vehicle.wrecked && speed < 5 && this.#quiet <= 0 && world.input.mode === 'drive')
      for (const slot of this.#slots) {
        const { exit } = slot
        if (!exit || slot.mode !== 'wait') continue
        const { spec, side, low } = exit
        const pad = side === 'land' ? spec.pad : low?.pad
        if (pad ? Math.hypot(pad[0] - x, pad[2] - z) < 5.2 && Math.abs(y - pad[1]) < 1.6 : Math.hypot(spec.dock[0] - x, spec.dock[1] - z) < 8.4 && Math.abs(y) < 3.2) found = slot
      }
    if (found === this.#offered) return
    this.#offered = found
    this.#show(found ? this.#prompts[found.exit!.low ? (found.exit!.side === 'sea' ? 'climb' : 'sink') : found.exit!.side === 'sea' ? 'up' : 'down'] : null)
  }

  #show(prompt: { id: string; label: typeof LABELS.up; hint: typeof LABELS.up } | null) {
    const { ui } = this.#world
    if (!prompt && this.#shown === null) return
    this.#shown = prompt
    if (!prompt) this.#offered = this.flight ? null : this.#offered
    ui.prompt(prompt as never)
  }

  #tall() {
    const { car, engine } = this.#world
    let top = 2.2
    for (const child of car.roof.children) {
      if (!child.visible) continue
      const box = this.#box.setFromObject(child)
      if (!box.isEmpty()) top = Math.max(top, box.max.y - engine.ctx.car.position.y)
    }
    return clamp(top + 1.3, HOLD, 4.7)
  }

  #sound(clip: ClipName, position: Vector3, options: PlayOptions) {
    this.#world.audio.play(clip, { position, ...options })
  }
}

const vehicleSpot = ({ x, y, z }: Vector3) => ({ x, y, z })
const ONE = new Vector3(1, 1, 1)
const SPOT = new Vector3()
const SIZE = new Vector3()
const AXIS = new Vector3()
const TURN = new Quaternion()
const BASE = new Matrix4()
const PART = new Matrix4()
const STEP = new Matrix4()
