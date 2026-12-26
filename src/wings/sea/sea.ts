import type { Biome } from '../../biomes/biome.ts'
import type { Ctx } from '../../core/context.ts'
import type { Frame, Tier } from '../../types.ts'
import places from '../data/places.json' with { type: 'json' }
import type { Stage } from '../draw/stage.ts'
import { Pod } from './pod.ts'
import type { Splash } from './splash.ts'
import { SWIM_BONES, Swimmer, type Fish } from './swimmer.ts'
import { Turtles } from './turtles.ts'
import { Whale } from './whale.ts'

export interface Waters {
  height(x: number, z: number, time: number): number
}

const CREW: Record<Tier, Record<Fish, number>> = {
  low: { dolphin: 4, whale: 1, turtle: 4 },
  medium: { dolphin: 5, whale: 1, turtle: 6 },
  high: { dolphin: 6, whale: 1, turtle: 7 },
  ultra: { dolphin: 7, whale: 1, turtle: 7 }
}

const COAST = 420
const DEEP = 640

export class Sea {
  readonly pod: Pod
  readonly whale: Whale
  readonly turtles: Turtles
  #ctx: Ctx
  #time = 0
  #wild = false
  #near = { pod: false, whale: false, turtles: false }

  constructor(ctx: Ctx, stage: Stage, waters: Waters, splash: Splash) {
    this.#ctx = ctx
    const crew = CREW[ctx.quality.tier]
    const spawn = (kin: Fish) => {
      const bones = stage.bones(kin, SWIM_BONES)
      return Array.from({ length: crew[kin] }, (_, i) => new Swimmer(kin, bones, i))
    }
    const level = (x: number, z: number) => waters.height(x, z, this.#time)
    this.pod = new Pod(ctx, spawn('dolphin'), places.dolphins, splash, level)
    this.whale = new Whale(ctx, spawn('whale')[0], places.whale, splash, level)
    this.turtles = new Turtles(ctx, spawn('turtle'), splash, level)
  }

  add(biome: Biome) {
    for (const { name, at, yaw, kind, radius } of biome.data.points) if (name === 'animal' && kind === 'turtle') this.turtles.sand(at[0], at[2], yaw ?? 0, radius ?? 2.5)
    if (biome.id !== 'praia' || this.#wild) return
    this.#wild = true
    for (const [x, z, yaw, radius] of places.turtles.sand) this.turtles.sand(x, z, yaw, radius)
    for (const [x, z, radius] of places.turtles.sea) this.turtles.sea(x, z, radius)
  }

  update({ dt, time }: Frame) {
    this.#time = time
    const { position } = this.#ctx.camera
    const near = this.#near
    const { body } = this.whale
    near.pod = Math.hypot(Math.max(0, Math.abs(position.x) - 160), Math.max(0, 400 - position.z, position.z - 470)) < COAST
    near.whale = Math.hypot(body.x - position.x, body.z - position.z) < DEEP
    near.turtles = position.z > 120
    if (dt <= 0) return
    if (near.pod) this.pod.update(dt, time)
    if (near.whale) this.whale.update(dt)
    if (near.turtles) this.turtles.update(dt, time)
  }

  show(stage: Stage) {
    const near = this.#near
    if (near.pod) for (const { body } of this.pod.dolphins) body.show(stage)
    if (near.whale && this.whale.body.y > -9) this.whale.body.show(stage)
    if (near.turtles) for (const { body, live } of this.turtles.herd) if (live) body.show(stage)
  }
}
