import type { World } from '../../world/world.ts'
import type { StaticSpec } from '../../physics/shapes.ts'
import { Bell, Chase, Follow, SHY, drill, sighting, spy, type Boat, type Threat } from '../crew/aim.ts'
import type { Crew, Hand, Host } from '../crew/hand.ts'
import { Sling } from '../crew/sling.ts'
import type { Solid } from '../draw/pack.ts'
import { HALO, POOL, type Glow } from '../draw/glow.ts'
import type { Player, Troupe } from '../draw/troupe.ts'
import { clamp, settle, swept, wrap, type Random } from '../maths.ts'
import type { Prey } from '../pact.ts'
import type { Fx } from '../show/fx.ts'
import type { Keg, Kegs, Shelf } from '../show/kegs.ts'
import { Searchlight } from '../show/light.ts'
import type { Net, Nets } from '../show/nets.ts'
import type { Anchor, Pen, Pens } from '../show/pens.ts'
import { turned } from './hulls.ts'

export interface Gear {
  readonly world: World
  readonly troupe: Troupe
  readonly glow: Glow
  readonly fx: Fx
  readonly crew: Crew
  readonly nets: Nets
  readonly pens: Pens
  readonly kegs: Kegs
  readonly random: Random
  caught(net: Net, x: number, y: number, z: number): boolean
  brake(keep: number): void
}

export interface Rider extends Boat {
  readonly speed: number
}

export const MOORED = { x: -545, z: -189, yaw: (145 * Math.PI) / 180 } as const
const DECK = 1.6
const BARRELS = 10
const HALF = 23.6
const BEAMY = 9.3
const RUN = 5.4
const FLEE = 9
const DIVE = 3.4
const HOME = 95
const AWAY = 24
const FAR = 1500
const LAMP = [1, 0.62, 0.22] as const
const LAMPS = ['gateL', 'gateR', 'exitL', 'exitR'] as const
const TOWERS = [['towerALamp', 0, 1], ['towerBLamp', 2.4, -1]] as const
const POSTS = [['turretA', 'pouchA', 'shooterA'], ['turretB', 'pouchB', 'shooterB']] as const

export function placed(solid: Solid, x: number, y: number, z: number, yaw: number, surface: StaticSpec['surface']): StaticSpec {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const [ax, ay, az] = solid.at ?? [0, 0, 0]
  const own = solid.turn ? turned(solid.turn[0], solid.turn[1], solid.turn[2]) : { x: 0, y: 0, z: 0, w: 1 }
  const h = Math.sin(yaw / 2)
  const w = Math.cos(yaw / 2)
  return {
    shape: 'box',
    at: [x + ax * c + az * s, y + ay, z - ax * s + az * c],
    half: solid.half!,
    quat: [w * own.x + h * own.z, w * own.y + h * own.w, w * own.z - h * own.x, w * own.w - h * own.y],
    surface
  } as StaticSpec
}

export class Barge {
  readonly player: Player
  readonly host: Host
  readonly slings: Sling[] = []
  readonly hands: Hand[] = []
  readonly pens: Pen[] = []
  readonly kegs: Keg[] = []
  boarded = false
  visits = 0
  away = Infinity
  readonly #gear: Gear
  readonly #captain: Hand
  readonly #lookout: Hand
  readonly #shooters: Hand[] = []
  readonly #solids: number[]
  readonly #bell: Bell
  readonly lights = TOWERS.map(([, late]) => new Searchlight(74, late, { wide: 1.05 }))
  readonly #seen = sighting()
  #prey: Threat | null = null
  #rival: Rider | null = null
  readonly #ship = { x: MOORED.x, y: 0, z: MOORED.z, yaw: MOORED.yaw, pitch: 0, roll: 0, vx: 0, vz: 0, speed: 0, mode: 'moored' }
  readonly #anchor = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vz: 0, there: true }
  readonly #gaze = { x: 0, y: 0, z: 0 }
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #cools = [4, 7]
  #grudge = 4
  #alarm = 0
  #left = 0
  #lost = 0
  #puff = 0
  #jolt = 0

  constructor(gear: Gear) {
    this.#gear = gear
    const { troupe, crew, nets, fx, random, pens, kegs, world } = gear
    const { solids } = troupe.pack.meta.kinds.barge
    this.player = troupe.cast('barge', 'barge', { far: FAR, fine: 120 })
    this.player.at(MOORED.x, 0, MOORED.z, MOORED.yaw)
    this.player.aim()
    this.host = { ship: this.#ship, player: this.player }
    this.#bell = new Bell(fx)
    this.#solids = world.physics.addStatics(solids.filter((solid) => solid.half).map((solid) => placed(solid, MOORED.x, 0, MOORED.z, MOORED.yaw, 'wood')))
    this.#captain = crew.hire('captain', { vessel: this.host, mark: 'captain', bone: 'hull', turn: Math.PI })
    this.#lookout = crew.hire('lookout', { vessel: this.host, mark: 'towerA', bone: 'hull', turn: 0 })
    POSTS.forEach(([turret, pouch, mark], i) => {
      const hand = crew.hire('shooter', { vessel: this.host, mark, bone: 'hull', turn: 0 })
      this.#shooters.push(hand)
      this.slings.push(new Sling({ player: this.player, turret, pouch, mark: turret, size: 1.3 }, nets, fx, random, (net, x, y, z) => gear.caught(net, x, y, z)))
      this.slings[i].turn = i ? 2.4 : 0
    })
    this.hands.push(this.#captain, this.#lookout, ...this.#shooters)
    for (const [name, kin, hung] of [['A', 'cub', false], ['B', 'cub', false], ['C', 'brasa', true]] as const) this.pens.push(pens.add({ id: `barge-${name.toLowerCase()}`, kin, size: hung ? 1 : 1.05, coat: 'barge', hung, anchor: () => this.#hold(`cage${name}`, hung) }))
    const { ground } = world.engine.ctx
    const { water } = world.engine
    const shelf: Shelf = { solid: (x, z) => this.floor(x, z) ?? ground.height(x, z), water: (x, z) => water.height(x, z, fx.time) }
    for (let i = 0; i < BARRELS; i++) {
      const [x, y, z] = this.player.model.marks[`barrel${i}`]
      const at = this.player.point(x, y, z, this.#spot)
      this.kegs.push(kegs.add({ x: at.x, y: at.y, z: at.z, yaw: i * 1.7 }, 'barge', shelf))
    }
  }

  local(x: number, z: number) {
    const dx = x - MOORED.x
    const dz = z - MOORED.z
    const c = Math.cos(MOORED.yaw)
    const s = Math.sin(MOORED.yaw)
    return { x: dx * c - dz * s, z: dx * s + dz * c }
  }

  floor(x: number, z: number) {
    const at = this.local(x, z)
    if (Math.abs(at.x) > 9.7 || Math.abs(at.z) > 23.2) return null
    if (at.z > 11.6 && Math.abs(at.x) < 4.2) return null
    return DECK
  }

  #hold(mark: string, hung: boolean): Anchor {
    const { player } = this
    const [x, y, z, yaw] = player.model.marks[mark]
    const at = hung ? player.follow(player.bone('crane'), x, y, z, this.#spot) : player.point(x, y, z, this.#spot)
    const anchor = this.#anchor
    anchor.x = at.x
    anchor.y = at.y
    anchor.z = at.z
    anchor.yaw = MOORED.yaw + yaw + (hung ? Math.PI / 2 : 0)
    anchor.there = this.away < 500
    return anchor
  }

  step(dt: number, time: number, prey: readonly Prey[], car: Rider, eye: { x: number; y: number; z: number }) {
    const { player } = this
    const far = Math.hypot(car.x - MOORED.x, car.z - MOORED.z)
    this.away = Math.hypot(eye.x - MOORED.x, eye.z - MOORED.z)
    if (this.away > FAR) return
    this.#limbs(dt, time, clamp((far - 70) / 60))
    this.#lamps(dt, time)
    if (this.away < 330) {
      const at = this.local(car.x, car.z)
      const deck = car.y > 0.9 && car.y < 9 && Math.abs(at.x) < BEAMY && Math.abs(at.z) < HALF + 1
      if (deck && !this.boarded) {
        this.visits++
        this.#bell.ring()
      }
      this.boarded = deck
      if (deck) this.#smash(car)
      this.#watch(dt, time, prey, car, far)
      this.#people(dt, car, deck)
    } else this.#prey = this.#rival = null
    this.#mend(dt, far)
    player.line = 0
  }

  #limbs(dt: number, time: number, loose: number) {
    const { player } = this
    const ship = this.#ship
    ship.y = Math.sin(time * 0.7) * 0.12 * loose
    ship.pitch = Math.sin(time * 0.53) * 0.006 * loose
    ship.roll = Math.sin(time * 0.61) * 0.012 * loose
    this.#jolt *= Math.exp(-dt * 1.4)
    player.at(MOORED.x, ship.y, MOORED.z, MOORED.yaw, ship.pitch, ship.roll)
    if (this.away > 700) return
    player.fill = 0.55 + Math.sin(time * 0.8) * 0.18
    player.gust = 0.16
    player.turn(player.bone('crane'), 0, Math.sin(time * 0.19) * 0.32 + Math.sin(time * 5) * this.#jolt * 0.1, Math.sin(time * 9) * this.#jolt * 0.03)
    player.turn(player.bone('flag'), 0, 0.5 + Math.sin(time * 1.1) * 0.3, 0)
    this.#puff -= dt
    if (this.#puff > 0 || this.away > 300) return
    this.#puff = 0.5 + this.#gear.random() * 0.5
    const [x, y, z] = player.model.marks.chimney
    const at = player.point(x, y, z, this.#spot)
    this.#gear.fx.puff('smoke', at.x, at.y, at.z, 0.42 + this.#gear.random() * 0.32, 2.4, 0.7, 1.8, 0.2)
  }

  #lamps(dt: number, time: number) {
    if (this.away > 760) return
    const { glow } = this.#gear
    const { player } = this
    const wide = this.away > 260 ? 2 : 1.4
    for (const name of LAMPS) {
      const [x, y, z] = player.model.marks[name]
      const at = player.point(x, y, z, this.#spot)
      glow.add(HALO, at.x, at.y, at.z, 1.5 * wide, ...LAMP)
      if (this.away < 220) glow.add(POOL, at.x, name.startsWith('gate') ? 0.5 : 4.62, at.z, 2.4, LAMP[0] * 0.6, LAMP[1] * 0.6, LAMP[2] * 0.6)
    }
    for (let k = 0; k < TOWERS.length; k++) {
      const [name, late, way] = TOWERS[k]
      const light = this.lights[k]
      const [x, y, z] = player.model.marks[name]
      const at = player.point(x, y, z, this.#spot)
      glow.add(HALO, at.x, at.y, at.z, 1.7 * wide, ...LAMP)
      light.aim(dt, at.x, at.y, at.z, this.#prey ?? (this.#rival && k === 0 ? this.#rival : null), way * time * 0.34 + late)
      light.draw(glow, at.x, at.y, at.z, 1, this.away < 420)
    }
  }

  #smash(car: Rider) {
    const { pens, brake } = this.#gear
    for (const pen of this.pens) {
      if (pen.open || swept(car, pen.x, pen.z) > 1.3 * pen.size + 1.3) continue
      pens.burst(pen, car.vx * 0.35, 2.5 + car.speed * 0.06, car.vz * 0.35)
      brake(0.86)
      this.#jolt = 1
    }
  }

  blast(x: number, y: number, z: number, reach: number) {
    if (Math.hypot(x - MOORED.x, z - MOORED.z) > HALF + reach + 4) return
    const { pens, fx, random } = this.#gear
    for (const pen of this.pens) if (!pen.open && Math.hypot(pen.x - x, pen.y + 1 - y, pen.z - z) < reach) pens.burst(pen, (pen.x - x) * 0.6, 4, (pen.z - z) * 0.6)
    fx.planks(x, Math.max(y, 0.6), z, 8, 1)
    this.#jolt = 1
    for (const hand of this.hands) {
      if (hand.stay === 'aboard' && Math.hypot(hand.x - x, hand.y - y, hand.z - z) < reach + 5) this.#dive(hand, 1.3 + random() * 0.4)
      else hand.force('panic', 2 + random())
    }
  }

  honk(car: Rider) {
    if (this.#captain.stay !== 'aboard' || Math.hypot(car.x - MOORED.x, car.z - MOORED.z) > HOME) return
    this.#aim(car)
    this.#captain.gaze = this.#gaze
    this.#captain.force('fist', 3)
    this.#gear.fx.grumble(this.#captain.x, this.#captain.y + 1.5, this.#captain.z, 1)
  }

  #aim({ x, y, z }: { x: number; y: number; z: number }) {
    this.#gaze.x = x
    this.#gaze.y = y
    this.#gaze.z = z
  }

  #watch(dt: number, time: number, prey: readonly Prey[], car: Rider, far: number) {
    const { glow, random, fx } = this.#gear
    const target = spy(prey, MOORED.x, 4, MOORED.z, this.#seen)
    this.#prey = target
    this.#rival = far > 34 && far < 120 ? car : null
    const before = this.#alarm
    this.#alarm = Math.max(0, this.#alarm + (target ? dt : -dt * 0.6))
    if (target) {
      this.#left = 1.4
      if (before === 0) this.#bell.ring()
    } else this.#left -= dt
    this.#bell.step(dt, MOORED.x, 6, MOORED.z)
    this.#grudge -= dt
    this.slings.forEach((sling, i) => {
      const hand = this.#shooters[i]
      const manned = hand.stay === 'aboard'
      sling.step(dt, time, MOORED.yaw, manned, glow)
      this.#cools[i] -= dt
      if (!manned || !sling.ready) return
      if (target?.prey && this.#alarm > 0.7 && this.#cools[i] < 0) {
        if (sling.aim(new Follow(target.prey))) this.#cools[i] = 5 + random() * 4
      } else if (!target && car.near && !this.boarded && far > 30 && this.#grudge < 0 && far < SHY + 10) {
        if (!sling.aim(new Chase(car))) return
        this.#grudge = 9 + random() * 8
        this.#aim(car)
        this.#captain.gaze = this.#gaze
        this.#captain.force('shout', 1.6)
        fx.grumble(this.#captain.x, this.#captain.y + 1.5, this.#captain.z)
      }
    })
    this.#act(target, far, car)
  }

  #act(target: Threat | null, far: number, car: Rider) {
    const alert = target !== null || this.#left > 0
    const close = target !== null && target.away < 60
    const curious = !alert && far < 60
    if (target) this.#aim(target)
    else if (curious) this.#aim(car)
    this.#shooters.forEach((hand, i) => {
      if (hand.stay !== 'aboard') return
      if (!hand.locked) hand.gaze = alert || curious ? this.#gaze : null
      drill(hand, this.slings[i], close, alert)
    })
    for (const hand of [this.#captain, this.#lookout]) {
      if (hand.stay !== 'aboard' || (hand.locked && hand.gaze)) continue
      hand.gaze = alert || curious ? this.#gaze : null
      hand.play(close ? 'panic' : alert ? 'point' : curious ? (hand === this.#captain ? 'fist' : 'point') : 'watch')
    }
  }

  #people(dt: number, car: Rider, deck: boolean) {
    for (const hand of this.hands) {
      if (hand === this.#lookout) {
        if (deck && !hand.locked) hand.force('panic', 1)
        continue
      }
      const away = Math.hypot(hand.x - car.x, hand.z - car.z)
      if (hand.stay === 'aboard' && deck && away < FLEE + car.speed * 0.35) {
        hand.stay = 'land'
        hand.locked = null
        hand.gaze = null
        hand.play('run')
        this.#gear.fx.sound('leap', hand.x, hand.y, hand.z, 0.4, 1.5, 14)
      } else if (hand.stay === 'land') this.#flee(hand, dt, away, car)
    }
  }

  #flee(hand: Hand, dt: number, away: number, car: Rider) {
    const at = this.local(hand.x, hand.z)
    const side = Math.abs(at.x) > 1.5 ? Math.sign(at.x) : Math.sign(this.local(car.x, car.z).x) * -1 || 1
    if (Math.abs(at.x) > BEAMY - 0.9 || away < DIVE) {
      this.#dive(hand, away < DIVE ? 1.9 : 1, side)
      return
    }
    const goal = MOORED.yaw - (side * Math.PI) / 2
    hand.yaw = wrap(hand.yaw + wrap(goal - hand.yaw) * settle(12, dt))
    hand.x -= Math.sin(hand.yaw) * RUN * dt
    hand.z -= Math.cos(hand.yaw) * RUN * dt
    hand.y += (DECK - hand.y) * settle(8, dt)
    hand.pace = RUN
  }

  #dive(hand: Hand, power: number, side = Math.sign(this.local(hand.x, hand.z).x) || 1) {
    const { crew, fx, random } = this.#gear
    const c = Math.cos(MOORED.yaw)
    const s = Math.sin(MOORED.yaw)
    if (random() < 0.7) crew.float(hand.x + side * c * (6 + random() * 5), hand.z - side * s * (6 + random() * 5))
    crew.leap(hand, side, power)
    hand.vy = 8.2 + random()
    fx.sound('leap', hand.x, hand.y, hand.z, 0.5, 1.3 + random() * 0.4, 16)
  }

  #mend(dt: number, far: number) {
    const { crew, pens, kegs, troupe } = this.#gear
    this.#lost = far > HOME ? this.#lost + dt : 0
    if (this.#lost < AWAY) return
    if (this.away < 420 && troupe.sight.sees(MOORED.x, 6, MOORED.z, 34)) return
    this.#lost = -40
    crew.board(this.host)
    kegs.reset(this.kegs)
    for (const pen of this.pens) if (pen.open) pens.refill(pen)
  }

  dispose() {
    this.#gear.world.physics.removeStatics(this.#solids)
  }
}
