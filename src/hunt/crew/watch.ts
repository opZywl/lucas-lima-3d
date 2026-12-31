import type { Player } from '../draw/troupe.ts'
import type { Glow } from '../draw/glow.ts'
import type { Random } from '../maths.ts'
import type { Prey } from '../pact.ts'
import type { Vessel } from '../sea/fleet.ts'
import type { Scar } from '../sea/ship.ts'
import type { Fx } from '../show/fx.ts'
import type { Net, Nets } from '../show/nets.ts'
import type { Crew, Hand } from './hand.ts'
import { Bell, Chase, Follow, SHY, drill, sighting, spy, type Boat, type Threat } from './aim.ts'
import { Sling, type Mark } from './sling.ts'

const CLOSE = 26
const HANDY = 75
const local = { x: 0, z: 0 }

export class Watch {
  readonly vessel: Vessel
  readonly sling: Sling | null
  readonly hands: Hand[] = []
  readonly lookout: Hand | null
  readonly shooter: Hand | null
  readonly captain: Hand
  alarm = 0
  cool: number
  grudge: number
  raider: Threat | null = null
  seen: Threat | null = null
  mercy = false
  readonly #crew: Crew
  readonly #fx: Fx
  readonly #random: Random
  readonly #gaze = { x: 0, y: 0, z: 0 }
  readonly #seen = sighting()
  readonly #boat = { x: 0, y: 0, z: 0 }
  readonly #bell: Bell
  #left = 0

  constructor(vessel: Vessel, crew: Crew, nets: Nets, fx: Fx, random: Random, caught: (net: Net, x: number, y: number, z: number) => boolean) {
    this.vessel = vessel
    this.#crew = crew
    this.#fx = fx
    this.#random = random
    this.#bell = new Bell(fx)
    this.cool = 2 + random() * 4
    this.grudge = 5 + random() * 6
    const player = vessel.player as Player
    if (vessel.ship.kind === 'patrol') {
      this.lookout = crew.hire('lookout', { vessel, mark: 'nest', bone: 'top', turn: 0 })
      const mate = crew.hire('deckhand', { vessel, mark: 'handA', bone: 'hull', turn: 1.2 })
      this.shooter = crew.hire('shooter', { vessel, mark: 'shooter', bone: 'hull', turn: 0 })
      this.captain = crew.hire('captain', { vessel, mark: 'helm', bone: 'hull', turn: 0 })
      this.hands.push(this.lookout, mate, this.shooter, this.captain)
      this.sling = new Sling({ player, turret: 'turret', pouch: 'pouch', mark: 'thrower', size: 1.3 }, nets, fx, random, caught)
    } else {
      const front = crew.hire('rower', { vessel, mark: 'rowA', bone: 'hull', turn: Math.PI })
      const back = crew.hire('rower', { vessel, mark: 'rowB', bone: 'hull', turn: Math.PI })
      this.captain = crew.hire('shouter', { vessel, mark: 'shooter', bone: 'hull', turn: 0 })
      this.lookout = this.shooter = null
      this.hands.push(back, front, this.captain)
      this.sling = null
    }
  }

  honk() {
    if (this.vessel.ship.mode === 'wreck' || this.captain.stay !== 'aboard') return
    this.captain.gaze = this.#boat
    this.captain.force('fist', 3)
    this.grumble(1)
  }

  rammed() {
    const { hands, captain } = this
    for (const hand of hands) if (hand !== captain) hand.force('panic', 1.2 + this.#random())
    captain.force('fist', 3.4)
    captain.gaze = this.#boat
    this.sling?.stop()
    this.grumble(1.2)
    const { ship } = this.vessel
    const scar = ship.scars[ship.scars.length - 1]
    if (ship.mode !== 'sail' || !scar) return
    const clumsy = hands.find((hand) => hand.stay === 'aboard' && hand !== captain && hand !== this.lookout)
    if (clumsy) this.#overboard(clumsy, scar)
  }

  zapped(power: number, at: { x: number; y: number; z: number }) {
    const { hands, captain, lookout } = this
    const { ship } = this.vessel
    this.#bell.ring(ship.x, ship.y + 4, ship.z)
    this.sling?.stop()
    for (const hand of hands) {
      if (hand.stay !== 'aboard') continue
      hand.force('jolt', 0.9 + power * 0.5 + this.#random() * 0.5)
      if (hand.away > 130) continue
      this.#fx.stars(hand.x, hand.y + 1.9, hand.z, 3, 3.4, 0.22)
      if (this.#random() < 0.5) this.#fx.sound('metal', hand.x, hand.y + 1.7, hand.z, 0.34, 2.6 + this.#random() * 0.9, 18)
    }
    if (power < 0.5 || ship.mode !== 'sail') return
    const clumsy = hands.find((hand) => hand.stay === 'aboard' && hand !== captain && hand !== lookout)
    if (!clumsy) return
    const side = Math.sign(ship.local(clumsy.x, clumsy.z, local).x) || (this.#random() < 0.5 ? -1 : 1)
    this.#overboard(clumsy, { side: ship.local(at.x, at.z, local).x > 1 ? -1 : side, y: 1, z: 0 })
  }

  #overboard(hand: Hand, { side, z }: Scar) {
    const { x, y, z: at } = hand
    hand.locked = null
    hand.hatless = true
    this.#crew.leap(hand, side, 1.2, { act: 'panic', along: z < 0 ? -4 : 4 })
    this.#fx.bits?.toss('bucket', x, y + 1.7, at, hand.vx * 0.4, 8.5, hand.vz * 0.4, 1, 16)
    this.#fx.sound('shout', x, y, at, 0.8, 1.15, 20)
    this.#crew.float(x + hand.vx * 1.9, at + hand.vz * 1.9)
  }

  grumble(volume = 0.8) {
    const { x, y, z } = this.captain
    this.#fx.grumble(x, y + 1.5, z, volume)
  }

  jump(index: number) {
    const hand = this.hands[index - 1]
    if (!hand || hand.stay !== 'aboard') return
    const { ship } = this.vessel
    hand.locked = null
    this.#crew.leap(hand, -ship.lean * (index % 2 ? 1 : -1), hand === this.lookout ? 1.7 : 1)
    this.#fx.sound('shout', hand.x, hand.y, hand.z, 0.6, 1.12, 16, 0.3)
  }

  rescue() {
    const { ship } = this.vessel
    for (let i = 0; i < (ship.kind === 'patrol' ? 3 : 2); i++) {
      const turn = this.#random() * Math.PI * 2
      const out = ship.half * 0.6 + 2.5 + this.#random() * 4
      this.#crew.float(ship.x + Math.cos(turn) * out, ship.z + Math.sin(turn) * out)
    }
  }

  back() {
    this.#crew.board(this.vessel)
    this.alarm = 0
  }

  step(dt: number, time: number, prey: readonly Prey[], boat: Boat, glow: Glow | null) {
    const { ship } = this.vessel
    this.cool -= dt
    this.grudge -= dt
    this.seen = null
    this.#boat.x = boat.x
    this.#boat.y = boat.y
    this.#boat.z = boat.z
    if (ship.mode === 'away') {
      this.alarm = 0
      return
    }
    if (ship.mode === 'wreck') {
      this.#abandon()
      this.sling?.step(dt, time, ship.yaw, false, null)
      return
    }
    const target = spy(prey, ship.x, ship.y, ship.z, this.#seen, ship.coastal ? HANDY : undefined)
    const danger = this.raider
    const seen = danger ?? target
    this.seen = seen
    const before = this.alarm
    this.alarm = Math.max(0, this.alarm + (seen ? dt : -dt * 0.6))
    if (seen) {
      this.#left = 1.4
      if (before === 0) {
        this.#bell.ring(ship.x, ship.y + 4, ship.z)
        if (danger) this.#fx.sound('bugle', ship.x, ship.y + 5, ship.z, 0.7, 1, 34, 14)
      }
    } else this.#left -= dt
    const gaze = this.#gaze
    if (seen) {
      gaze.x = seen.x
      gaze.y = seen.y
      gaze.z = seen.z
    }
    const { sling } = this
    if (sling) {
      sling.step(dt, time, ship.yaw, true, glow)
      const armed = sling.ready && this.shooter!.stay === 'aboard'
      if (armed && this.alarm > 0.7 && this.cool < 0 && target?.prey) {
        const { prey: one } = target
        if (sling.aim(new Follow(one!, this.mercy ? 0 : danger ? (ship.fire > 0 ? 0.3 : 0) : undefined))) this.cool = 5 + this.#random() * 4
      } else if (armed && !seen && boat.near && this.grudge < 0 && Math.hypot(boat.x - ship.x, boat.z - ship.z) < (ship.coastal ? CLOSE : SHY)) {
        if (sling.aim(new Chase(boat))) {
          this.grudge = 15 + this.#random() * 11
          this.captain.gaze = this.#boat
          this.captain.force('shout', 1.6)
          this.grumble()
        }
      }
    }
    this.#act(time, seen, danger, sling?.aiming ?? null)
  }

  #act(time: number, seen: Threat | null, danger: Threat | null, aiming: Mark | null) {
    const gaze = this.#gaze
    const alert = seen !== null || this.#left > 0
    const close = danger !== null && danger.away < 75
    for (const hand of this.hands) {
      if (hand.stay !== 'aboard') continue
      if (hand.locked && hand.gaze) continue
      hand.gaze = alert ? gaze : aiming ? this.#boat : null
      if (hand === this.shooter) drill(hand, this.sling!, close, alert)
      else if (hand === this.lookout) hand.play(close ? 'panic' : alert ? 'point' : 'watch')
      else if (hand === this.captain) hand.play(alert ? 'shout' : this.vessel.ship.kind === 'patrol' ? 'steer' : aiming ? 'shout' : 'watch')
      else if (hand.role === 'rower') hand.play('row')
      else hand.play(close ? 'panic' : alert ? 'point' : Math.sin(time * 0.13 + hand.phase) > 0.2 ? 'haul' : 'idle')
    }
  }

  #abandon() {
    for (const hand of this.hands) {
      if (hand.stay !== 'aboard') continue
      hand.locked = null
      hand.gaze = this.raider ?? null
      hand.play(hand === this.captain ? 'fist' : 'panic')
    }
  }
}
