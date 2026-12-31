import type { Puppet } from '../../life/skin/puppet.ts'
import { Extra } from '../draw/extra.ts'
import { twist } from '../draw/turn.ts'
import { TAU, clamp, damp, ease, lerp, seeded, wrapAngle } from '../math.ts'
import type { Rover } from './flyer.ts'
import { Fossa, RIDE } from './fossa.ts'
import { BITE, COPY, ENVY, FRIEND, HEADS, Marulho, SLEEP } from './marulho.ts'
import type { Realm } from './realm.ts'
import { Springs } from './spring.ts'
import { Traffic, type Mover } from './traffic.ts'

export { Traffic } from './traffic.ts'
export const ARENA = { x: -185, z: 500 }
const FIRST = 70
const EVERY = 600
const LONG = 84
const DOWN = -46
const REACH = 470
const ROOM = 78
const WALL = 39
const PACE = 21
const CRAGS = 3
const FALL = 9.4

type Beat = 'omen' | 'rise' | 'heads' | 'chorus' | 'circle' | 'shove' | 'spout' | 'lift' | 'bite' | 'stone' | 'slam' | 'daze' | 'tired' | 'sink' | 'end'
const SCORE: readonly (readonly [number, Beat])[] = [
  [0, 'omen'],
  [3, 'rise'],
  [9.5, 'heads'],
  [16.5, 'chorus'],
  [19, 'circle'],
  [25.5, 'shove'],
  [31.5, 'spout'],
  [37, 'lift'],
  [42.5, 'bite'],
  [49, 'stone'],
  [53.5, 'slam'],
  [59.5, 'daze'],
  [66, 'tired'],
  [70.5, 'sink'],
  [LONG, 'end']
]

const STANCE = [
  { fore: -0.12, side: 0, curl: 0.62, nod: 0 },
  { fore: 0.24, side: 0.34, curl: 0.5, nod: 0 },
  { fore: 0.3, side: -0.4, curl: 0.42, nod: 0 },
  { fore: 0.82, side: 0.3, curl: 0.3, nod: 0 },
  { fore: 0.96, side: -0.72, curl: 0.12, nod: -0.12 }
]

interface Wave {
  x: number
  z: number
  age: number
  power: number
  done: boolean
}

interface Crag {
  extra: Extra
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  spin: number
  size: number
  age: number
  hit: boolean
  live: boolean
}

export class Clash {
  readonly marulho: Marulho
  readonly fossa: Fossa
  readonly waves: Wave[] = Array.from({ length: 5 }, () => ({ x: 0, z: 0, age: 0, power: 0, done: true }))
  readonly crags: Crag[] = Array.from({ length: CRAGS }, () => ({ extra: new Extra('crag', 0), x: 0, y: -1e4, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 5, age: 0, hit: false, live: false }))
  readonly random = seeded(6161)
  on = false
  clock = 0
  wait = FIRST
  beat: Beat = 'end'
  omen: ((x: number, z: number) => void) | null = null
  #realm: Realm
  #traffic: Traffic | null = null
  #index = 0
  #since = 0
  #turn = 0
  #gap = 66
  #wide = 66
  #haste = 1.6
  #spin = 0
  #whirl = 0
  #recoil = new Springs(3)
  #ax = 1
  #az = 0
  #held: Crag | null = null
  #marks = new Uint8Array(24)
  #drip = 0
  #was = new Float32Array(HEADS)
  #rovers: Rover[]
  #spinning = 0
  #bend = (puppet: Puppet) => twist(puppet, 0, this.#spinning, this.#spinning * 0.6, 0)

  constructor(realm: Realm) {
    this.#realm = realm
    this.marulho = new Marulho(realm.stage)
    this.fossa = new Fossa(realm.stage)
    this.#rovers = [realm.rover(0), realm.rover(0)]
  }

  get about() {
    return this.on && this.clock > 3
  }

  #ships() {
    if (this.#traffic) return this.#traffic
    const packs = (this.#realm.joined as any)?.regions?.data as Map<string, { movers?: Mover[] }> | undefined
    const movers = packs?.get('costa')?.movers
    if (!movers) return null
    this.#traffic = new Traffic(movers)
    return this.#traffic
  }

  #away() {
    const { position } = this.#realm.ctx.car
    return Math.hypot(position.x - ARENA.x, position.z - ARENA.z)
  }

  #busy() {
    if (this.#realm.raid) return true
    const ships = this.#realm.fleet?.quarries
    if (ships) for (const ship of ships) if (Math.hypot(ship.x - ARENA.x, ship.z - ARENA.z) < 130) return true
    const traffic = this.#ships()
    return traffic ? !traffic.clear(ARENA.x, ARENA.z, 84, this.#realm.time, LONG) : false
  }

  start() {
    const { position } = this.#realm.ctx.car
    this.on = true
    this.clock = 0
    this.#index = 0
    this.beat = 'omen'
    this.#since = 0
    this.#turn = Math.atan2(position.z - ARENA.z, position.x - ARENA.x) + Math.PI / 2 + (this.random() - 0.5) * 0.5
    this.#gap = this.#wide = 66
    this.#haste = 1.6
    this.#spin = this.#whirl = 0
    this.#recoil.set(0, 0)
    this.#recoil.set(1, 0)
    this.#recoil.set(2, 66)
    this.#held = null
    this.fossa.settle()
    this.fossa.y = this.marulho.y = DOWN
    this.#place(0)
    this.marulho.settle()
    this.#was.fill(-1)
    this.#begin('omen')
  }

  stop() {
    this.on = false
    this.wait = EVERY
    this.beat = 'end'
    this.fossa.y = this.marulho.y = -60
    for (const crag of this.crags) crag.live = false
    for (const wave of this.waves) wave.done = true
    for (const rover of this.#rovers) {
      rover.r = 0
      rover.y = -1e4
    }
  }

  #once(i: number, time: number) {
    if (this.#since < time || this.#marks[i]) return false
    this.#marks[i] = 1
    return true
  }

  #tell(kin: 'marulho' | 'fossa', act: string) {
    const { x, y, z } = this[kin]
    this.#realm.tell(kin, act, x, y, z)
  }

  #voice(rate: number, volume = 1, name = 'horn') {
    const { x, z } = this.fossa
    this.#realm.sound(name, x, 12, z, volume, rate, 150)
  }

  #sing(i: number, rate: number, volume = 0.8, name = 'horn') {
    const { spot } = this.marulho.heads[i]
    this.#realm.sound(name, spot[0], spot[1], spot[2], volume, rate, 130)
  }

  wave(x: number, z: number, power: number) {
    const wave = this.waves.find(({ done }) => done)
    if (!wave) return
    Object.assign(wave, { x, z, age: 0, power, done: false })
    const { mist } = this.#realm
    for (let i = 0; i < 3; i++) mist.ring(x, 0, z, 5 + i * 3, 74 + power * 34 - i * 14, 4.6 + i * 0.7, i * 0.34)
  }

  splash(x: number, z: number, power: number) {
    const { mist, calm } = this.#realm
    const wide = 4 + power * 7
    mist.crown(x, 0, z, wide, 7 + power * 12, 1.4 + power * 0.7)
    mist.crown(x, 0, z, wide * 0.55, 10 + power * 17, 1.6 + power * 0.7, 0.08)
    const many = Math.round((calm ? 5 : 13) * Math.min(1.6, 0.5 + power))
    for (let i = 0; i < many; i++) {
      const turn = ((i + this.random() * 0.5) / many) * TAU
      const out = (3 + this.random() * 6) * (0.5 + power * 0.6)
      mist.puff(x + Math.cos(turn) * wide * 0.4, 0.6, z + Math.sin(turn) * wide * 0.4, Math.cos(turn) * out, (10 + this.random() * 17) * (0.5 + power * 0.55), Math.sin(turn) * out, (3 + this.random() * 3) * (0.6 + power * 0.5), 1.5 + this.random())
      mist.drop(x + Math.cos(turn) * wide * 0.4, 0.6, z + Math.sin(turn) * wide * 0.4, Math.cos(turn) * out * 1.4, 8 + this.random() * 10 * power, Math.sin(turn) * out * 1.4, 0.7 + this.random() * 0.5, 2)
    }
    this.#realm.sound('splash', x, 0, z, Math.min(1, 0.6 + power * 0.4), 0.62 - power * 0.18, 110)
  }

  #strike(x: number, y: number, z: number, power: number) {
    const { mist, calm, joined } = this.#realm
    const many = calm ? 6 : 14
    for (let i = 0; i < many; i++) {
      const turn = this.random() * TAU
      const out = 3 + this.random() * 7
      mist.ash(x, y, z, Math.cos(turn) * out, 1 + this.random() * 6, Math.sin(turn) * out, 2 + this.random() * 2.6, 0.9 + this.random() * 0.7)
      mist.dust(x, y, z, Math.cos(turn) * out * 1.6, 3 + this.random() * 9, Math.sin(turn) * out * 1.6, 0.5, 1.6)
    }
    this.#realm.sound('thump', x, y, z, 1, 0.34, 160)
    this.#realm.sound('stone', x, y, z, 0.9, 0.42, 130)
    const away = this.#away()
    if (!calm && away < 260) joined?.rig.kick(0.5 * power * ease(260, 60, away))
  }

  #begin(beat: Beat) {
    const { fossa, marulho } = this
    this.beat = beat
    this.#since = 0
    this.#haste = 1.6
    this.#marks.fill(0)
    switch (beat) {
      case 'omen':
        this.#tell('fossa', 'omen')
        this.omen?.(ARENA.x, ARENA.z)
        this.#realm.sound('horn', ARENA.x, 0, ARENA.z, 0.7, 0.16, 180)
        break
      case 'rise':
        fossa.stalk = 1
        fossa.glow = 1.1
        this.#tell('fossa', 'rise')
        break
      case 'heads':
        this.#tell('marulho', 'rise')
        break
      case 'circle':
        this.#spin = -0.12 * Math.sign(this.#askew() || 1)
        this.#gap = 63
        fossa.jaws = 0
        for (const arm of fossa.arms) Object.assign(arm, { raise: 0.25, reach: 0.1, out: 0.2 })
        break
      case 'shove':
        this.#spin *= 0.2
        break
      case 'spout':
        this.#gap = 64
        this.#spin = Math.sign(this.#spin || 1) * 0.045
        break
      case 'lift':
        this.#gap = 66
        this.#spin *= 0.4
        break
      case 'bite':
        this.#gap = 48
        break
      case 'stone':
        this.#gap = 63
        this.#spin = Math.sign(this.#whirl || 1) * 0.06
        break
      case 'slam':
        this.#gap = 58
        this.#spin = 0
        break
      case 'daze':
        this.#gap = 55
        this.#tell('fossa', 'daze')
        break
      case 'tired':
        this.#gap = 51
        fossa.aim = 0
        for (const arm of fossa.arms) Object.assign(arm, { raise: -0.15, reach: 0, out: 0.1 })
        break
      case 'sink':
        this.#gap = 62
        this.#tell('marulho', 'draw')
        break
      case 'end':
        this.stop()
        break
    }
    if (beat !== 'end') for (const head of marulho.heads) head.quick = 2.8
  }

  #place(dt: number) {
    const { fossa, marulho } = this
    const recoil = this.#recoil
    const off = this.#askew()
    const lean = clamp((Math.abs(off) - 0.3) * 0.5, 0, 0.16)
    this.#whirl += (this.#spin * (off * this.#spin > 0 ? 1 - lean * 6 : 1) - Math.sign(off) * lean - this.#whirl) * damp(1.1, dt)
    this.#turn += this.#whirl * dt
    this.#wide = recoil.pull(2, this.#gap, this.#haste, 0.82, dt)
    recoil.pull(0, 0, 1.6, 0.8, dt)
    recoil.pull(1, 0, 1.6, 0.8, dt)
    this.#ax = Math.cos(this.#turn)
    this.#az = Math.sin(this.#turn)
    const half = this.#wide / 2
    marulho.x = ARENA.x + this.#ax * (half + recoil.at[0])
    marulho.z = ARENA.z + this.#az * (half + recoil.at[0])
    fossa.x = ARENA.x - this.#ax * (half + recoil.at[1])
    fossa.z = ARENA.z - this.#az * (half + recoil.at[1])
    marulho.yaw = Math.atan2(this.#ax, this.#az)
    fossa.yaw = Math.atan2(-this.#ax, -this.#az)
    fossa.stride = -this.#whirl * half
    fossa.push = (this.#gap - this.#wide) * -0.5
  }

  #askew() {
    const { position } = this.#realm.ctx.car
    const off = wrapAngle(this.#turn - Math.atan2(position.z - ARENA.z, position.x - ARENA.x) - Math.PI / 2)
    return Math.abs(off) > Math.PI / 2 ? wrapAngle(off + Math.PI) : off
  }

  #lob(crag: Crag, x: number, y: number, z: number, time: number) {
    crag.vx = (x - crag.x) / time
    crag.vy = (y - crag.y) / time + FALL * time * 0.5
    crag.vz = (z - crag.z) / time
    crag.age = 0
    crag.spin = 2.4
    this.#held = null
  }

  #grab(size: number) {
    const crag = this.crags.find(({ live }) => !live)
    if (!crag) return null
    Object.assign(crag, { size, age: 0, vx: 0, vy: 0, vz: 0, spin: 0, hit: false, live: true })
    this.#held = crag
    return crag
  }

  #guard(share = 1) {
    const { fossa, marulho } = this
    for (let i = 0; i < HEADS; i++) {
      const t = this.clock * (0.5 + i * 0.09) + i * 1.7
      marulho.look(i, fossa.x + Math.sin(t) * 7 * share, 11 + Math.sin(t * 1.4) * 4, fossa.z + Math.cos(t) * 7 * share)
      const head = marulho.heads[i]
      const stance = STANCE[i]
      head.fore = stance.fore + Math.sin(t * 1.1) * 0.15
      head.side = stance.side + Math.sin(t * 0.8 + 1) * 0.18
      head.curl = stance.curl + Math.sin(t * 0.9) * 0.18
      head.nod += stance.nod
      head.jaw = 0.12 + Math.max(0, Math.sin(t * 1.9)) * 0.16
      head.tilt = Math.sin(t * 0.7) * 0.12
      head.weave = 1
    }
  }

  #play() {
    const { fossa, marulho, clock } = this
    const { heads } = marulho
    const { mist, ctx } = this.#realm
    const { position: car } = ctx.car
    const t = this.#since
    const right = fossa.arms[0]
    const left = fossa.arms[1]
    switch (this.beat) {
      case 'omen': {
        if (this.#drip < 0) {
          this.#drip = 0.16
          const turn = this.random() * TAU
          const out = this.random() * 15
          mist.puff(fossa.x + Math.cos(turn) * out, 0.1, fossa.z + Math.sin(turn) * out, 0, 0.7, 0, 1.2 + this.random() * 1.6, 1.3)
          if (this.random() < 0.4) mist.ring(fossa.x + Math.cos(turn) * out, 0, fossa.z + Math.sin(turn) * out, 1, 7, 2)
        }
        break
      }
      case 'rise': {
        const k = ease(0, 6.6, t)
        fossa.y = lerp(DOWN + 12, RIDE, k)
        fossa.jaws = ease(3.4, 4.6, t) * ease(6.4, 5.4, t)
        right.raise = left.raise = 0.5 * ease(3, 5, t) * ease(7, 5.6, t)
        if (this.#once(0, 0.3)) this.#voice(0.2, 0.9)
        if (this.#once(1, 2.4)) this.splash(fossa.lamp[0], fossa.lamp[2], 0.35)
        if (this.#once(2, 3.5)) {
          for (let i = 0; i < 4; i++) this.splash(fossa.x + Math.cos(i * 1.57 + 0.4) * 14, fossa.z + Math.sin(i * 1.57 + 0.4) * 14, 0.7)
          this.wave(fossa.x, fossa.z, 0.55)
        }
        if (this.#once(3, 4.4)) this.#voice(0.27, 1)
        if (this.#drip < 0 && fossa.y > -26) {
          this.#drip = 0.07
          const turn = this.random() * TAU
          const wide = 9 + this.random() * 19
          const high = Math.max(0.5, fossa.y + 5 + this.random() * 8)
          mist.puff(fossa.x + Math.cos(turn) * wide, high, fossa.z + Math.sin(turn) * wide, 0, -5, 0, 1.6 + this.random() * 1.8, 1)
          if (this.random() < 0.3) mist.crown(fossa.x + Math.cos(turn) * wide, 0, fossa.z + Math.sin(turn) * wide, 2.2, 3.4, 1)
        }
        break
      }
      case 'heads': {
        marulho.y = lerp(DOWN, 0, ease(0, 7, t))
        this.#guard(0.6)
        for (let i = 0; i < HEADS; i++) {
          const { spot } = heads[i]
          heads[i].nod = lerp(0.9, heads[i].nod, ease(-2, 9, spot[1]))
          if (spot[1] > 0 && this.#was[i] <= 0) {
            this.splash(spot[0], spot[2], 0.42)
            this.#sing(i, 0.5 + i * 0.09, 0.6)
          }
          this.#was[i] = spot[1]
          if (this.#drip < 0 && spot[1] > 1 && spot[1] < 20) mist.puff(spot[0], spot[1] - 1.5, spot[2], 0, -4, 0, 1.5, 0.9)
        }
        if (this.#drip < 0) this.#drip = 0.09
        if (this.#once(0, 5.4)) {
          this.splash(marulho.x + this.#ax * 8, marulho.z + this.#az * 8, 0.8)
          this.splash(marulho.x - this.#ax * 9, marulho.z - this.#az * 9, 0.8)
          this.wave(marulho.x, marulho.z, 0.5)
        }
        right.raise = left.raise = 0.3
        fossa.jaws = 0
        break
      }
      case 'chorus': {
        this.#guard()
        for (let i = 0; i < HEADS; i++) {
          const k = ease(i * 0.13, i * 0.13 + 0.35, t) * ease(2.3, 1.7, t)
          heads[i].fore = lerp(heads[i].fore, -0.22, k)
          heads[i].nod = lerp(heads[i].nod, 0.42, k)
          heads[i].jaw = Math.max(heads[i].jaw, k * 1.05)
          if (this.#once(i, i * 0.13 + 0.1)) this.#sing(i, [0.42, 0.52, 0.7, 0.36, 0.3][i], 0.8)
        }
        const answer = ease(0.8, 1.3, t) * ease(2.5, 2, t)
        right.raise = left.raise = 0.3 + answer * 0.6
        right.out = left.out = answer * 0.7
        fossa.jaws = answer
        fossa.glow = 1.1 + answer * 0.5
        if (this.#once(9, 0.9)) {
          this.#voice(0.24, 1)
          fossa.fury = 1
        }
        break
      }
      case 'circle': {
        this.#guard()
        const near = Math.hypot(car.x - marulho.x, car.z - marulho.z) < 360
        if (near && t > 1.4 && t < 4.4) {
          marulho.look(FRIEND, car.x, car.y + 1, car.z)
          heads[FRIEND].tilt = 0.34 * Math.sin((t - 1.4) * 2)
          heads[FRIEND].jaw = 0.18
          if (t > 2) {
            marulho.look(ENVY, heads[FRIEND].spot[0], heads[FRIEND].spot[1], heads[FRIEND].spot[2])
            heads[ENVY].side = -0.3
          }
          if (this.#once(3, 1.5)) this.#sing(FRIEND, 0.95, 0.7)
        }
        if (t > 4.2 && t < 5.4) {
          const { spot } = heads[ENVY]
          marulho.look(BITE, spot[0], spot[1], spot[2])
          heads[BITE].side = -0.5
          heads[BITE].jaw = t < 4.8 ? 1 : 0
          heads[BITE].quick = 5
          if (t > 4.8) heads[ENVY].side = -0.5
          if (this.#once(4, 4.8)) this.#sing(ENVY, 1.1, 0.6)
        }
        this.#mirror()
        break
      }
      case 'shove': {
        this.#guard()
        const wind = ease(0, 0.9, t) * ease(1.35, 1.1, t)
        const go = ease(1.05, 1.45, t) * ease(2.5, 1.9, t)
        const jab = ease(3.1, 3.4, t) * ease(4.3, 3.8, t)
        fossa.quick = go > 0.1 || jab > 0.1 ? 8 : 4
        right.raise = 0.25 + wind * 0.35
        right.out = wind
        right.reach = go * 1.15 - wind * 0.3
        left.out = ease(2.4, 3, t) * ease(3.3, 3.1, t) * 0.8
        left.reach = jab
        fossa.tip = -go * 0.08 - jab * 0.05
        this.#gap = t < 1 ? 69 : t < 1.9 ? 38 : t < 2.9 ? 58 : t < 3.8 ? 42 : 61
        this.#haste = t < 1 ? 1.8 : t < 1.9 ? 4.4 : t < 2.9 ? 1.9 : t < 3.8 ? 3.4 : 1.4
        if (this.#once(0, 0.2)) this.#voice(0.3, 0.8)
        if (this.#once(1, 1.5)) this.#blow(fossa.fists[0], 1.5, 24)
        if (this.#once(2, 3.4)) this.#blow(fossa.fists[1], 0.9, 13)
        break
      }
      case 'spout': {
        this.#guard()
        fossa.quick = 4
        const dive = ease(0, 0.7, t) * ease(2, 1.5, t)
        const blow = ease(2.1, 2.5, t) * ease(4.7, 4.3, t)
        for (const i of [FRIEND, ENVY]) {
          const head = heads[i]
          head.quick = 4.4
          head.fore = lerp(lerp(head.fore, 1.45, dive), -0.12, blow)
          head.nod = lerp(lerp(head.nod, -0.9, dive), 0.24, blow)
          head.curl = lerp(lerp(head.curl, -0.3, dive), 0.75, blow)
          head.jaw = Math.max(dive * 0.7, blow * 0.75)
          head.weave = 1 - blow * 0.7
          if (this.#once(i, 0.75 + i * 0.12)) this.splash(head.mouth[0], head.mouth[2], 0.35)
        }
        if (blow > 0.5 && this.#drip < 0) {
          this.#drip = 0.045
          for (const i of [FRIEND, ENVY]) {
            const { mouth } = heads[i]
            const time = 1.05
            const wide = (this.random() - 0.5) * 9
            const tx = fossa.x - this.#az * wide + (this.random() - 0.5) * 3
            const tz = fossa.z + this.#ax * wide + (this.random() - 0.5) * 3
            const vy = (fossa.y + 7 - mouth[1]) / time + 2.4 * time * 0.5 + 2.6
            const drag = 1.7
            const push = drag / (1 - Math.exp(-drag * time))
            mist.puff(mouth[0], mouth[1], mouth[2], (tx - mouth[0]) * push, vy * 1.5, (tz - mouth[2]) * push, 3.4, 1.25)
          }
          if (this.random() < 0.35) mist.crown(fossa.x + this.#ax * 7 + (this.random() - 0.5) * 14, fossa.y + 5.6, fossa.z + this.#az * 7 + (this.random() - 0.5) * 14, 3.6, 5.4, 0.8)
          if (this.random() < 0.4) mist.puff(fossa.x + this.#ax * 6 + (this.random() - 0.5) * 16, fossa.y + 7, fossa.z + this.#az * 6 + (this.random() - 0.5) * 16, 0, 9 + this.random() * 5, 0, 4.4, 1.9)
        }
        if (this.#once(8, 2.3)) {
          this.#realm.sound('splash', fossa.x, 8, fossa.z, 1, 0.5, 130)
          this.#tell('marulho', 'spout')
        }
        if (this.#once(9, 3.2)) this.#realm.sound('splash', fossa.x, 8, fossa.z, 1, 0.42, 130)
        if (this.#once(10, 3)) this.#voice(0.34, 0.7)
        right.raise = left.raise = 0.25 + blow * 0.75
        right.reach = left.reach = blow * 0.55
        fossa.tip = blow * 0.05
        fossa.glow = 1.1 - blow * 0.75
        fossa.jaws = blow * 0.4
        break
      }
      case 'lift': {
        this.#guard()
        const down = ease(0, 0.7, t) * ease(1.6, 1.2, t)
        const up = ease(1.3, 2.1, t) * ease(3.35, 3.1, t)
        const throwing = ease(3.1, 3.3, t) * ease(4.3, 3.8, t)
        fossa.quick = throwing > 0.1 ? 9 : 4.4
        right.raise = left.raise = -0.55 * down + up * 1.05 + throwing * 0.1 + 0.2 * ease(4, 5, t)
        right.reach = left.reach = down * 0.5 + up * 0.5 + throwing * 0.8
        fossa.tip = down * -0.1 + up * 0.09 - throwing * 0.12
        fossa.glow = 1.1 + up * 0.4
        if (this.#once(0, 0.75)) this.splash((fossa.fists[0][0] + fossa.fists[1][0]) / 2, (fossa.fists[0][2] + fossa.fists[1][2]) / 2, 0.5)
        if (this.#once(1, 1.25)) {
          this.#grab(7)
          this.#voice(0.28, 0.9)
        }
        if (this.#held) {
          const [a, b] = fossa.fists
          const shake = up * Math.sin(t * 31) * 0.12
          this.#held.x = (a[0] + b[0]) / 2 + shake
          this.#held.y = (a[1] + b[1]) / 2 + 2.2
          this.#held.z = (a[2] + b[2]) / 2
          if (this.#drip < 0) {
            this.#drip = 0.1
            mist.puff(this.#held.x, this.#held.y - 2, this.#held.z, 0, -3, 0, 1.4, 0.9)
          }
        }
        if (this.#once(2, 3.2) && this.#held) {
          const flip = (car.x - marulho.x) * -this.#az + (car.z - marulho.z) * this.#ax > 0 ? -1 : 1
          const x = marulho.x + this.#ax * 21 - this.#az * flip * 15
          const z = marulho.z + this.#az * 21 + this.#ax * flip * 15
          this.#lob(this.#held, x, 0, z, 2.3)
          this.#tell('fossa', 'throw')
          this.#realm.sound('thump', fossa.x, 12, fossa.z, 1, 0.4, 130)
        }
        if (t > 2.6 && t < 5.2) {
          const duck = ease(2.6, 3.4, t) * ease(5.2, 4.8, t)
          for (let i = 0; i < HEADS; i++) {
            const s = [0.9, -0.9, 0.7, -0.7, 0.5][i]
            heads[i].side = lerp(heads[i].side, -s, duck)
            heads[i].fore = lerp(heads[i].fore, 0.9, duck)
            heads[i].quick = 4.6
            const crag = this.crags.find(({ live }) => live)
            if (crag) marulho.look(i, crag.x, crag.y, crag.z)
          }
        }
        break
      }
      case 'bite': {
        this.#guard()
        const hold = ease(0.8, 1.3, t) * ease(5.2, 5, t)
        this.#spin = t < 1.2 || t > 5 ? 0 : Math.sign(this.#whirl || 1) * 0.17
        this.#gap = t < 5 ? 47 : 62
        const wring = hold * Math.sin(t * 6.4) * 0.24
        fossa.quick = 6
        right.raise = 0.3 + hold * 0.2 + wring
        left.raise = 0.3 + hold * 0.2 - wring
        right.reach = left.reach = 0.45 * hold
        fossa.jaws = hold * 0.7
        fossa.tip = wring * 0.12
        for (const [i, hand] of [[ENVY, 1], [BITE, 0]] as const) {
          const head = heads[i]
          const fist = fossa.fists[hand]
          head.quick = 6.5
          head.weave = 0.2
          marulho.look(i, fist[0], fist[1], fist[2])
          head.fore = lerp(head.fore, 1.02, hold)
          head.side = lerp(head.side, i === BITE ? -0.24 : 0.2, hold)
          head.curl = lerp(head.curl, 0.05, hold)
          head.jaw = t < 1.35 ? hold * 1.1 : hold * 0.3
          head.tilt = hold * (0.35 + wring) * (i === BITE ? 1 : -1)
        }
        heads[COPY].jaw = 0.5 + 0.5 * Math.sin(t * 9)
        heads[COPY].fore = 0.6 * hold
        if (t > 1.6 && t < 4.6) {
          marulho.look(FRIEND, car.x, car.y + 1, car.z)
          heads[FRIEND].tilt = 0.3
        }
        if (this.#once(0, 1.35)) {
          this.#strike(fossa.fists[0][0], fossa.fists[0][1], fossa.fists[0][2], 0.6)
          this.#tell('marulho', 'bite')
        }
        if (this.#once(1, 2.6)) this.#voice(0.36, 0.8)
        if (this.#once(2, 3.3)) this.splash((fossa.x + marulho.x) / 2, (fossa.z + marulho.z) / 2, 0.45)
        if (this.#once(3, 5.05)) {
          this.#recoil.kick(0, 9)
          this.#recoil.kick(1, 7)
          marulho.shove(this.#ax, this.#az, 0.9)
          fossa.shove(-this.#ax, -this.#az, 0.7)
          this.splash((fossa.x + marulho.x) / 2, (fossa.z + marulho.z) / 2, 0.75)
          this.wave((fossa.x + marulho.x) / 2, (fossa.z + marulho.z) / 2, 0.5)
          for (const i of [ENVY, BITE]) this.#sing(i, 0.8, 0.6)
        }
        break
      }
      case 'stone': {
        this.#guard()
        const dive = ease(0, 0.6, t) * ease(1.6, 1.2, t)
        const up = ease(1.4, 1.9, t) * ease(2.6, 2.4, t)
        const head = heads[BITE]
        head.quick = 5
        head.fore = lerp(lerp(head.fore, 1.5, dive), -0.35, up)
        head.nod = lerp(lerp(head.nod, -1, dive), 0.5, up)
        head.curl = lerp(lerp(head.curl, -0.3, dive), 0.9, up)
        head.jaw = this.#held ? 0.7 : Math.max(dive, up * 0.4)
        if (this.#once(0, 0.8)) this.splash(head.mouth[0], head.mouth[2], 0.35)
        if (this.#once(1, 1.25)) this.#grab(4.2)
        if (this.#held) {
          this.#held.x = head.mouth[0]
          this.#held.y = head.mouth[1] - 1
          this.#held.z = head.mouth[2]
        }
        if (this.#once(2, 2.45) && this.#held) {
          this.#lob(this.#held, fossa.x + this.#ax * 3, fossa.y + 6.5, fossa.z + this.#az * 3, 1.25)
          this.#held = null
          this.#sing(BITE, 0.6, 0.8)
        }
        right.raise = left.raise = 0.3 + ease(2.6, 3.2, t) * ease(4.4, 3.9, t) * 0.4
        fossa.quick = 4
        break
      }
      case 'slam': {
        this.#guard(0.5)
        const up = ease(0, 1.7, t) * ease(2.5, 2.2, t)
        const down = ease(2.2, 2.5, t) * ease(4.2, 3.2, t)
        fossa.quick = t > 2.2 && t < 3 ? 8.4 : 3.6
        right.raise = left.raise = up * 1.5 - down * 0.42 + 0.25 * ease(4, 5, t)
        right.reach = left.reach = up * 0.2 + down * 0.7
        right.out = left.out = up * 0.3
        fossa.tip = up * 0.27 - down * 0.17
        fossa.y = RIDE + up * 2.6 - down * 0.7
        fossa.glow = 1.1 + up * 0.8
        fossa.jaws = up
        for (let i = 0; i < HEADS; i++) {
          const fear = ease(0.4 + i * 0.12, 1.3 + i * 0.12, t) * ease(4.6, 3.6, t)
          heads[i].fore = lerp(heads[i].fore, -0.42, fear)
          heads[i].curl = lerp(heads[i].curl, 1, fear)
          heads[i].jaw = fear * 0.4
          marulho.look(i, fossa.fists[i % 2][0], fossa.fists[i % 2][1], fossa.fists[i % 2][2])
        }
        if (this.#once(0, 0.3)) this.#voice(0.22, 1)
        if (this.#once(1, 2.52)) {
          const x = (fossa.fists[0][0] + fossa.fists[1][0]) / 2
          const z = (fossa.fists[0][2] + fossa.fists[1][2]) / 2
          this.splash(x, z, 2.1)
          this.splash(fossa.fists[0][0], fossa.fists[0][2], 1.1)
          this.splash(fossa.fists[1][0], fossa.fists[1][2], 1.1)
          this.wave(x, z, 1.35)
          this.#strike(x, 3, z, 1.1)
          this.#recoil.kick(0, 12)
          marulho.shove(this.#ax, this.#az, 1.3)
          this.#tell('fossa', 'slam')
        }
        break
      }
      case 'daze': {
        const swing = Math.sin(t * 1.5) * 0.62 * ease(0, 1, t)
        fossa.aim = swing
        fossa.glow = 1.5 + 0.2 * Math.sin(t * 3)
        fossa.quick = 3
        right.raise = left.raise = 0.12
        right.out = left.out = 0.3
        const [lx, ly, lz] = fossa.lamp
        const wake = ease(4.95, 5.2, t)
        for (let i = 0; i < HEADS; i++) {
          const head = heads[i]
          const lag = Math.sin(t * 1.5 - 0.25 - i * 0.16) * 14 * (1 - wake)
          marulho.look(i, lx - this.#az * lag * 0.3, ly, lz + this.#ax * lag * 0.3)
          head.weave = 0.25
          head.tilt = Math.sin(t * 1.5 - 0.4 - i * 0.2) * 0.42 * (1 - wake)
          head.jaw = 0.3 * (1 - wake) + wake * 0.6
          head.fore = 0.34 + 0.1 * i * (1 - wake)
          head.side = Math.sin(t * 1.5 - 0.5 - i * 0.16) * 0.3 * (1 - wake)
          head.curl = 0.35
        }
        const doze = ease(2.2, 4.4, t) * (1 - wake)
        heads[SLEEP].nod = lerp(heads[SLEEP].nod, -0.95, doze)
        heads[SLEEP].fore = lerp(heads[SLEEP].fore, 0.95, doze)
        heads[SLEEP].side = lerp(heads[SLEEP].side, -0.7, doze)
        if (this.#once(0, 4.95)) {
          for (const i of [COPY, SLEEP, ENVY]) this.#sing(i, 0.85 + i * 0.1, 0.6)
          marulho.springs.kick(COPY * 7 + 1, -2.4)
          marulho.springs.kick(SLEEP * 7, -3)
        }
        break
      }
      case 'tired': {
        this.#guard(0.4)
        const puff = 0.5 + 0.5 * Math.sin(t * 3.4)
        for (let i = 0; i < HEADS; i++) {
          const head = heads[i]
          head.fore = 0.72 + i * 0.05 + puff * 0.06
          head.nod = -0.28 + puff * 0.1
          head.curl = 0.12
          head.jaw = 0.25 + puff * 0.35
          head.quick = 2
        }
        fossa.tip = -0.05 + puff * 0.025
        fossa.jaws = puff * 0.5
        fossa.glow = 0.8
        fossa.y = RIDE - 1.6 * ease(0, 2, t)
        if (this.#once(0, 2.6)) this.#blow(fossa.fists[0], 0.3, 3)
        if (this.#once(1, 0.8)) this.#voice(0.19, 0.7)
        break
      }
      case 'sink': {
        this.#spin = 0
        const away = ease(1.5, 9.5, t)
        fossa.y = lerp(RIDE - 1.6, DOWN + 8, away * away)
        fossa.glow = 0.9 * ease(10.5, 8, t)
        fossa.jaws = 0
        marulho.y = lerp(0, DOWN, ease(4.2, 13, t) ** 1.4)
        const order = [4, 2, 1, 0, 3]
        for (let i = 0; i < HEADS; i++) {
          const head = heads[i]
          const gone = i === FRIEND ? 0 : ease(2 + order[i] * 0.8, 5 + order[i] * 0.8, t)
          marulho.look(i, fossa.x, 6, fossa.z)
          head.fore = 0.5 + gone * 0.9
          head.nod = -0.2 - gone * 0.7
          head.jaw = 0.1
          head.quick = 2
          if (head.spot[1] < 0.6 && this.#was[i] >= 0.6) this.splash(head.spot[0], head.spot[2], 0.3)
          this.#was[i] = head.spot[1]
        }
        const bye = heads[FRIEND]
        marulho.look(FRIEND, car.x, car.y + 1, car.z)
        bye.fore = -0.05
        bye.curl = 0.2
        bye.nod += Math.sin(clamp((t - 7) * 3.2, 0, TAU)) * -0.3
        bye.tilt = 0.3 * ease(5, 6, t)
        bye.jaw = 0.12
        if (this.#once(5, 7)) this.#sing(FRIEND, 0.95, 0.7)
        if (this.#once(6, 4.6)) this.splash(fossa.x, fossa.z, 0.9)
        if (this.#once(7, 8.4)) this.splash(marulho.x, marulho.z, 0.9)
        if (this.#drip < 0 && clock < LONG - 1) {
          this.#drip = 0.12
          const own = this.random() < 0.5 ? fossa : marulho
          const turn = this.random() * TAU
          const out = 6 + this.random() * 14
          mist.puff(own.x + Math.cos(turn) * out, 0.2, own.z + Math.sin(turn) * out, 0, 1.2, 0, 1.6 + this.random() * 1.6, 1.4)
          if (this.random() < 0.25) mist.ring(own.x + Math.cos(turn) * out, 0, own.z + Math.sin(turn) * out, 2, 12, 2.4)
        }
        break
      }
    }
  }

  #mirror() {
    const { heads } = this.marulho
    const model = heads[ENVY]
    const copy = heads[COPY]
    copy.fore += (model.fore - copy.fore) * 0.8
    copy.side = -model.side
    copy.tilt = -model.tilt
    copy.jaw = model.jaw
    copy.quick = 1.8
  }

  #blow(spot: Float32Array, power: number, throwing: number) {
    const { marulho, fossa } = this
    this.#strike(spot[0], Math.max(spot[1], 3), spot[2], power)
    this.splash(spot[0], spot[2], 0.5 + power * 0.5)
    this.wave(spot[0], spot[2], power * 0.75)
    this.#recoil.kick(0, throwing)
    marulho.shove(this.#ax, this.#az, power)
    fossa.shove(-this.#ax, -this.#az, power * 0.3)
    for (const head of marulho.heads) head.jaw = 0.9
    this.#sing(BITE, 0.62, 0.8)
    this.#tell('fossa', 'shove')
  }

  #fly(dt: number) {
    const { fossa } = this
    const { mist } = this.#realm
    for (const crag of this.crags) {
      if (!crag.live || crag === this.#held) continue
      crag.age += dt
      if (crag.age > 0 && (crag.vx || crag.vz)) crag.vy -= FALL * dt
      crag.x += crag.vx * dt
      crag.y += crag.vy * dt
      crag.z += crag.vz * dt
      if (this.#drip < 0) mist.puff(crag.x, crag.y, crag.z, crag.vx * 0.2, 0, crag.vz * 0.2, 1.3, 0.9)
      if (!crag.hit && this.beat === 'stone' && crag.age > 0.9 && crag.y < fossa.y + 8 && Math.hypot(crag.x - fossa.x, crag.z - fossa.z) < 9) {
        crag.hit = true
        this.#strike(crag.x, crag.y, crag.z, 0.9)
        fossa.shove(-this.#ax, -this.#az, 1.2)
        fossa.fury = 1
        this.#recoil.kick(1, 6)
        this.#voice(0.4, 1)
        this.#tell('marulho', 'stone')
        crag.vx = -this.#ax * 9 - this.#az * 12
        crag.vz = -this.#az * 9 + this.#ax * 12
        crag.vy = 9
      }
      if (crag.y < -crag.size * 0.3 && crag.vy < 0) {
        const big = crag.size > 6
        this.splash(crag.x, crag.z, big ? 1.7 : 0.7)
        this.wave(crag.x, crag.z, big ? 1 : 0.4)
        crag.live = false
      }
    }
  }

  #surf(dt: number) {
    const { ctx, joined, calm, mist } = this.#realm
    const { car } = ctx
    const hull = (joined as any)?.vehicle?.body
    const riding = (joined as any)?.vehicle?.ride || (joined as any)?.paused
    for (const wave of this.waves) {
      if (wave.done) continue
      wave.age += dt
      const front = 8 + wave.age * PACE
      const dx = car.position.x - wave.x
      const dz = car.position.z - wave.z
      const away = Math.hypot(dx, dz) || 1
      if (front > 250) wave.done = true
      if (front < away) continue
      wave.done = true
      if (!car.afloat || away > 230) continue
      const power = wave.power * ease(235, 40, away)
      const ox = dx / away
      const oz = dz / away
      if (hull && !riding) {
        const v = hull.linvel()
        hull.setLinvel({ x: v.x + ox * 3.1 * power, y: Math.min(v.y + 3.4 * power, 5), z: v.z + oz * 3.1 * power }, true)
        const w = hull.angvel()
        hull.setAngvel({ x: w.x - oz * 0.7 * power, y: w.y, z: w.z + ox * 0.7 * power }, true)
      }
      for (let i = 0; i < 9; i++) {
        const side = (i / 8 - 0.5) * 11
        mist.puff(car.position.x - ox * 3 - oz * side, 0.3, car.position.z - oz * 3 + ox * side, ox * 3, 2.4 + this.random() * 2, oz * 3, 1 + this.random(), 0.9)
      }
      this.#realm.sound('splash', car.position.x - ox * 3, 0, car.position.z - oz * 3, 0.6 * power + 0.2, 0.8, 20)
      if (!calm) joined?.rig.kick(0.35 * power)
    }
  }

  #wall(dt: number) {
    const { ctx, joined } = this.#realm
    const { car } = ctx
    const hull = (joined as any)?.vehicle?.body
    if (!car.afloat || !hull || (joined as any).paused || (joined as any).vehicle.ride) return
    const { fossa, marulho } = this
    const both = fossa.y > -18 && marulho.y > -18
    if (!both && fossa.y < -18 && marulho.y < -18) return
    const near = fossa.y > -18 ? fossa : marulho
    const rx = both ? marulho.x - fossa.x : 0
    const rz = both ? marulho.z - fossa.z : 0
    const k = both ? clamp(((car.position.x - fossa.x) * rx + (car.position.z - fossa.z) * rz) / (rx * rx + rz * rz), 0, 1) : 0
    let ox = car.position.x - near.x - rx * k
    let oz = car.position.z - near.z - rz * k
    const away = Math.hypot(ox, oz)
    if (away > WALL) return
    if (away < 0.5) {
      ox = -this.#az
      oz = this.#ax
    } else {
      ox /= away
      oz /= away
    }
    const v = hull.linvel()
    const inward = Math.min(0, v.x * ox + v.z * oz)
    const push = ((WALL - away) / WALL) * 44 * dt - inward * Math.min(1, dt * 6)
    hull.setLinvel({ x: v.x + ox * push, y: v.y, z: v.z + oz * push }, true)
  }

  update(dt: number) {
    const { ctx, storm } = this.#realm
    const away = this.#away()
    if (!this.on) {
      if (away > REACH) return
      this.wait -= dt
      if (storm > 0.6 && ctx.car.afloat && ctx.car.position.z > 340) this.wait = Math.min(this.wait, 5)
      if (this.wait > 0 || away < ROOM) return
      if (this.#busy()) {
        this.wait = 5
        return
      }
      this.start()
    }
    if (away > 760) return this.stop()
    this.clock += dt
    this.#since += dt
    this.#drip -= dt
    this.#spinning += dt * 1.9
    while (this.#index < SCORE.length - 1 && this.clock >= SCORE[this.#index + 1][0]) {
      this.#begin(SCORE[++this.#index][1])
      if (!this.on) return
    }
    this.#place(dt)
    this.fossa.gloom = this.marulho.gloom = Math.max(ctx.climate.night, storm)
    this.#play()
    this.fossa.update(dt)
    this.marulho.update(dt)
    this.#fly(dt)
    this.#surf(dt)
    this.#wall(dt)
    if (away < 260 && this.clock > 4) this.#show(away)
    const [a, b] = this.#rovers
    a.x = this.fossa.x
    a.y = this.fossa.y + 4
    a.z = this.fossa.z
    a.r = 34
    b.x = this.marulho.x
    b.y = this.marulho.y + 14
    b.z = this.marulho.z
    b.r = 32
  }

  #show(away: number) {
    const { fossa, marulho } = this
    let high = fossa.y + 17
    for (const { spot } of marulho.heads) if (spot[1] > high) high = spot[1]
    if (away > 40) this.#realm.heed((fossa.x + marulho.x) / 2, high, (fossa.z + marulho.z) / 2)
  }

  show() {
    if (!this.on) return
    const { stage } = this.#realm
    this.fossa.show(stage)
    this.marulho.show(stage)
    for (const crag of this.crags) if (crag.live) stage.draw(crag.extra, crag.x, crag.y, crag.z, crag.size, crag.spin ? this.#spinning * 0.7 : 0, crag.spin ? this.#spinning : 0, 0, this.#bend)
  }
}
