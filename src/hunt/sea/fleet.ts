import type { CarState } from '../../types.ts'
import type { Player, Troupe } from '../draw/troupe.ts'
import type { Glow } from '../draw/glow.ts'
import { HALO, POOL } from '../draw/glow.ts'
import { TAU, clamp, ease, mix, seeded, settle, toward, type Random } from '../maths.ts'
import type { Spot } from '../pact.ts'
import type { Fx } from '../show/fx.ts'
import { Searchlight } from '../show/light.ts'
import type { Hulls } from './hulls.ts'
import { Ship, type Omen, type Sea, type ShipSpec } from './ship.ts'

const LAMP = [1, 0.62, 0.22] as const
const CONTACT = 2.5
const GRAZE = 3
const WAKES = 460
const RAM = 9
const WAKE = 0.24
const KINDS = { patrol: { solids: 'patrol', far: 1100, fine: 95 }, chaser: { solids: 'chaser', far: 800, fine: 55 } } as const
const FLAMES = 9
const TORN = [0, 0.3, 0.46, 0.58] as const
const HALF = Math.SQRT1_2
const LEAKS = 210
const BEAMS = 58
const SHINE = [0.62, 0.58, 0.26] as const
const GLANCE = 0.4
const FORESEE = 22
const STRIDE = 1
const ROOMY = 3
const LATER = 0.02
export const BERTH = 20
const HELD = 0.08
const RUSH = 1.5
const HEFT = 2.6

export interface Vessel {
  readonly ship: Ship
  readonly player: Player
  readonly flames: readonly { player: Player; x: number; y: number; z: number; bone: number; size: number; order: number }[]
  readonly wounds: readonly Player[]
  readonly random: Random
  leak: number
  approach: number
  cool: number
  wake: number
  puff: number
  creak: number
  glance: number
  held: boolean
  rush: boolean
  readonly light: Searchlight
}

export interface FleetEvents {
  rammed(vessel: Vessel, power: number, at: Spot): void
  omen(vessel: Vessel, omen: Omen): void
  room(ship: Ship, x: number, z: number, yaw: number, later: number): number
}

export class Vessels {
  readonly list: Vessel[] = []
  readonly #troupe: Troupe
  readonly #glow: Glow
  readonly #fx: Fx
  readonly #hulls: Hulls
  readonly #events: FleetEvents
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #side = { x: 0, z: 0 }
  readonly #fix = { x: 0, z: 0, yaw: 0 }

  constructor(troupe: Troupe, glow: Glow, fx: Fx, hulls: Hulls, events: FleetEvents) {
    this.#troupe = troupe
    this.#glow = glow
    this.#fx = fx
    this.#hulls = hulls
    this.#events = events
  }

  launch(spec: ShipSpec, coat: string, seed: number) {
    const random = seeded(seed)
    const ship = new Ship(spec, random)
    const { solids, far, fine } = KINDS[spec.kind]
    const player = this.#troupe.cast(spec.kind, coat, { far, fine })
    const flames = this.#kindle(spec.kind, random)
    const wounds = Array.from({ length: spec.kind === 'patrol' ? 3 : 1 }, () => {
      const wound = this.#troupe.cast('wound', coat, { far: 340, fine: 46 })
      wound.hidden = true
      wound.scale = spec.kind === 'patrol' ? 1.05 : 0.62
      return wound
    })
    const vessel: Vessel = { ship, player, flames, wounds, random, leak: 0, approach: 0, cool: 0, wake: random() * WAKE, puff: random(), creak: 3 + random() * 6, glance: 0, held: false, rush: false, light: spec.kind === 'patrol' ? new Searchlight(BEAMS, random() * TAU) : new Searchlight(40, 0, { always: false, wide: 0.7 }) }
    this.#hulls.add(player, this.#troupe.pack.meta.kinds[solids].solids, () => ship.solid)
    this.list.push(vessel)
    return vessel
  }

  #kindle(kind: Ship['kind'], random: Random) {
    const { bones } = this.#troupe.pack.meta.kinds[kind]
    const names = bones.map(([name]) => name)
    const spots = kind === 'patrol' ? [[2.2, 7.6, -0.5, 'yard'], [-1.7, 8.2, -0.5, 'yard'], [1.6, 4.4, -0.7, 'foot'], [-2.0, 5.2, -0.6, 'yard'], [0.1, 1.0, 1.6, 'hull'], [-1.7, 1.8, 5.8, 'hull'], [1.7, 1.8, -5.2, 'hull'], [0.2, 3.2, -0.3, 'mast'], [1.9, 2.1, 6.6, 'hull']] : [[0.8, 4.0, -0.1, 'yard'], [-0.7, 3.3, -0.1, 'yard'], [0.1, 0.4, 1.0, 'hull'], [-0.4, 0.5, -1.8, 'hull'], [0.2, 0.7, 3.0, 'hull']]
    return spots.slice(0, FLAMES).map(([x, y, z, bone], i) => {
      const player = this.#troupe.cast('flame', 'fire', { far: 620, fine: 45 })
      player.hidden = true
      return { player, x: x as number, y: y as number, z: z as number, bone: Math.max(0, names.indexOf(bone as string)) * 8, size: (kind === 'patrol' ? 1.15 : 0.7) * (0.8 + random() * 0.6), order: i / spots.length }
    })
  }

  step(dt: number, time: number, sea: Sea, car: CarState, eye: { x: number; z: number }) {
    for (const vessel of this.list) {
      const { ship } = vessel
      const away = Math.hypot(ship.x - eye.x, ship.z - eye.z)
      ship.pace = car.afloat && ship.mode !== 'away' ? this.#mind(vessel, car) : 1
      if (ship.kind === 'chaser' && !ship.lent) ship.pace *= this.#yield(ship)
      if (ship.coastal && !ship.lent && ship.mode === 'sail') ship.pace *= this.#give(vessel, dt)
      ship.step(dt, sea, away < 420)
      if (ship.mode !== 'away') this.#touch(vessel, dt, car)
      for (const omen of ship.omens) this.#events.omen(vessel, omen)
      ship.omens.length = 0
      if (away < 420) this.#wake(vessel, dt, away)
      this.#show(vessel, dt, time, away)
    }
  }

  #mind({ ship }: Vessel, car: CarState) {
    const side = ship.local(car.position.x, car.position.z, this.#side)
    const ahead = -side.z - ship.half
    return ahead > -2 && ahead < 9 && Math.abs(side.x) < ship.beam + 2.4 ? 0.22 : 1
  }

  #yield(ship: Ship) {
    let pace = 1
    for (const { ship: other } of this.list) {
      if (other.kind !== 'patrol' || other.mode === 'away' || (ship.eager && other.route === ship.route)) continue
      const side = ship.local(other.x, other.z, this.#side)
      if (Math.abs(side.x) > 16 || Math.abs(side.z) > 34) continue
      pace = side.z < 0 ? Math.min(pace, 0.35) : 1.5
    }
    return pace
  }

  crosses({ ship }: Vessel, x: number, z: number, reach: number, later: number) {
    if (ship.mode !== 'sail') return false
    const at = ship.route.at(ship.s + ship.cruise * later, this.#fix)
    return Math.hypot(at.x - x, at.z - z) < reach
  }

  #room(ship: Ship, pace: number) {
    let least = ROOMY
    let first = FORESEE
    for (let t = STRIDE; t <= FORESEE; t += STRIDE) {
      const { x, z, yaw } = ship.route.at(ship.s + pace * t + (ship.speed - pace) * HEFT * (1 - Math.exp(-t / HEFT)), this.#fix)
      const room = this.#events.room(ship, x, z, yaw, t)
      if (room < ROOMY) first = Math.min(first, t)
      least = Math.min(least, room)
    }
    return least + first * LATER
  }

  #give(vessel: Vessel, dt: number) {
    const { ship } = vessel
    vessel.glance -= dt
    if (vessel.glance < 0) {
      vessel.glance = GLANCE
      const pace = ship.cruise * ship.haste
      const free = ROOMY + FORESEE * LATER
      const going = this.#room(ship, pace)
      const staying = going < free ? this.#room(ship, 0) : -Infinity
      const rushing = going < free && staying < free ? this.#room(ship, pace * RUSH) : -Infinity
      vessel.held = staying > going && staying >= rushing
      vessel.rush = rushing > going && !vessel.held
    }
    return vessel.held ? HELD : vessel.rush ? RUSH : 1
  }

  #touch(vessel: Vessel, dt: number, car: CarState) {
    const { ship } = vessel
    vessel.cool -= dt
    const side = ship.local(car.position.x, car.position.z, this.#side)
    const dx = Math.abs(side.x) - ship.beam
    const dz = Math.abs(side.z) - ship.half
    if (dx > 14 || dz > 14 || Math.abs(car.position.y - ship.y) > 5) {
      vessel.approach = 0
      return
    }
    const ox = Math.max(dx, 0)
    const oz = Math.max(dz, 0)
    const gap = Math.hypot(ox, oz) + Math.min(Math.max(dx, dz), 0)
    const c = Math.cos(ship.yaw)
    const s = Math.sin(ship.yaw)
    const vx = car.velocity.x - ship.vx
    const vz = car.velocity.z - ship.vz
    const lx = vx * c - vz * s
    const lz = vx * s + vz * c
    let nx = dx > dz ? Math.sign(side.x) : 0
    let nz = dx > dz ? 0 : Math.sign(side.z)
    if (ox > 0 && oz > 0) {
      const n = Math.hypot(ox, oz)
      nx = (Math.sign(side.x) * ox) / n
      nz = (Math.sign(side.z) * oz) / n
    }
    const closing = -(lx * nx + lz * nz)
    const own = closing - ((ship.vx * c - ship.vz * s) * nx + (ship.vx * s + ship.vz * c) * nz)
    vessel.approach = Math.max(closing > GRAZE ? Math.max(closing, own) : closing, vessel.approach - vessel.approach * 5 * dt)
    if (gap > CONTACT || vessel.cool > 0 || vessel.approach < RAM) return
    const power = clamp(0.35 + (vessel.approach - RAM) / 16, 0.35, 1.3)
    vessel.cool = 1.3
    vessel.approach = 0
    const at = { x: car.position.x - (nx * c + nz * s) * 1.6, y: ship.y + 1.1, z: car.position.z - (-nx * s + nz * c) * 1.6 }
    this.#events.rammed(vessel, power, at)
  }

  #wake(vessel: Vessel, dt: number, away: number) {
    const { ship, random } = vessel
    if (ship.speed < 1.2 || ship.mode === 'away' || away > WAKES) return
    vessel.wake -= dt * (away > 220 ? 0.5 : 1)
    if (vessel.wake > 0) return
    vessel.wake = WAKE
    const fx = this.#fx
    const big = ship.kind === 'patrol' ? 1 : 0.55
    const c = Math.cos(ship.yaw)
    const s = Math.sin(ship.yaw)
    const strong = clamp(ship.speed / 7)
    const put = (x: number, z: number, size: number, life: number, alpha: number, long: number, turn: number) => fx.foam(ship.x + x * c + z * s, ship.z - x * s + z * c, size, life, alpha, long, ship.yaw + turn)
    put((random() - 0.5) * 1.6 * big, ship.half + 0.6, (1.5 + random() * 0.9) * big, 5.5, 0.5 * strong + 0.12, 1, random() * TAU)
    for (const q of [1, -1]) {
      put(q * ship.beam * 0.72, -ship.half * 0.62, (1.05 + random() * 0.35) * big, 4.2, 0.62 * strong, 0.5, q * 0.42)
      if (random() < 0.55) put(q * (ship.beam + 0.5), ship.half * (random() * 1.2 - 0.3), (0.9 + random() * 0.5) * big, 3, 0.4 * strong, 0.55, q * 0.2)
    }
    if (away < 90) fx.spray.puff(ship.x - s * (ship.half - 0.6), ship.y + 0.3, ship.z - c * (ship.half - 0.6), c * (random() - 0.5) * 4, 2.4 + random(), -s * (random() - 0.5) * 4, 0.7 * big, 0.7)
  }

  #show(vessel: Vessel, dt: number, time: number, away: number) {
    const { ship, player, random } = vessel
    player.hidden = ship.mode === 'away'
    if (player.hidden) {
      for (const flame of vessel.flames) flame.player.hidden = true
      for (const wound of vessel.wounds) wound.hidden = true
      player.rip = 0
      return
    }
    player.at(ship.x, ship.y, ship.z, ship.yaw, ship.pitch, ship.roll)
    player.scale = ship.dawn < 1 ? Math.max(0.02, ease(ship.dawn)) : 1
    player.line = 0
    player.burn = ship.burn
    player.rip = toward(player.rip, TORN[Math.min(ship.scars.length, TORN.length - 1)], dt * 1.6)
    const drowned = ship.mode === 'wreck' ? clamp(1 - (ship.age - 7) / 1.4) : 1
    player.lamp = drowned
    if (away > 700) return
    const gust = Math.sin(time * 0.7 + ship.half) * 0.12 + Math.sin(time * 1.9 + ship.beam) * 0.06
    const wreck = ship.mode === 'wreck' ? ease((ship.age - 1) / 1.5) : 0
    player.fill = mix(0.62 + gust + clamp(ship.speed / 14) * 0.25, 0.1 + gust * 2, wreck)
    player.gust = 0.12 + wreck * 0.3
    this.#limbs(vessel, time, away)
    this.#hurt(vessel, dt, away)
    this.#burn(vessel, dt, time, away)
    if (drowned > 0.02) this.#lamps(vessel, time, away, drowned * ship.dawn)
    vessel.puff -= dt
    if (vessel.puff < 0 && away < 260 && ship.mode !== 'wreck') {
      vessel.puff = 0.55 + random() * 0.5
      const { chimney } = player.model.marks
      if (chimney) {
        const at = player.point(chimney[0], chimney[1], chimney[2], this.#spot)
        this.#fx.puff('smoke', at.x, at.y, at.z, 0.34 + random() * 0.26, 1.9, ship.vx * 0.5 + 0.4, 1.7, ship.vz * 0.5)
      }
    }
    if (ship.mode === 'wreck' && ship.age > 5.5 && away < 240) this.#bubble(vessel, away)
    vessel.creak -= dt
    if (vessel.creak < 0) {
      vessel.creak = 5 + random() * 8
      if (away < 60) this.#fx.sound(random() < 0.3 ? 'sail' : 'creak', ship.x, ship.y + 3, ship.z, 0.7, 0.95, 12)
    }
  }

  #hurt(vessel: Vessel, dt: number, away: number) {
    const { ship, player, wounds, random } = vessel
    const { scars } = ship
    if (scars.length) player.aim()
    for (let i = 0; i < wounds.length; i++) {
      const scar = scars[i]
      const wound = wounds[i]
      wound.hidden = !scar || away > 340
      if (wound.hidden) continue
      const at = player.point(scar.side * (ship.wide(scar.z) + 0.04), scar.y, scar.z, this.#spot)
      const s = scar.side > 0 ? -HALF : HALF
      wound.at(at.x, at.y, at.z, 0)
      wound.bind(player.q0 * HALF - player.q2 * s, player.q3 * s + player.q1 * HALF, player.q0 * s + player.q2 * HALF, player.q3 * HALF - player.q1 * s)
      wound.line = 0
    }
    if (!scars.length || ship.mode === 'wreck' || away > LEAKS) return
    vessel.leak -= dt
    if (vessel.leak > 0) return
    vessel.leak = 0.34 / scars.length + random() * 0.1
    const scar = scars[Math.floor(random() * scars.length)]
    const out = player.point(scar.side * (ship.wide(scar.z) + 0.35), scar.y + 0.5, scar.z + random() - 0.5, this.#spot)
    this.#fx.puff(random() < 0.7 ? 'steam' : 'smoke', out.x, out.y, out.z, 0.26 + random() * 0.24 + away * 0.002, 1.1 + random() * 0.5, ship.vx * 0.5 + 0.4, 2.2 + random() * 0.9, ship.vz * 0.5)
    this.#fx.foam(out.x, out.z, 0.8 + random() * 0.6, 2.2, 0.62, 1, random() * TAU)
  }

  #bubble(vessel: Vessel, away: number) {
    if (vessel.puff > 0) return
    const { ship, random } = vessel
    const late = clamp((ship.age - 5.5) / 6)
    vessel.puff = 0.26 - late * 0.15 + random() * 0.08
    const along = (random() - 0.5) * 1.7 * ship.half
    const across = (random() - 0.5) * 2 * ship.beam
    const c = Math.cos(ship.yaw)
    const s = Math.sin(ship.yaw)
    const x = ship.x + c * across - s * along
    const z = ship.z - s * across - c * along
    this.#fx.foam(x, z, 0.45 + random() * 0.9 + late * 0.5, 1 + random() * 0.8, -0.85, 1, random() * TAU)
    if (random() < 0.34) this.#fx.puff('steam', x, 0.25, z, 0.3 + random() * 0.45, 0.8, 0, 1.3, 0)
    if (away < 80) this.#fx.sound('ball', x, 0, z, 0.3, 0.5 + random() * 0.55, 14, 0.14)
  }

  #limbs({ ship, player }: Vessel, time: number, away: number) {
    const { roll, pitch, lean } = ship
    const down = ship.topple
    const swing = Math.sin(time * 1.3 + ship.half * 3) * 0.05
    if (ship.kind === 'patrol') {
      const top = player.bone('top')
      player.turn(top, down * 0.18, down * lean * 0.2, -down * lean - roll * 0.06)
      player.turn(player.bone('yard'), 0, swing * 1.6 + down * 0.3, swing * 0.5 + down * lean * 0.45)
      player.turn(player.bone('foot'), swing * 0.8 + down * 0.4, 0, 0)
      if (away < 240) {
        const loose = 1.15
        player.turn(player.bone('lampA'), -pitch * loose + swing, 0, -roll * loose + swing * 1.5)
        player.turn(player.bone('lampB'), -pitch * loose - swing, 0, -roll * loose + swing)
        player.turn(player.bone('wheel'), 0, 0, Math.sin(time * 0.35 + ship.half) * 0.7)
        player.turn(player.bone('rudder'), 0, Math.sin(time * 0.35 + ship.half) * 0.12, 0)
        player.turn(player.bone('flag'), 0, 0.5 + Math.sin(time * 1.1) * 0.25, 0)
      }
      return
    }
    player.turn(player.bone('top'), down * 0.2, 0, -down * lean)
    player.turn(player.bone('yard'), 0, swing * 2, swing + down * lean * 0.4)
    player.turn(player.bone('foot'), swing, 0, 0)
    if (away > 200) return
    player.turn(player.bone('lampA'), -pitch + swing, 0, -roll + swing * 2)
    player.turn(player.bone('flag'), 0, 0.5 + Math.sin(time * 1.4) * 0.3, 0)
    const wild = ship.mode === 'wreck'
    const beat = time * (wild ? 9 : 2.3 + ship.speed * 0.1)
    for (const [name, side, late] of OARS) {
      const own = beat + late + (wild ? side * 1.3 : 0)
      const pull = Math.sin(own)
      const lift = Math.cos(own)
      player.turn(player.bone(name), 0, side * pull * 0.42, side * (lift > 0 ? lift * 0.2 : lift * 0.07))
    }
  }

  #burn({ ship, player, flames, random }: Vessel, dt: number, time: number, away: number) {
    const heat = ship.fire
    const far = clamp((away - 80) / 200)
    const tall = mix(11, 21, far) * heat * clamp((ship.mode === 'wreck' ? ship.age : 2) / 5)
    for (const flame of flames) {
      const own = clamp((heat - flame.order * 0.35) * 2.6)
      flame.player.hidden = own <= 0.02
      if (flame.player.hidden) continue
      const at = player.follow(flame.bone, flame.x, flame.y, flame.z, this.#spot)
      if (at.y < 0.1) {
        flame.player.hidden = true
        continue
      }
      const lick = Math.sin(time * 9 + flame.order * 40)
      flame.player.at(at.x, at.y - 0.25, at.z, time * 0.6 + flame.order * 9, 0, 0)
      flame.player.scale = flame.size * own * (1.15 + lick * 0.16)
      flame.player.turn(flame.player.bone('tip'), Math.sin(time * 7.3 + flame.order * 31) * 0.34, 0, Math.cos(time * 8.1 + flame.order * 17) * 0.34)
      if (away < 480 && random() < dt * 3.2) {
        const up = random() ** 1.5 * tall
        this.#fx.puff(random() < 0.6 ? 'soot' : 'smoke', at.x + up * 0.26, at.y + flame.size * 1.6 + up, at.z + up * 0.1, 0.9 + random() * 0.9 + up * 0.11 + far * 0.8, 2 + random() * 1.3 + far, 0.8, 2.8 + random() * 1.4, 0.3)
      }
      if (away < 260 && random() < dt * 5) this.#fx.ember(at.x + random() - 0.5, at.y + 1, at.z + random() - 0.5, (random() - 0.5) * 2, 2.4 + random() * 2.4, (random() - 0.5) * 2)
    }
  }

  #lamps(vessel: Vessel, time: number, away: number, power: number) {
    const { ship, player } = vessel
    power *= 1 + ship.volts * 1.5
    const glow = this.#glow
    const { marks } = player.model
    const spot = this.#spot
    const wide = away > 260 ? 1.9 : 1.35
    for (const [mark, bone, size] of ship.kind === 'patrol' ? PATROL_LAMPS : CHASER_LAMPS) {
      const [x, y, z] = marks[mark]
      const at = player.follow(player.bone(bone), x, y, z, spot)
      if (at.y < 0.2) continue
      glow.add(HALO, at.x, at.y, at.z, size * wide, LAMP[0] * power, LAMP[1] * power, LAMP[2] * power)
      if (away < 200 && at.y < 8) glow.add(POOL, at.x, 0.45, at.z, size * 1.7, SHINE[0] * power * 0.8, SHINE[1] * power * 0.8, SHINE[2] * power * 0.8)
    }
    if (ship.fire > 0.05) {
      const at = player.follow(0, 0, 3.2, 0, spot)
      const far = clamp((away - 80) / 200)
      const heat = ship.fire * (0.85 + Math.sin(time * 13) * 0.1) * (1 + far * 0.5)
      glow.add(HALO, at.x, Math.max(1.5, at.y) + far * 3, at.z, ship.half * mix(1.5, 2.9, far), 1.4 * heat, 0.55 * heat, 0.12 * heat)
      glow.add(POOL, at.x, 0.5, at.z, ship.half * mix(2, 3.2, far), 1.2 * heat, 0.45 * heat, 0.1 * heat)
    }
    if (ship.crack > 0 || away > 700) return
    const [x, y, z] = ship.kind === 'patrol' ? marks.lampC : marks.lampA
    const at = player.follow(player.bone(ship.kind === 'patrol' ? 'top' : 'lampA'), x, y, z, spot)
    vessel.light.draw(glow, at.x, at.y, at.z, power, away < 420)
  }

  search({ ship, light, wake }: Vessel, dt: number, time: number, goal: Spot | null) {
    const high = ship.kind === 'patrol' ? 9.4 : 3
    light.aim(dt, ship.x, ship.y + high, ship.z, goal, ship.yaw + Math.sin(time * 0.31 + ship.half + wake) * 2.1)
  }
}

const OARS = [['oarR1', 1, 0], ['oarL1', -1, 0], ['oarR2', 1, 0.35], ['oarL2', -1, 0.35]] as const
const PATROL_LAMPS = [['lampA', 'lampA', 1.5], ['lampB', 'lampB', 1.3], ['lampC', 'top', 1]] as const
const CHASER_LAMPS = [['lampA', 'lampA', 1.3]] as const
