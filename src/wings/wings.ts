import { Group } from 'three/webgpu'
import type { Biome } from '../biomes/biome'
import type { Ctx } from '../core/context'
import type { Engine } from '../core/engine'
import { rest } from '../core/rest'
import type { Frame } from '../types'
import { Birds } from './birds/birds'
import { Stage } from './draw/stage'
import { Sea } from './sea/sea'
import { Spray, type Water } from './sea/spray'
import { Dragons } from './sky/dragons'

export interface WingsOptions {
  ctx: Ctx
  engine: Engine
  water: () => Water | null
}

export class Wings {
  readonly root: Group
  readonly stage: Stage
  readonly birds: Birds
  readonly sea: Sea
  readonly dragons: Dragons
  #spray: Spray

  static async create({ ctx, engine, water }: WingsOptions): Promise<Wings> {
    const root = new Group()
    root.name = 'wings'
    root.matrixAutoUpdate = false
    const stage = await Stage.open(ctx, root)
    await rest()
    const birds = await Birds.create(ctx, stage)
    await rest()
    const spray = new Spray(ctx, water)
    const sea = new Sea(ctx, stage, engine.water, spray)
    const dragons = new Dragons(ctx, stage, spray, engine.layout.pads)
    await engine.enter(root)
    return new Wings(root, stage, birds, sea, dragons, spray)
  }

  private constructor(root: Group, stage: Stage, birds: Birds, sea: Sea, dragons: Dragons, spray: Spray) {
    this.root = root
    this.stage = stage
    this.birds = birds
    this.sea = sea
    this.dragons = dragons
    this.#spray = spray
  }

  add(biome: Biome) {
    this.birds.add(biome)
    this.sea.add(biome)
  }

  update(frame: Frame) {
    const { stage, birds, sea, dragons } = this
    this.#spray.time = frame.time
    stage.begin()
    dragons.update(frame)
    birds.update(frame)
    sea.update(frame)
    dragons.show(frame.dt)
    birds.show()
    sea.show(stage)
    stage.end()
  }

  dispose() {
    this.dragons.dispose()
    this.stage.dispose()
    this.root.removeFromParent()
  }
}
