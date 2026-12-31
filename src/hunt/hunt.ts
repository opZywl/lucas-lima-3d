import { Group } from 'three/webgpu'
import { rest } from '../core/rest.ts'
import { tempo } from '../core/tempo.ts'
import type { Frame } from '../types.ts'
import { closed } from '../wings/closed.ts'
import type { World } from '../world/world.ts'
import { Camp } from './camp/camp.ts'
import { Crew } from './crew/hand.ts'
import { note, sighting, type Threat } from './crew/aim.ts'
import { Watch } from './crew/watch.ts'
import routes from './data/routes.json' with { type: 'json' }
import { Foam } from './draw/foam.ts'
import { Glow } from './draw/glow.ts'
import { Troupe } from './draw/troupe.ts'
import { clamp, ease, seeded } from './maths.ts'
import type { Fleet, Flock, Prey, Spot } from './pact.ts'
import { Peak } from './peak/peak.ts'
import { Barge, MOORED, type Gear } from './sea/barge.ts'
import { BERTH, Vessels, type Vessel } from './sea/fleet.ts'
import { Hulls } from './sea/hulls.ts'
import { Locals } from './sea/locals.ts'
import { Pursuit } from './sea/pursuit.ts'
import { Raids } from './sea/raids.ts'
import { Route } from './sea/route.ts'
import type { Omen, Sea, Ship } from './sea/ship.ts'
import { Skirmish } from './sea/skirmish.ts'
import { Bits } from './show/bits.ts'
import { Fx } from './show/fx.ts'
import { Kegs } from './show/kegs.ts'
import { Nets } from './show/nets.ts'
import { Pall } from './show/pall.ts'
import { Pens, type Anchor, type Kin, type Pen } from './show/pens.ts'
import { Snare } from './show/snare.ts'

const FOAM = { low: 220, medium: 380, high: 560, ultra: 700 } as const
const BITS = { low: 18, medium: 30, high: 44, ultra: 56 } as const
const HONK = 95
const BLAST = 5
const HORIZON = 430
const OFFING = 280
const DECK = 46
const CALM = 48
const NOBODY: readonly Prey[] = []
const RISEN = 0.7
const DREAD = { barge: 0.88, raid: 0.82, chase: 0.84, sail: 0.5, coast: 0.4 } as const

export class Hunt {
  readonly group = new Group()
  readonly fleet: Fleet
  readonly vessels: Vessels
  readonly watches: Watch[] = []
  readonly crew: Crew
  readonly nets: Nets
  readonly snare: Snare
  readonly pens: Pens
  readonly kegs: Kegs
  readonly barge: Barge
  readonly camp: Camp
  readonly peak: Peak
  readonly raids: Raids
  readonly pursuit: Pursuit
  readonly skirmish: Skirmish
  readonly troupe: Troupe
  readonly glow = new Glow(64)
  readonly foam: Foam
  readonly fx: Fx
  readonly hulls: Hulls
  readonly pall: Pall
  readonly #world: World
  readonly #sea: Sea
  readonly #off: (() => void)[] = []
  readonly #ships: Ship[]
  readonly #cages = new Map<Vessel, Pen>()
  readonly #boat = { x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 0, near: false }
  readonly #view = { x: 0, z: 0, fx: 0, fz: -1 }
  readonly #foe = sighting()
  #flock: Flock | null = null
  #locals: Locals | null = null
  #time = 0

  private constructor(world: World, troupe: Troupe, seed: number) {
    const { engine, physics } = world
    const { tier } = engine.ctx.quality
    const random = seeded(seed)
    this.#world = world
    this.troupe = troupe
    this.foam = new Foam(FOAM[tier], (xz) => (engine.maps.heightAt(xz) as any).negate())
    this.fx = new Fx(world, this.foam, random)
    const { water, ctx } = engine
    const height = (x: number, z: number) => water.height(x, z, this.#time)
    const floor = { water: height, ground: (x: number, z: number) => ctx.ground.height(x, z) }
    this.#sea = { height }
    this.fx.bits = new Bits(troupe, BITS[tier], floor, random, (x, y, z, power) => this.fx.splash(x, y, z, power))
    this.hulls = new Hulls(physics)
    this.pall = new Pall(engine.sky)
    this.crew = new Crew(troupe, this.fx, random, floor.ground)
    this.nets = new Nets(troupe, this.fx, floor, random)
    this.snare = new Snare(world, physics, this.nets, this.fx)
    this.raids = new Raids(random)
    this.pens = new Pens(troupe, this.fx, random, (pen, kin) => this.#freed(pen, kin))
    this.vessels = new Vessels(troupe, this.glow, this.fx, this.hulls, {
      rammed: (vessel, power, at) => this.#rammed(vessel, power, at),
      omen: (vessel, omen) => this.#omen(vessel, omen),
      room: (ship, x, z, yaw, later) => (this.#meets(x, z, BERTH, later) ? 0 : this.pursuit.room(ship, x, z, yaw, later))
    })
    const loops = { north: new Route(routes.north, true), wind: new Route(routes.wind, true), towers: new Route(routes.towers, true) }
    const ways = { north: new Route(routes.north_in, false), wind: new Route(routes.wind_in, false), towers: new Route(routes.towers_in, false) }
    const north = this.vessels.launch({ id: 'patrol-north', kind: 'patrol', route: loops.north, entry: ways.north, start: 40, cruise: 5.4 }, 'patrol0', 11)
    const wind = this.vessels.launch({ id: 'patrol-wind', kind: 'patrol', route: loops.wind, entry: ways.wind, start: 120, cruise: 4.4, coastal: true }, 'patrol1', 23)
    const towers = this.vessels.launch({ id: 'patrol-towers', kind: 'patrol', route: loops.towers, entry: ways.towers, start: 40, cruise: 5.6 }, 'patrol2', 37)
    const first = this.vessels.launch({ id: 'chaser-north', kind: 'chaser', route: loops.north, entry: ways.north, start: 10, side: 9, cruise: 5.4 }, 'chaser0', 41)
    const second = this.vessels.launch({ id: 'chaser-towers', kind: 'chaser', route: loops.towers, entry: ways.towers, start: 10, side: -9, cruise: 5.6 }, 'chaser1', 53)
    first.ship.leader = north.ship
    second.ship.leader = towers.ship
    for (const vessel of this.vessels.list) this.watches.push(new Watch(vessel, this.crew, this.nets, this.fx, random, (net, x, y, z) => this.snare.try(net, x, y, z)))
    for (const [vessel, kin] of [[north, 'cub'], [wind, 'cub'], [towers, 'brasa']] as const) this.#cages.set(vessel, this.pens.add({ id: vessel.ship.id, kin, size: 1.05, coat: 'patrol0', anchor: () => this.#deck(vessel) }))
    this.#ships = this.vessels.list.map(({ ship }) => ship)
    this.pursuit = new Pursuit(routes.chase, [first, second, north].map((vessel) => ({ vessel, watch: this.#watchOf(vessel)! })), {
      sees: (x, z, reach) => troupe.sight.sees(x, 6, z, reach),
      away: (x, z) => Math.hypot(ctx.camera.position.x - x, ctx.camera.position.z - z),
      meets: (x, z, reach, later) => this.#meets(x, z, reach, later) || this.vessels.crosses(wind, x, z, reach, later)
    })
    this.skirmish = new Skirmish([[first, north], [second, towers]].map(([hound, leader]) => ({ hound, leader, watch: this.#watchOf(hound)! })), floor.ground, random)
    this.kegs = new Kegs(troupe, this.fx, random)
    const gear: Gear = { world, troupe, glow: this.glow, fx: this.fx, crew: this.crew, nets: this.nets, pens: this.pens, kegs: this.kegs, random, caught: (net, x, y, z) => this.snare.try(net, x, y, z), brake: (keep) => this.#brake(keep) }
    this.barge = new Barge(gear)
    this.pens.total++
    this.camp = new Camp(gear, (x, y, z) => this.#saved('camp-cub', 'cub', x, y, z))
    this.peak = new Peak({ world, troupe, fx: this.fx, crew: this.crew, glow: this.glow, random, brake: gear.brake })
    this.fleet = { quarries: this.raids.enlist(this.#ships) }
    this.#off.push(
      ctx.events.on('horn', () => this.#honk()),
      physics.attach({ blast: (at, radius, power) => this.#blast(at, radius, power) })
    )
    this.group.add(troupe.crowd.mesh, this.glow.mesh, this.foam.mesh)
    this.group.name = 'hunt'
  }

  static async create(world: World, seed = Math.floor(Math.random() * 2 ** 31)) {
    const troupe = await Troupe.open(world.engine.ctx, new Group())
    const hunt = new Hunt(world, troupe, seed)
    await hunt.peak.write(hunt.group, rest)
    return hunt
  }

  meet(flock: Flock) {
    if (this.#flock === flock) return
    this.#flock = flock
    this.pens.meet(flock)
    this.camp.meet(flock)
    ;(this.#world.wings as any)?.beasts?.meet?.(this.fleet)
  }

  get flock() {
    return this.#flock
  }

  chase() {
    const { x, z } = this.#world.engine.ctx.car.position
    if ((this.#world.wings as any)?.beasts?.clash?.on) return false
    this.skirmish.stop()
    if (!this.pursuit.open(this.#flock, x, z)) return false
    for (const { vessel } of this.pursuit.hounds) this.#refill(vessel)
    return true
  }

  #meets(x: number, z: number, reach: number, later: number) {
    return (this.#locals ??= Locals.of(this.#world.regions))?.near(x, z, reach, this.#time + later) ?? false
  }

  #watchOf(vessel: Vessel) {
    return this.watches.find((watch) => watch.vessel === vessel)
  }

  #refill(vessel: Vessel) {
    const pen = this.#cages.get(vessel)
    if (pen) this.pens.refill(pen)
  }

  update({ dt, time }: Frame) {
    const { engine, paused } = this.#world
    const { camera, car } = engine.ctx
    this.#time = time
    if (!this.#flock) {
      const flock = (this.#world.wings as any)?.beasts?.flock as Flock | undefined
      if (flock) this.meet(flock)
    }
    const boat = this.#boat
    boat.x = car.position.x
    boat.y = car.position.y
    boat.z = car.position.z
    boat.vx = car.velocity.x
    boat.vz = car.velocity.z
    boat.speed = Math.hypot(boat.vx, boat.vz)
    boat.near = this.snare.left <= 0 && !this.#world.vehicle.wrecked && !paused
    const view = this.#view
    view.x = camera.position.x
    view.z = camera.position.z
    const e = camera.matrixWorld.elements
    view.fx = -e[8]
    view.fz = -e[10]
    this.fx.begin(time)
    this.glow.begin(camera.position, this.troupe.sight)
    this.foam.eye.x = view.x
    this.foam.eye.z = view.z
    const prey = this.#flock?.prey ?? NOBODY
    const { raids, pursuit, skirmish } = this
    const clash = !!(this.#world.wings as any)?.beasts?.clash?.on
    skirmish.step(dt, this.#flock, clash || raids.now !== null || pursuit.state !== 'idle' || (!skirmish.on && raids.wait < CALM), view)
    if (!skirmish.on) raids.step(dt, this.#ships, this.#flock, view, clash || paused || pursuit.state !== 'idle')
    pursuit.step(dt)
    const aboard = Math.hypot(MOORED.x - boat.x, MOORED.z - boat.z) < DECK
    this.pall.step(dt, boat.x, boat.z, !!car.afloat || aboard, car.airborne && !aboard, this.#menace(boat.x, boat.z))
    const raid = this.raids.now
    const raider = raid ? this.#raider(raid.ship, raid.kin) : null
    if (raid) raid.held = !!raider?.prey && this.nets.holds(raider.prey)
    for (const watch of this.watches) {
      const { vessel } = watch
      const { ship } = vessel
      watch.raider = raid?.ship === ship ? raider : null
      watch.step(dt, time, prey, boat, this.glow)
      this.vessels.search(vessel, dt, time, watch.seen ?? (ship.kind === 'patrol' && Math.hypot(boat.x - ship.x, boat.z - ship.z) < 70 ? boat : null))
    }
    this.vessels.step(dt, time, this.#sea, car, camera.position)
    for (const { ship } of this.vessels.list) if (ship.mode === 'away' && ship.age > ship.wait) this.#return(ship)
    this.barge.step(dt, time, prey, boat, camera.position)
    this.camp.step(dt, time, boat, camera.position)
    this.peak.step(dt, time, boat, camera.position)
    if (this.kegs.touch(boat)) this.#brake(0.95)
    this.kegs.step(dt, time)
    this.pens.step(dt, time, boat, camera.position)
    this.crew.step(dt, time, this.#sea, camera.position)
    this.nets.step(dt, time)
    this.snare.step(dt, time)
    this.fx.bits!.step(dt)
    this.hulls.follow()
    this.foam.flush()
    this.glow.end()
    this.troupe.draw(camera)
  }

  #menace(x: number, z: number) {
    if (closed(x, z)) return 0
    let most = DREAD.barge * (1 - ease((Math.hypot(MOORED.x - x, MOORED.z - z) - 100) / 165))
    const chase = this.skirmish.on || this.pursuit.state === 'run'
    for (const { ship } of this.vessels.list) {
      if (ship.mode === 'away' || (ship.lent && !chase)) continue
      const hot = ship.mode === 'wreck' || this.raids.now?.ship === ship
      if (ship.coastal && !hot && !ship.lent) continue
      const dread = ship.lent ? DREAD.chase : hot ? (ship.coastal ? DREAD.coast : DREAD.raid) : DREAD.sail
      most = Math.max(most, dread * (1 - ease((Math.hypot(ship.x - x, ship.z - z) - (hot || ship.lent ? 210 : 80)) / 140)))
    }
    return most
  }

  #deck({ ship, player }: Vessel): Anchor {
    const [x, y, z] = player.model.marks.cage
    const at = player.point(x, y, z, anchor)
    anchor.x = at.x
    anchor.y = at.y
    anchor.z = at.z
    anchor.yaw = ship.yaw + Math.PI
    anchor.pitch = -ship.pitch
    anchor.roll = -ship.roll
    anchor.vx = ship.vx
    anchor.vz = ship.vz
    anchor.there = ship.mode !== 'away' && ship.dawn > RISEN
    return anchor
  }

  #raider(ship: Ship, kin: string): Threat | null {
    let best: Prey | null = null
    let most = 260
    for (const prey of this.#flock?.prey ?? NOBODY) {
      if (prey.kin !== kin) continue
      const away = Math.hypot(prey.x - ship.x, prey.y - ship.y, prey.z - ship.z)
      if (away >= most) continue
      most = away
      best = prey
    }
    return best && note(this.#foe, best, most)
  }

  #return(ship: Ship) {
    const { position } = this.#world.engine.ctx.camera
    let lead = 0
    let dawn = 1
    for (; lead <= OFFING; lead += OFFING / 2) {
      const at = ship.entry.at(-lead, here)
      const away = Math.hypot(at.x - position.x, at.z - position.z)
      if (away > 140 && !this.troupe.sight.sees(at.x, 6, at.z, 26)) break
      if (away <= HORIZON) continue
      dawn = 0
      break
    }
    if (lead > OFFING) return
    ship.enter(lead, dawn)
    const vessel = this.vessels.list.find((one) => one.ship === ship)!
    this.#watchOf(vessel)?.back()
    this.#refill(vessel)
  }

  #brake(keep: number) {
    if (this.#world.paused) return
    const { body } = this.#world.vehicle
    const v = body.linvel()
    body.setLinvel({ x: v.x * keep, y: v.y, z: v.z * keep }, true)
  }

  #honk() {
    const { x, z } = this.#boat
    this.barge.honk(this.#boat)
    this.peak.honk(this.#world.engine.ctx.car.position)
    for (const watch of this.watches) if (Math.hypot(watch.vessel.ship.x - x, watch.vessel.ship.z - z) < HONK) watch.honk()
  }

  #blast(at: Spot, radius: number, power: number) {
    const reach = radius + BLAST
    this.barge.blast(at.x, at.y, at.z, radius + 2)
    this.camp.blast(at.x, at.y, at.z, radius + 2)
    this.kegs.blast(at.x, at.y, at.z, radius + 1)
    for (const { ship } of this.vessels.list) {
      if (ship.mode === 'away') continue
      const side = ship.local(at.x, at.z, local)
      const away = Math.hypot(Math.max(0, Math.abs(side.x) - ship.beam), Math.max(0, Math.abs(side.z) - ship.half))
      if (away < reach && Math.abs(at.y - ship.y) < 14) ship.hit('bomb', at, clamp(0.5 + (1 - away / reach) * 0.9 + power * 0.02, 0.4, 1.6))
    }
  }

  #rammed(vessel: Vessel, power: number, at: Spot) {
    const { ship } = vessel
    ship.hit('ram', at, power)
    this.#watchOf(vessel)?.rammed()
    const pen = this.#cages.get(vessel)
    if (pen) this.pens.burst(pen, ship.vx + this.#boat.vx * 0.3, 2 + power * 2, ship.vz + this.#boat.vz * 0.3)
    if (ship.mode === 'wreck' && !this.fx.reduced()) tempo.slow(0.35, 0.45, 0.08, 0.35)
  }

  #freed(pen: Pen, kin: Kin) {
    this.#saved(pen.id, kin, pen.x, pen.y, pen.z)
  }

  #saved(id: string, kin: Kin, x: number, y: number, z: number) {
    const { found, total } = this.pens
    found.add(id)
    this.#world.engine.ctx.events.emit('rescue', { id, kin, found: found.size, total, position: { x, y, z } })
  }

  #omen(vessel: Vessel, { kind, power, x, y, z }: Omen) {
    const { fx } = this
    const { ship } = vessel
    const watch = this.#watchOf(vessel)
    if (kind === 'ram') {
      fx.planks(x, y, z, Math.round(5 + power * 8), 0.8 + power * 0.5, ship.vx, ship.vz)
      fx.pop(x, y + 0.6, z, 1.2 + power)
      fx.splash(x, 0.2, z, 0.8 + power)
      fx.rags(ship.x, ship.y + ship.height * 0.42, ship.z, ship.kind === 'patrol' ? 5 : 2, ship.vx, ship.vz)
      fx.sound('hull', x, y, z, 0.7 + power * 0.3, 1.05)
      fx.sound('thump', x, y, z, 0.8, 0.8)
      fx.shake(x, z, 0.35 + power * 0.3, 24)
    } else if (kind === 'burst') {
      fx.burst(x, Math.max(y, 1.4), z, (1.1 + power * 0.5) * (1 + clamp((fx.away(x, z) - 90) / 220) * 1.2))
      fx.planks(x, y + 0.6, z, 7, 1 + power * 0.3)
      fx.sound('thump', x, y, z, 1, 0.55, 40)
      fx.sound('hull', x, y, z, 0.7, 0.9, 40)
      fx.shake(x, z, 0.5, 60)
    } else if (kind === 'bolt') {
      for (let i = 0; i < 9; i++) fx.ember(x, y, z, Math.cos(i * 0.7) * 4, 1.5 + (i % 3) * 1.6, Math.sin(i * 0.7) * 4)
      for (let i = 0; i < 3; i++) fx.puff(i ? 'smoke' : 'soot', x + i - 1, y + i * 0.6, z, 0.9 + power * 0.5, 1.5, ship.vx * 0.6, 2.2, ship.vz * 0.6)
      fx.rags(ship.x, ship.y + ship.height * 0.6, ship.z, ship.kind === 'patrol' ? 4 : 2, ship.vx, ship.vz)
      fx.planks(x, y, z, 4, 0.6 + power * 0.3, ship.vx, ship.vz)
      fx.sound('hull', x, y, z, 0.7, 1.15, 30)
      fx.shake(x, z, 0.4 * power, 60)
      watch?.zapped(power, { x, y, z })
    } else if (kind === 'crack') {
      fx.sound('hull', x, y + 4, z, 0.9, 0.8, 40)
      fx.sound('creak', x, y + 4, z, 1, 0.7, 40)
      fx.planks(ship.x, ship.y + 5, ship.z, 7, 0.6, ship.vx, ship.vz)
      const pen = this.#cages.get(vessel)
      if (pen) this.pens.burst(pen, ship.vx, 3, ship.vz)
    } else if (kind === 'fall') {
      fx.splash(x, 0, z, 2.2 * power)
      fx.planks(x, y + 1, z, 9, 1, ship.vx, ship.vz)
      fx.sound('hull', x, y, z, 1, 0.75, 40)
      fx.sound('splash', x, y, z, 1, 0.7, 40)
      fx.shake(x, z, 0.4, 50)
      watch?.rescue()
    } else if (kind === 'jump') watch?.jump(power)
    else if (kind === 'under') {
      fx.splash(ship.x, 0, ship.z, 2.4 * power)
      fx.sound('splash', ship.x, 0, ship.z, 0.9, 0.6, 40)
      fx.sound('sinking', ship.x, 0, ship.z, 1, 1, 40)
    } else if (kind === 'gone') {
      for (let i = 0; i < 4; i++) fx.foam(ship.x, ship.z, 1.4 + i * 1.1, 2.4 + i * 0.4, -0.8, 1, i * 1.7, i * 0.22)
      fx.sound('ball', ship.x, 0, ship.z, 1, 0.3, 30)
      fx.bits!.toss('bucket', ship.x, 0.3, ship.z, 0, 4.5, 0, 1.3, 18)
      this.#world.engine.ctx.events.emit('sunk', { id: ship.id, by: ship.cause, position: { x: ship.x, y: 0, z: ship.z } })
    }
  }

  dispose() {
    for (const off of this.#off) off()
    this.pall.dispose()
    this.snare.dispose()
    this.barge.dispose()
    this.camp.dispose()
    this.peak.dispose()
    this.hulls.dispose()
    this.foam.dispose()
    this.glow.dispose()
    this.troupe.dispose()
    this.group.removeFromParent()
  }
}

const anchor = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vz: 0, there: true }
const local = { x: 0, z: 0 }
const here = { x: 0, z: 0, yaw: 0 }
