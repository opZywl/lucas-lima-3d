import type { AnimalPose, Seed, SpeciesId, Triple } from '../types.ts'
import { dice, TAU, type Dice } from './dice.ts'
import { TRAITS, type Deed, type Still, type Trait } from './traits.ts'

export type Mode = 'calm' | 'flee' | 'wary' | 'chase' | 'heel'

export const FLOAT = 0.455

export class Animal {
  readonly id: SpeciesId
  readonly trait: Trait
  readonly pose: AnimalPose
  readonly random: Dice
  readonly tint: Triple
  crown: boolean
  young: boolean
  readonly swims: boolean
  readonly tied: boolean
  readonly radius: number
  scale: number
  shrink = 1
  tempo = 1
  loose = false
  deck: number
  homeX: number
  homeZ: number
  homeYaw: number
  x: number
  y = 0
  z: number
  yaw: number
  spin = 0
  speed = 0
  pitch = 0
  roll = 0
  tx = 0
  tz = 0
  pace = 0
  arrive = 0.25
  going = false
  aside = 1
  mode: Mode = 'calm'
  deed: Deed = 'idle'
  still: Still = 'idle'
  act: Exclude<Deed, Still | 'wander'> | null = null
  actTime = 0
  next: Deed | null = null
  clock = 0
  think = 0
  startle = -1
  cooldown = 0
  watch = 0
  bored = 0
  glance = 0
  glanceYaw = 0
  glancePitch = 0
  gazeYaw = 0
  gazePitch = 0
  tilt = 0
  joy = 0
  heat = 0
  fear = 0
  drowsy = 0
  wet = 0
  air = 0
  airSpeed = 0
  settled = false
  afloat = false

  constructor(seed: Seed, index: number, deck: number) {
    this.id = seed.id
    this.trait = TRAITS[seed.id]
    this.pose = seed.pose
    this.random = dice(Math.round(seed.x * 71 + seed.z * 37) + index * 977 + 13)
    this.scale = this.trait.size * (0.93 + this.random() * 0.15) * (seed.young ? 0.58 : 1)
    const shade = 0.88 + this.random() * 0.2
    const warm = (this.random() - 0.5) * 0.1
    this.tint = [shade * (1 + warm), shade, shade * (1 - warm)]
    this.crown = !!seed.crown
    this.young = !!seed.young
    this.swims = seed.pose === 'swim'
    this.tied = seed.radius < 1 && !this.swims
    this.deck = deck
    this.radius = seed.radius
    this.homeX = this.x = seed.x
    this.homeZ = this.z = seed.z
    this.homeYaw = this.yaw = seed.yaw ?? this.random() * TAU
    this.deed = this.still = this.swims ? 'swim' : seed.pose === 'stand' ? 'idle' : (seed.pose as Still)
    this.clock = 2 + this.random() * 12
    this.cooldown = this.random() * 4
    this.glance = this.random() * 5
    this.wet = this.swims ? 1 : 0
  }

  get kind() {
    return this.id
  }

  between(low: number, high: number) {
    return low + (high - low) * this.random()
  }

  go(x: number, z: number, pace: number, arrive = 0.25) {
    this.tx = x
    this.tz = z
    this.pace = pace
    this.arrive = arrive
    this.going = true
    this.act = null
    this.aside = this.random() < 0.5 ? -1 : 1
  }
}
