import { ruddy } from '../data/coats.ts'
import type { Seed } from '../types.ts'
import { Animal } from '../mind/animal.ts'

export type State = 'free' | 'freeze' | 'bolt' | 'dither' | 'hide' | 'ring' | 'duel' | 'emerge' | 'fall' | 'held' | 'gone'

export interface Leap {
  x: number
  y: number
  z: number
  tx: number
  ty: number
  tz: number
  high: number
  time: number
  length: number
}

export class Goat extends Animal {
  readonly full: number
  readonly cliff: boolean
  readonly kid: boolean
  readonly roam: number
  readonly coat: number
  readonly ruddy: boolean
  baseX: number
  baseZ: number
  goal = -1
  voiced = false
  state: State = 'free'
  timer = 0
  slow = 0
  whim: number
  rival: Goat | null = null
  rounds = 0
  side = 1
  perch = -1
  mother: Goat | null = null
  hops = 0
  vx = 0
  vy = 0
  vz = 0
  swing = 0
  swingSpeed = 0
  tip = 0
  tipSpeed = 0
  sheen = 0
  idleHands = 0
  den = -1
  nestX = 0
  nestZ = 0
  lag = 0
  readonly leap: Leap = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, high: 0, time: 0, length: 0 }

  constructor(seed: Seed, index: number, cliff: boolean, coat = index) {
    super(seed, index, NaN)
    this.cliff = cliff
    this.kid = this.young
    this.roam = this.radius
    this.coat = coat
    this.ruddy = ruddy('goat', coat)
    this.baseX = this.homeX
    this.baseZ = this.homeZ
    this.full = this.kid ? this.scale : this.trait.size * (0.93 + this.random() * 0.15)
    this.whim = 3 + this.random() * 14
  }

  get held() {
    return this.state === 'held'
  }

  get gone() {
    return this.state === 'gone'
  }

  get flying() {
    return this.leap.length > 0
  }

  get high() {
    return !Number.isNaN(this.deck)
  }

  get stuck() {
    return this.lag > 0.4 || (!this.going && Math.hypot(this.tx - this.x, this.tz - this.z) > 1)
  }

  mount(x: number, y: number, z: number) {
    this.deck = y
    this.homeX = x
    this.homeZ = z
    this.radius = 0.3
  }

  dismount() {
    this.deck = NaN
    this.homeX = this.baseX
    this.homeZ = this.baseZ
    this.radius = this.roam
  }

  jump(tx: number, ty: number, tz: number, high: number, length: number) {
    const { leap } = this
    this.dismount()
    leap.x = this.x
    leap.y = this.y
    leap.z = this.z
    leap.tx = tx
    leap.ty = ty
    leap.tz = tz
    leap.high = high
    leap.time = 0
    leap.length = length
    this.tx = tx
    this.tz = tz
    this.going = false
    this.speed = this.lag = 0
    this.loose = true
    this.act = 'bound'
    this.clock = 9
    this.tempo = 0.8 / length
  }
}
