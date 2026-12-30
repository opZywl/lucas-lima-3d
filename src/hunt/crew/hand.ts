import type { Player, Troupe } from '../draw/troupe.ts'
import { TAU, clamp, facing, mix, settle, wrap, type Random } from '../maths.ts'
import type { Sea } from '../sea/ship.ts'
import type { Fx } from '../show/fx.ts'
import { limbsOf, pose, type Act, type Limbs } from './acts.ts'

export type Role = 'lookout' | 'shooter' | 'captain' | 'deckhand' | 'shouter' | 'rower' | 'guard' | 'cook' | 'catcher'
export type Stay = 'aboard' | 'leap' | 'water' | 'drum' | 'gone' | 'land'

export interface Deck {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly yaw: number
  readonly pitch: number
  readonly roll: number
  readonly vx: number
  readonly vz: number
  readonly speed: number
  readonly mode: string
}

export interface Host {
  readonly ship: Deck
  readonly player: Player
}

export interface Berth {
  readonly vessel: Host
  readonly mark: string
  readonly bone: string
  readonly turn: number
}

const HATS = ['bucket', 'kettle', 'pan']

export class Hand {
  readonly role: Role
  readonly coat: string
  readonly shown: readonly string[]
  readonly bare: readonly string[]
  readonly berth: Berth | null
  readonly phase: number
  hatless = false
  wet = 0
  lost = 0
  stay: Stay
  act: Act = 'idle'
  age = 0
  x = 0
  y = 0
  z = 0
  yaw = 0
  vx = 0
  vy = 0
  vz = 0
  look = 0
  lift = 0
  pace = 0
  way = 0
  bob = 0
  sink = 0
  scale = 1
  mood = 0
  away = 0
  drum: Drum | null = null
  player: Player | null = null
  gaze: { x: number; y: number; z: number } | null = null
  swivel = 0
  locked: Act | null = null
  lock = 0

  constructor(role: Role, coat: string, shown: readonly string[], berth: Berth | null, phase: number) {
    this.role = role
    this.coat = coat
    this.shown = shown
    this.bare = shown.filter((part) => !HATS.includes(part))
    this.berth = berth
    this.phase = phase
    this.stay = berth ? 'aboard' : 'land'
  }

  play(act: Act) {
    if (this.act === act) return
    this.act = act
    this.age = 0
  }

  force(act: Act, seconds: number) {
    this.locked = act
    this.lock = seconds
  }
}

export interface Drum {
  player: Player
  live: boolean
  taken: Hand | null
  x: number
  z: number
  y: number
  rise: number
  age: number
  yaw: number
  sink: number
}

const HAIRS = ['walrus', 'curl', 'beard']
const TOOLS: Partial<Record<Role, string>> = { lookout: 'pole', shouter: 'cone', captain: 'cone', cook: 'spoon', catcher: 'scoop' }
const POOL = { low: 9, medium: 12, high: 14, ultra: 14 } as const
const SEEN = 130
const DRUMS = 6
const TIRED = 22
const UNSEEN = 0.7
const SHALLOW = -1.1
const AFLOAT = 64
const STUCK = new Set<Act>(['steer', 'pull', 'aim', 'row', 'haul', 'stir'])

export interface Fling {
  readonly act?: Act
  readonly along?: number
}

interface Slot {
  player: Player
  limbs: Limbs
  hand: Hand | null
}

export class Crew {
  readonly hands: Hand[] = []
  readonly drums: Drum[] = []
  readonly #slots: Slot[] = []
  readonly #troupe: Troupe
  readonly #fx: Fx
  readonly #random: Random
  readonly #order: Hand[] = []
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #eye = { x: 0, y: 0, z: 0 }
  readonly #ground: (x: number, z: number) => number
  #sort = 0

  constructor(troupe: Troupe, fx: Fx, random: Random, ground: (x: number, z: number) => number = () => -9) {
    this.#ground = ground
    this.#troupe = troupe
    this.#fx = fx
    this.#random = random
    for (let i = 0; i < POOL[troupe.tier]; i++) {
      const player = troupe.cast('man', 'man0', { far: SEEN, fine: 22 })
      player.hidden = true
      this.#slots.push({ player, limbs: limbsOf(player), hand: null })
    }
    for (let i = 0; i < DRUMS; i++) {
      const player = troupe.cast('drum', 'patrol0', { far: 200, fine: 30 })
      player.hidden = true
      this.drums.push({ player, live: false, taken: null, x: 0, y: 0, z: 0, rise: 0, age: 0, yaw: 0, sink: 0 })
    }
  }

  #sees(x: number, y: number, z: number) {
    const away = Math.hypot(x - this.#eye.x, y - this.#eye.y, z - this.#eye.z)
    return away < SEEN && (away < 6 || this.#troupe.sight.sees(x, y, z, 2.5))
  }

  hire(role: Role, berth: Berth | null = null, gear?: readonly string[]) {
    const i = this.hands.length
    const tool = TOOLS[role]
    const shown = ['body', HATS[(i * 7 + (i >> 2)) % 3], HAIRS[(i * 5 + 1) % 3], ...(gear ?? (tool ? [tool] : []))]
    const hand = new Hand(role, `man${(i * 3 + (i >> 1)) % 5}`, shown, berth, this.#random() * 20)
    this.hands.push(hand)
    this.#order.push(hand)
    return hand
  }

  float(x: number, z: number) {
    const drum = this.drums.find((one) => !one.live) ?? this.drums.find((one) => !one.taken && !this.#sees(one.x, one.y, one.z))
    if (!drum || this.#ground(x, z) > SHALLOW) return null
    Object.assign(drum, { live: true, taken: null, x, z, y: -1.4, rise: 1, age: 0, yaw: this.#random() * TAU, sink: 0 })
    drum.player.hidden = false
    drum.player.scale = 1
    return drum
  }

  leap(hand: Hand, side: number, power = 1, { act = 'jump', along = (this.#random() - 0.5) * 3 }: Fling = {}) {
    const { vessel } = hand.berth!
    const { yaw, vx, vz } = vessel.ship
    const out = (2.6 + this.#random() * 1.6) * power
    hand.stay = 'leap'
    hand.wet = hand.lost = 0
    hand.play(act)
    hand.vx = vx + Math.cos(yaw) * side * out - Math.sin(yaw) * along
    hand.vz = vz - Math.sin(yaw) * side * out - Math.cos(yaw) * along
    hand.vy = 5.6 + this.#random() * 1.4
    hand.yaw = facing(hand.vx, hand.vz)
  }

  board(vessel: Host) {
    for (const hand of this.hands) {
      if (hand.berth?.vessel !== vessel) continue
      if (hand.stay !== 'aboard' && hand.stay !== 'gone' && this.#sees(hand.x, hand.y, hand.z)) continue
      this.#embark(hand)
    }
  }

  #embark(hand: Hand) {
    this.#free(hand)
    hand.stay = 'aboard'
    hand.hatless = false
    hand.lock = 0
    hand.locked = null
    hand.sink = 0
    hand.play('idle')
  }

  #free(hand: Hand) {
    if (!hand.drum) return
    hand.drum.taken = null
    hand.drum = null
  }

  step(dt: number, time: number, sea: Sea, eye: { x: number; y: number; z: number }) {
    this.#eye.x = eye.x
    this.#eye.y = eye.y
    this.#eye.z = eye.z
    for (const drum of this.drums) this.#bob(drum, dt, time, sea)
    for (const hand of this.hands) {
      if (hand.lock > 0) {
        hand.lock -= dt
        if (hand.lock <= 0) hand.locked = null
      }
      if (hand.stay === 'aboard') this.#aboard(hand, dt)
      else if (hand.stay === 'gone') this.#rejoin(hand)
      else if (hand.stay !== 'land') this.#wet(hand, dt, time, sea)
      hand.age += dt
      hand.way += hand.pace * dt
      hand.away = hand.stay === 'gone' ? Infinity : Math.hypot(hand.x - eye.x, hand.y - eye.y, hand.z - eye.z)
    }
    this.#cast(dt)
    for (const { player, limbs, hand } of this.#slots) {
      player.hidden = !hand
      if (!hand) continue
      const act = hand.locked ?? hand.act
      player.at(hand.x, hand.y, hand.z, hand.yaw, player.pitch, player.roll)
      player.shown = hand.hatless ? hand.bare : hand.shown
      player.scale = hand.scale * (1 - hand.sink)
      const ship = hand.stay === 'aboard' ? hand.berth!.vessel.ship : null
      player.pitch = ship ? ship.pitch : hand.stay === 'leap' && hand.act === 'panic' ? Math.min(1.2, hand.age * 1.7) : 0
      player.roll = ship ? ship.roll : 0
      player.line = hand.stay === 'water' || hand.stay === 'drum' ? hand.y + 0.62 : -1e4
      if (player.hidden || hand.away > SEEN) continue
      pose(player, limbs, act, { time, age: hand.age, phase: act === 'row' ? 0 : hand.phase, pace: hand.pace, look: hand.look, lift: hand.lift, way: hand.way })
    }
  }

  #cast(dt: number) {
    this.#sort -= dt
    if (this.#sort > 0) return
    this.#sort = 0.3
    this.#order.sort((a, b) => a.away - b.away)
    const most = this.#slots.length
    for (const slot of this.#slots) {
      if (!slot.hand) continue
      const rank = this.#order.indexOf(slot.hand)
      if (rank < most && slot.hand.away < SEEN) continue
      slot.hand.player = null
      slot.hand = null
    }
    for (let i = 0; i < Math.min(most, this.#order.length); i++) {
      const hand = this.#order[i]
      if (hand.player || hand.away >= SEEN) continue
      const slot = this.#slots.find((one) => !one.hand)
      if (!slot) break
      slot.hand = hand
      hand.player = slot.player
      slot.player.coat = this.#troupe.coats[hand.coat]
    }
  }

  #aboard(hand: Hand, dt: number) {
    const { vessel, mark, bone, turn } = hand.berth!
    const { player, ship } = vessel
    if (ship.mode === 'away') {
      hand.stay = 'gone'
      return
    }
    const [x, y, z, yaw] = player.model.marks[mark]
    const at = bone === 'hull' ? player.point(x, y, z, this.#spot) : player.follow(player.bone(bone), x, y, z, this.#spot)
    hand.x = at.x
    hand.y = at.y
    hand.z = at.z
    const base = ship.yaw + yaw + turn
    const { gaze } = hand
    const wish = gaze ? wrap(facing(gaze.x - hand.x, gaze.z - hand.z) - base) : 0
    const act = hand.locked ?? hand.act
    const fixed = STUCK.has(act)
    hand.swivel += wrap((fixed ? 0 : wish) - hand.swivel) * settle(6, dt)
    hand.yaw = wrap(base + hand.swivel)
    const rest = settle(5, dt)
    hand.look = mix(hand.look, gaze ? clamp(wrap(wish - hand.swivel), -1.1, 1.1) : Math.sin(hand.age * 0.6 + hand.phase) * 0.35, rest)
    hand.lift = mix(hand.lift, gaze ? clamp(Math.atan2(gaze.y - hand.y - 1.5, Math.hypot(gaze.x - hand.x, gaze.z - hand.z)), -0.3, 0.9) : 0, rest)
    hand.pace = ship.speed
  }

  #rejoin(hand: Hand) {
    const ship = hand.berth?.vessel.ship
    if (!ship || ship.mode !== 'sail' || this.#sees(ship.x, ship.y + 2, ship.z)) return
    if (Math.hypot(ship.x - this.#eye.x, ship.z - this.#eye.z) > SEEN * 0.6) this.#embark(hand)
  }

  #course(hand: Hand) {
    const { x, z } = hand
    const goal = facing(x - this.#eye.x, z - this.#eye.z)
    if (this.#ground(x - Math.sin(goal) * 7, z - Math.cos(goal) * 7) < SHALLOW) return goal
    return facing(x, z)
  }

  #wet(hand: Hand, dt: number, time: number, sea: Sea) {
    const level = sea.height(hand.x, hand.z)
    hand.wet += dt
    hand.lost = this.#sees(hand.x, hand.y, hand.z) ? 0 : hand.lost + dt
    if (hand.lost > UNSEEN && hand.wet > 6) {
      if (hand.drum) hand.drum.age = Math.max(hand.drum.age, AFLOAT)
      this.#free(hand)
      hand.stay = 'gone'
      return
    }
    const home = hand.wet > TIRED
    if (hand.stay === 'leap') {
      hand.vy -= 13 * dt
      hand.x += hand.vx * dt
      hand.y += hand.vy * dt
      hand.z += hand.vz * dt
      if (hand.y > level - 0.7) return
      hand.stay = 'water'
      hand.play('swim')
      hand.bob = -1.5
      hand.vx *= 0.25
      hand.vz *= 0.25
      hand.drum = this.#nearest(hand)
      this.#fx.splash(hand.x, level, hand.z, 1.15)
      this.#fx.sound('splash', hand.x, level, hand.z, 0.55, 1.25, 16)
      return
    }
    hand.bob = mix(hand.bob, 0, settle(2.6, dt))
    hand.y = level - 0.62 + hand.bob + Math.sin(time * 2.3 + hand.phase) * 0.05
    const { drum } = hand
    if (hand.stay === 'drum' && drum) {
      if (!drum.live) {
        hand.stay = 'water'
        hand.drum = null
        return
      }
      const reach = 0.72
      const quick = home ? 1.7 : 0.55
      hand.yaw = wrap(hand.yaw + (home ? wrap(this.#course(hand) - hand.yaw) * settle(0.9, dt) : Math.sin(time * 0.4 + hand.phase) * 0.12 * dt))
      drum.x -= Math.sin(hand.yaw) * quick * dt
      drum.z -= Math.cos(hand.yaw) * quick * dt
      hand.x = drum.x + Math.sin(hand.yaw) * reach
      hand.z = drum.z + Math.cos(hand.yaw) * reach
      if (this.#random() < dt * (home ? 5 : 1.6)) this.#fx.foam(hand.x + Math.sin(hand.yaw) * 0.9, hand.z + Math.cos(hand.yaw) * 0.9, 0.7, 1.3, 0.5, 1, hand.yaw)
    } else {
      let goal = hand.yaw
      let quick = 1.1
      if (drum) {
        const dx = drum.x - hand.x
        const dz = drum.z - hand.z
        goal = facing(dx, dz)
        if (Math.hypot(dx, dz) < 1.1) {
          hand.stay = 'drum'
          hand.play('cling')
          hand.yaw = goal
        }
      } else {
        quick = home ? 1.9 : 0.6
        if (home) goal = this.#course(hand)
      }
      hand.yaw = wrap(hand.yaw + wrap(goal - hand.yaw) * settle(2.4, dt))
      hand.x -= Math.sin(hand.yaw) * quick * dt
      hand.z -= Math.cos(hand.yaw) * quick * dt
      if (this.#random() < dt * (home ? 5 : 2.4)) this.#fx.foam(hand.x, hand.z, 0.75, 1.1, 0.5, 1, hand.phase)
    }
  }

  #nearest(hand: Hand) {
    let best: Drum | null = null
    let most = 900
    for (const drum of this.drums) {
      if (!drum.live || drum.taken) continue
      const away = (drum.x - hand.x) ** 2 + (drum.z - hand.z) ** 2
      if (away < most) {
        most = away
        best = drum
      }
    }
    if (best) best.taken = hand
    return best
  }

  #bob(drum: Drum, dt: number, time: number, sea: Sea) {
    if (!drum.live) return
    drum.age += dt
    drum.rise = mix(drum.rise, 0, settle(3, dt))
    const level = sea.height(drum.x, drum.z)
    const tired = drum.age > AFLOAT && !drum.taken
    if (tired) drum.sink += dt * 0.35
    drum.y = level + 0.08 - drum.rise * 1.6 - drum.sink * 1.7
    const { player } = drum
    player.at(drum.x, drum.y, drum.z, drum.yaw, Math.PI / 2 + Math.sin(time * 1.7 + drum.yaw) * 0.08, Math.sin(time * 1.2 + drum.yaw) * 0.12)
    player.line = 0
    if (!tired || (drum.sink < 1 && this.#sees(drum.x, drum.y, drum.z))) return
    drum.live = false
    player.hidden = true
  }
}
