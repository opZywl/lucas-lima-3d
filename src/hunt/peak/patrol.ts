import { SHAPES, STONES } from '../../life/prey/stones.ts'
import type { World } from '../../world/world.ts'
import { Crowdlet, type Circle, type Folk } from '../camp/folk.ts'
import type { Act } from '../crew/acts.ts'
import type { Crew, Role } from '../crew/hand.ts'
import { facing, type Mover, type Random } from '../maths.ts'
import { Route } from '../sea/route.ts'
import type { Fx } from '../show/fx.ts'
import type { Dread } from './dread.ts'
import { HIDE, SKULL, TRAIL, WALL, inHide } from './plan.ts'

export type Stage = 'march' | 'watch' | 'turn' | 'prone' | 'bolt' | 'cower'
type Car = Mover & { readonly speed: number }
type Point = { readonly x: number; readonly y: number; readonly z: number }
type Turn = readonly [act: Act, seconds: number]

interface Seat {
  readonly side: number
  readonly back: number
  readonly role: Role
  readonly gear: readonly string[]
  readonly acts: readonly Turn[]
  readonly lit: readonly Turn[]
  readonly rest: Act
}

export const SEATS: readonly Seat[] = [
  { side: 1.25, back: 1.02, role: 'captain', gear: ['roll', 'glass'], acts: [['spy', 7.5], ['whisper', 2.8]], lit: [['spot', 3.4], ['spy', 4.2]], rest: 'spy' },
  { side: 2.52, back: 2.62, role: 'lookout', gear: ['roll'], acts: [['peer', 60]], lit: [['peer', 60]], rest: 'crouch' },
  { side: 0, back: 1, role: 'deckhand', gear: ['board'], acts: [['sketch', 60]], lit: [['whisper', 3.2], ['sketch', 3.6]], rest: 'sketch' },
  { side: -1.25, back: 1.02, role: 'deckhand', gear: ['roll'], acts: [['count', 11.7], ['crouch', 2]], lit: [['crouch', 1.6], ['spot', 4]], rest: 'count' },
  { side: -2.5, back: 1.62, role: 'deckhand', gear: ['roll'], acts: [['shiver', 6.4], ['nudge', 3.6]], lit: [['nudge', 3.6], ['shiver', 3]], rest: 'shiver' }
]

const GAP = 1.75
const PACE = 1.35
const LAG = 5
const FLIGHT = 5.4
const LEASH = 3
const AWAKE = 300
const OVER = 78
const GONE = 104
const SAFE = 3.4
const HEARD = 46
const HUSH = 2.8
const NEAR = 60
const TALK = [3.5, 8] as const
const REST = [14, 22] as const
const STAY = [22, 29] as const

export class Patrol {
  readonly crowd: Crowdlet
  readonly men: Folk[]
  readonly path = new Route(TRAIL, false)
  readonly along: number[]
  stage: Stage = 'march'
  clock = 0
  way = 1
  lead: number
  asleep = true
  hush = 0
  away = Infinity
  readonly #fx: Fx
  readonly #dread: Dread
  readonly #random: Random
  readonly #ground: (x: number, z: number) => number
  readonly #herd: Circle[]
  readonly #goats: () => readonly { readonly x: number; readonly z: number; readonly scale: number; readonly high: unknown; readonly gone: boolean }[] | undefined
  readonly #rank: number[]
  readonly #halt: number
  readonly #fix = { x: 0, z: 0, yaw: 0 }
  readonly #ear = { x: 0, y: 0, z: 0 }
  #span = 25
  #back: Stage = 'march'
  #safe = 0
  #lit = false
  #met = false
  #talk = 4
  #step = 0
  #breath = 0
  #clumsy = -1
  #hint: 'psst' | 'spot' = 'psst'

  constructor(world: World, crew: Crew, fx: Fx, dread: Dread, random: Random) {
    const { ground } = world.engine.ctx
    this.#fx = fx
    this.#dread = dread
    this.#random = random
    this.#ground = (x, z) => ground.height(x, z)
    this.#goats = () => world.life?.prey?.goats
    this.#herd = Array.from({ length: 16 }, () => ({ x: 1e6, z: 1e6, r: 1.1 }))
    const posts = [...WALL, ...STONES.map(({ shape, x, z, size }) => ({ x, z, r: SHAPES[shape].radius * size })), ...this.#herd]
    this.crowd = new Crowdlet(crew, fx, random, { x: HIDE.x, z: HIDE.z, radius: 400, posts, ground: this.#ground }, () => {})
    this.lead = random() * this.path.length
    this.men = SEATS.map(({ role, gear }) => this.crowd.add(role, HIDE.x, HIDE.z, HIDE.yaw, 'work', gear))
    this.along = SEATS.map(() => 0)
    this.#rank = SEATS.map((_, i) => i)
    this.#halt = this.path.near(173.6, -314.9)
  }

  honk({ x, y, z }: Point) {
    if (this.asleep || this.hush > 0.6 || (this.stage !== 'march' && this.stage !== 'watch' && this.stage !== 'turn')) return false
    if (!this.men.some(({ hand }) => Math.hypot(hand.x - x, hand.y - y, hand.z - z) < HEARD)) return false
    this.#pause('psst', { x, y, z })
    return true
  }

  #pause(hint: 'psst' | 'spot', ear: Point) {
    this.#hint = hint
    this.hush = hint === 'psst' ? HUSH : 3.6
    this.#met = false
    Object.assign(this.#ear, ear)
  }

  #go(stage: Stage) {
    this.stage = stage
    this.clock = 0
  }

  #dice([from, to]: readonly [number, number]) {
    return from + this.#random() * (to - from)
  }

  step(dt: number, time: number, car: Car, eye: Point) {
    const { hand } = this.men[2]
    this.away = Math.hypot((this.asleep ? HIDE.x : hand.x) - eye.x, (this.asleep ? HIDE.z : hand.z) - eye.z)
    this.#advance(dt)
    if (this.away > AWAKE) {
      this.asleep = true
      return
    }
    this.#senses(dt)
    this.#assign(dt)
    if (this.asleep) this.#wake()
    this.#dodge()
    this.crowd.step(dt, time, car)
    this.#noise(dt)
  }

  #wake() {
    this.asleep = false
    for (const { hand, home } of this.men) {
      hand.x = home.x
      hand.z = home.z
      hand.y = this.#ground(home.x, home.z)
      hand.yaw = home.yaw
      hand.pace = 0
    }
  }

  #advance(dt: number) {
    this.clock += dt
    const { path, along } = this
    if (this.hush > 0 && !this.asleep) return
    if (this.stage === 'march') {
      const late = !this.asleep && this.men.some(({ hand, home }) => Math.hypot(hand.x - home.x, hand.z - home.z) > LAG)
      const before = this.lead
      this.lead += this.way * PACE * dt * (late ? 0.25 : 1)
      if ((before - this.#halt) * (this.lead - this.#halt) <= 0 && before !== this.#halt) {
        this.#span = this.#dice(STAY)
        this.lead = this.#halt
        this.#go('watch')
      } else if (this.lead > path.length || this.lead < 0) {
        this.lead = this.lead < 0 ? 0 : path.length
        this.#go('turn')
      }
    } else if (this.stage === 'watch' && this.clock > this.#span) {
      this.lead += this.way * 0.01
      this.#go('march')
    } else if (this.stage === 'turn' && this.clock > 5) this.#reverse()
    else if (this.stage === 'cower' && this.clock > this.#span) {
      this.way = 1
      this.#rank.forEach((_, i) => (this.#rank[i] = i))
      this.lead = (SEATS.length - 1) * GAP
      this.#go('march')
    } else if (this.stage === 'bolt') {
      let last = true
      along.forEach((s, i) => {
        const goal = (SEATS.length - 1 - i) * GAP
        const { hand, home } = this.men[i]
        const behind = Math.hypot(hand.x - home.x, hand.z - home.z)
        if (behind < LEASH || this.asleep) along[i] = Math.max(goal, s - FLIGHT * dt)
        if (along[i] > goal || behind > 1.2) last = false
      })
      if (last || this.clock > 40) {
        this.#span = this.#dice(REST)
        this.#go('cower')
      }
    }
    if (this.stage === 'march' || this.stage === 'turn') this.#rank.forEach((rank, i) => (along[i] = this.lead - this.way * GAP * rank))
  }

  #reverse() {
    const last = SEATS.length - 1
    this.lead -= this.way * GAP * last
    this.way = -this.way
    this.#rank.forEach((rank, i) => (this.#rank[i] = last - rank))
    this.#go('march')
  }

  #senses(dt: number) {
    const dread = this.#dread
    const { hand } = this.men[2]
    this.hush = Math.max(0, this.hush - dt)
    if (dread.calm < 0.2 && this.stage !== 'bolt' && this.stage !== 'cower') {
      if (this.stage === 'watch') this.along.fill(this.#halt)
      this.hush = 0
      this.#clumsy = 1 + Math.floor(this.#random() * (SEATS.length - 1))
      for (const one of this.men) if (one.act === 'prone') this.crowd.raise(one)
      this.#fx.sound('gasp', hand.x, hand.y + 1.4, hand.z, 0.8, 1, 16)
      this.#fx.sound('shout', hand.x, hand.y + 1.4, hand.z, 0.7, 1.15, 18, 1)
      return this.#go('bolt')
    }
    if (this.stage === 'bolt' || this.stage === 'cower') return
    if (this.stage === 'prone') {
      this.#safe = dread.y > -1e3 && Math.hypot(dread.x - hand.x, dread.z - hand.z) < GONE && !dread.home ? 0 : this.#safe + dt
      if (this.#safe < SAFE) return
      for (const one of this.men) this.crowd.raise(one)
      this.#go(this.#back)
      return
    }
    if (dread.over(hand.x, hand.z, OVER)) {
      this.#back = this.stage
      this.#safe = 0
      this.hush = 0
      this.#fx.sound('gasp', hand.x, hand.y + 1.4, hand.z, 0.75, 1.05, 16)
      return this.#go('prone')
    }
    if (dread.home && !this.#lit && this.hush <= 0) this.#pause('spot', SKULL)
    this.#lit = dread.home
  }

  #turnOf(acts: readonly Turn[], clock: number): Act {
    let all = 0
    for (const [, seconds] of acts) all += seconds
    let at = clock % all
    for (const [act, seconds] of acts) {
      if (at < seconds) return act
      at -= seconds
    }
    return acts[0][0]
  }

  #assign(dt: number) {
    const { path, along, men, stage, clock } = this
    const fix = this.#fix
    this.#talk -= dt
    men.forEach((one, i) => {
      const seat = SEATS[i]
      const { hand, home } = one
      one.eye = SKULL
      one.stop = 0.16
      one.gait = 'sneak'
      one.quick = 2.1
      if (stage === 'prone') {
        if (clock < 0.07 * i || one.act === 'prone') return
        home.x = hand.x
        home.z = hand.z
        home.yaw = hand.yaw
        one.act = 'prone'
        return
      }
      if (this.hush > 0) {
        home.x = hand.x
        home.z = hand.z
        const ear = this.#ear
        const late = (this.#hint === 'psst' ? HUSH : 3.6) - this.hush < 0.12 * i
        if (late) return
        one.eye = ear
        home.yaw = facing(ear.x - hand.x, ear.z - hand.z)
        one.act = this.#hint === 'psst' ? (i % 2 ? 'crouch' : 'psst') : i % 2 ? 'whisper' : 'spot'
        return
      }
      if (stage === 'watch') {
        const [x, z] = inHide(seat.side, seat.back)
        home.x = x
        home.z = z
        home.yaw = HIDE.yaw
        one.act = this.#turnOf(this.#dread.home ? seat.lit : seat.acts, clock + i * 1.3)
        return
      }
      path.at(along[i], fix)
      home.x = fix.x
      home.z = fix.z
      if (stage === 'bolt') {
        one.gait = i % 2 ? 'panic' : 'run'
        one.quick = 6.4
        one.act = 'cower'
        one.eye = null
        home.yaw = fix.yaw + Math.PI
        if (i === this.#clumsy && clock > 1.1) {
          this.#clumsy = -1
          this.crowd.fall(one)
        }
        return
      }
      home.yaw = facing(SKULL.x - fix.x, SKULL.z - fix.z)
      if (stage === 'cower') one.act = clock < this.#span - 5 ? 'cower' : i % 2 ? 'whisper' : 'crouch'
      else one.act = stage === 'turn' ? seat.rest : 'crouch'
    })
  }

  #dodge() {
    const goats = this.#goats()
    if (!goats) return
    this.#herd.forEach((post, i) => {
      const goat = goats[i]
      const real = goat && !goat.gone && !goat.high
      ;(post as { x: number }).x = real ? goat.x : 1e6
      ;(post as { z: number }).z = real ? goat.z : 1e6
      ;(post as { r: number }).r = real ? goat.scale : 1
    })
  }

  #noise(dt: number) {
    if (this.away > NEAR) return
    const fx = this.#fx
    const { men, stage } = this
    if (this.hush > 0 && !this.#met) {
      const at = men[this.#hint === 'psst' ? 0 : 2].hand
      this.#met = true
      fx.sound(this.#hint === 'psst' ? 'psst' : 'gasp', at.x, at.y + 1.4, at.z, 0.9, 1, 20)
      if (this.#hint === 'psst') this.#talk = 1.1
    }
    if (this.#talk < 0 && stage !== 'prone' && stage !== 'bolt') {
      this.#talk = this.#dice(TALK) * (this.#dread.home ? 0.6 : 1)
      const { hand } = men[Math.floor(this.#random() * men.length)]
      fx.sound(this.hush > 0 && this.#hint === 'psst' ? 'psst' : 'whisper', hand.x, hand.y + 1.4, hand.z, this.hush > 0 ? 0.8 : 0.5, 0.92 + this.#random() * 0.2, 14)
    }
    this.#breath -= dt
    if (this.#breath < 0) {
      this.#breath = 0.34 + this.#random() * 0.3
      const { hand } = men[Math.floor(this.#random() * men.length)]
      if (hand.act !== 'prone') fx.puff('steam', hand.x - Math.sin(hand.yaw) * 0.55, hand.y + 1.32, hand.z - Math.cos(hand.yaw) * 0.55, 0.2, 0.9, -Math.sin(hand.yaw) * 0.5, 0.45, -Math.cos(hand.yaw) * 0.5)
    }
    this.#step -= dt
    if (this.#step > 0) return
    this.#step = stage === 'bolt' ? 0.17 : 0.4
    const { hand } = men[Math.floor(this.#random() * men.length)]
    if (hand.pace > 0.8) fx.sound('snow', hand.x, hand.y, hand.z, stage === 'bolt' ? 0.42 : 0.16, 1.3, 10)
  }
}
