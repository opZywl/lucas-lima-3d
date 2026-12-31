import { Vector3 } from 'three/webgpu'
import type { BiomeId, Frame } from '../../types'
import { Air } from '../../weather/air'
import type { Engine } from '../../core/engine'
import type { Model } from '../models'
import { makeChunks, makeStars } from './bits'
import { makeDust } from './dust'
import { makeFire } from './fire'
import { Flash } from './flash'
import { makeRings, makeScorch } from './ground'
import { toneOf } from './ink'
import { makePops } from './pop'
import { blankBit, type Swarm } from './swarm'

type Tone = [number, number, number]

const EARTH: Record<BiomeId, Tone> = { lucas: toneOf('#e9d8ff'), natal: toneOf('#ffffff'), praia: toneOf('#ffe7b4'), serra: toneOf('#f6d8a2'), mistico: toneOf('#d6ccf6') }
const SMOKE: Tone[] = [toneOf('#6a55a8'), toneOf('#7f68c2'), toneOf('#58479a')]
const SOOT: Tone[] = [toneOf('#4a3d80'), toneOf('#5a4a96'), toneOf('#41356f')]
const GOLD: Tone[] = [toneOf('#ffd62e'), toneOf('#ffe978'), toneOf('#ffb21f')]
const RED: Tone = toneOf('#ff4a1f')
const ORANGE: Tone = toneOf('#ff8a1c')

export interface BoomOptions {
  size?: number
  debris?: Tone[]
  floor?: number
  mark?: boolean
}

export class Show {
  readonly swarms: Swarm[]
  readonly #fire: Swarm
  readonly #dust: Swarm
  readonly #chunks: Swarm
  readonly #stars: Swarm
  readonly #rings: Swarm
  readonly #scorch: Swarm
  readonly #pops: Swarm
  readonly #flash: Flash
  readonly #engine: Engine
  readonly #bit = blankBit()
  #share: number
  #time = 0
  #dice = 0.137
  calm = false

  constructor(engine: Engine, models: Map<string, Model>) {
    const { ctx, maps, sky } = engine
    const air = new Air(ctx, maps, sky)
    this.#engine = engine
    this.#share = ctx.quality.tier === 'low' ? 0.6 : ctx.quality.tier === 'medium' ? 0.85 : 1
    const k = this.#share
    this.#fire = makeFire(Math.round(128 * k))
    this.#dust = makeDust(Math.round(288 * k))
    this.#chunks = makeChunks(models.get('chunk')!.geometry, Math.round(128 * k))
    this.#stars = makeStars(models.get('star')!.geometry, Math.round(112 * k))
    this.#rings = makeRings(air, 20)
    this.#scorch = makeScorch(air, 28)
    this.#pops = makePops(20)
    this.#flash = new Flash(maps)
    this.swarms = [this.#fire, this.#dust, this.#chunks, this.#stars, this.#rings, this.#scorch, this.#pops]
  }

  #roll() {
    this.#dice = (this.#dice * 9301.137 + 0.49297) % 1
    return this.#dice
  }

  #some(count: number) {
    return Math.max(1, Math.round(count * this.#share * (this.calm ? 0.5 : 1)))
  }

  #put(x: number, y: number, z: number, floor: number) {
    const bit = this.#bit
    bit.x = x
    bit.y = y
    bit.z = z
    bit.floor = floor
    bit.vx = bit.vy = bit.vz = 0
    bit.wait = 0
    bit.fall = 0
    bit.drag = 1
    bit.seed = this.#roll()
    return bit
  }

  #dye(tone: Tone, spread = 0) {
    const k = 1 + (this.#roll() - 0.5) * spread
    this.#bit.r = tone[0] * k
    this.#bit.g = tone[1] * k
    this.#bit.b = tone[2] * k
  }

  earth(out: Tone = [0, 0, 0]) {
    const { weights } = this.#engine.climate
    out[0] = out[1] = out[2] = 0
    for (const id in EARTH) for (let k = 0; k < 3; k++) out[k] += EARTH[id as BiomeId][k] * weights[id as BiomeId]
    return out
  }

  #soil: Tone = [1, 1, 1]

  boom(at: Vector3, { size = 1, debris = GOLD, floor, mark = true }: BoomOptions = {}) {
    const time = this.#time
    const base = floor ?? this.#engine.ground.height(at.x, at.z)
    const near = at.y - base < 2.6
    const heart = at.y + 0.35 * size
    const soil = this.earth(this.#soil)

    let bit = this.#put(at.x, heart + 0.4 * size, at.z, 1.4 * size)
    bit.size = (this.calm ? 2.6 : 5.2) * size
    bit.life = 0.26
    this.#dye(RED)
    this.#pops.spawn(bit, time)

    const fires = this.#some(9)
    for (let i = 0; i < fires; i++) {
      const turn = (i / fires) * Math.PI * 2 + this.#roll() * 0.9
      const inner = i < 2
      const out = inner ? 0.6 : 4.6 + this.#roll() * 3.4
      const up = inner ? 3 + i * 4.6 : 0.6 + this.#roll() * 6.4
      bit = this.#put(at.x + Math.cos(turn) * 0.25 * size, heart, at.z + Math.sin(turn) * 0.25 * size, base)
      bit.vx = Math.cos(turn) * out * size
      bit.vy = up * size
      bit.vz = Math.sin(turn) * out * size
      bit.drag = 3.1
      bit.fall = -1.2
      bit.size = (inner ? 1.62 - i * 0.22 : 0.95 + this.#roll() * 0.72) * size
      bit.life = (inner ? 0.86 : 0.66 + this.#roll() * 0.34) * (0.9 + 0.1 * size)
      bit.wait = inner ? 0 : this.#roll() * 0.07
      this.#fire.spawn(bit, time)
    }

    const smokes = this.#some(6)
    for (let i = 0; i < smokes; i++) {
      const turn = this.#roll() * Math.PI * 2
      const out = 0.6 + this.#roll() * 1.7
      bit = this.#put(at.x + Math.cos(turn) * 0.9 * size, heart + 0.5 * size, at.z + Math.sin(turn) * 0.9 * size, base)
      bit.vx = Math.cos(turn) * out * size
      bit.vy = (2.6 + this.#roll() * 3.4) * size
      bit.vz = Math.sin(turn) * out * size
      bit.drag = 1.7
      bit.size = (0.7 + this.#roll() * 0.62) * size
      bit.life = 0.95 + this.#roll() * 0.55
      bit.wait = 0.2 + this.#roll() * 0.16
      this.#dye(SMOKE[i % SMOKE.length], 0.14)
      this.#dust.spawn(bit, time)
    }

    const chips = this.#some(8)
    for (let i = 0; i < chips; i++) {
      const turn = (i / chips) * Math.PI * 2 + this.#roll()
      const out = 4.4 + this.#roll() * 6.4
      bit = this.#put(at.x, heart, at.z, base)
      bit.vx = Math.cos(turn) * out
      bit.vy = 9.5 + this.#roll() * 8.5
      bit.vz = Math.sin(turn) * out
      bit.fall = 31
      bit.size = (0.34 + this.#roll() * 0.3) * size
      bit.life = 1.5 + this.#roll() * 0.8
      this.#dye(debris[i % debris.length], 0.12)
      this.#chunks.spawn(bit, time)
    }

    this.stars(at.x, heart + 0.4, at.z, 6, 7.5 * size, 0.36 * size)
    if (near) {
      this.ring(at.x, base, at.z, 7.2 * size, 0.58, soil)
      this.crown(at.x, base, at.z, 13, 10 * size, 0.92 * size, soil)
      if (mark) this.scorch(at.x, base, at.z, 3.3 * size)
    }
    if (!this.calm) this.#flash.fire(at, size)
  }

  scorch(x: number, floor: number, z: number, size: number, life = 11) {
    const bit = this.#put(x, floor, z, floor)
    bit.size = size
    bit.life = life
    this.#scorch.spawn(bit, this.#time)
  }

  ring(x: number, floor: number, z: number, reach: number, life: number, tone: Tone = GOLD[1]) {
    const bit = this.#put(x, floor, z, floor)
    bit.size = reach
    bit.life = life
    this.#dye(tone)
    this.#rings.spawn(bit, this.#time)
  }

  crown(x: number, floor: number, z: number, count: number, speed: number, size: number, tone: Tone) {
    const many = this.#some(count)
    for (let i = 0; i < many; i++) {
      const turn = ((i + this.#roll() * 0.5) / many) * Math.PI * 2
      const pace = speed * (0.75 + this.#roll() * 0.5)
      const bit = this.#put(x + Math.cos(turn) * 0.5, floor + 0.25, z + Math.sin(turn) * 0.5, floor)
      bit.vx = Math.cos(turn) * pace
      bit.vy = 0.8 + this.#roll() * 1.6
      bit.vz = Math.sin(turn) * pace
      bit.drag = 2.7
      bit.fall = 1.5
      bit.size = size * (0.7 + this.#roll() * 0.7)
      bit.life = 0.6 + this.#roll() * 0.5
      this.#dye(tone, 0.1)
      this.#dust.spawn(bit, this.#time)
    }
  }

  stars(x: number, y: number, z: number, count: number, speed: number, size: number) {
    const many = this.#some(count)
    for (let i = 0; i < many; i++) {
      const turn = ((i + this.#roll() * 0.6) / many) * Math.PI * 2
      const pace = speed * (0.6 + this.#roll() * 0.5)
      const bit = this.#put(x, y, z, -1e4)
      bit.vx = Math.cos(turn) * pace * 0.8
      bit.vy = pace * (0.55 + this.#roll() * 0.7)
      bit.vz = Math.sin(turn) * pace * 0.8
      bit.drag = 1.5
      bit.fall = 9
      bit.size = size * (0.75 + this.#roll() * 0.6)
      bit.life = 0.75 + this.#roll() * 0.4
      this.#dye(GOLD[i % GOLD.length])
      this.#stars.spawn(bit, this.#time)
    }
  }

  pop(x: number, y: number, z: number, size: number, life = 0.34, push = 0.9) {
    const bit = this.#put(x, y, z, push)
    bit.size = size
    bit.life = life
    this.#dye(ORANGE)
    this.#pops.spawn(bit, this.#time)
  }

  puff(x: number, y: number, z: number, size: number, options: { vx?: number; vy?: number; vz?: number; life?: number; dark?: boolean; tone?: Tone; floor?: number } = {}) {
    const bit = this.#put(x, y, z, options.floor ?? -1e4)
    bit.vx = options.vx ?? 0
    bit.vy = options.vy ?? 1.6
    bit.vz = options.vz ?? 0
    bit.drag = 1.4
    bit.size = size
    bit.life = options.life ?? 0.8
    this.#dye(options.tone ?? (options.dark ? SOOT[Math.floor(this.#roll() * 3)] : SMOKE[Math.floor(this.#roll() * 3)]), 0.12)
    this.#dust.spawn(bit, this.#time)
  }

  spark(x: number, y: number, z: number, size = 0.1) {
    const turn = this.#roll() * Math.PI * 2
    const bit = this.#put(x, y, z, -1e4)
    const pace = 1.4 + this.#roll() * 2
    bit.vx = Math.cos(turn) * pace
    bit.vy = 1.2 + this.#roll() * 2.4
    bit.vz = Math.sin(turn) * pace
    bit.drag = 2
    bit.fall = 7
    bit.size = size * (0.7 + this.#roll() * 0.8)
    bit.life = 0.22 + this.#roll() * 0.2
    this.#dye(GOLD[Math.floor(this.#roll() * 3)])
    this.#stars.spawn(bit, this.#time)
  }

  update({ dt, time }: Frame) {
    this.#time = time
    for (const swarm of this.swarms) swarm.update(time)
    this.#flash.update(dt)
  }

  dispose() {
    for (const swarm of this.swarms) swarm.dispose()
  }
}
