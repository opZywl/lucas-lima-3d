import { Group } from 'three/webgpu'
import type { Biome } from '../biomes/biome'
import type { Ctx } from '../core/context'
import type { Engine } from '../core/engine'
import { rest } from '../core/rest'
import type { Frame } from '../types'
import { Beasts } from './beasts/beasts'
import type { Joined } from './beasts/realm'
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
  readonly beasts: Beasts | null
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
    await rest()
    const beasts = await Beasts.open({ ctx, stage, mist: spray, roads: engine.layout.roads, family: dragons }).catch((error) => (console.warn('wings', error), null))
    await engine.enter(root)
    return new Wings(root, stage, birds, sea, dragons, beasts, spray)
  }

  private constructor(root: Group, stage: Stage, birds: Birds, sea: Sea, dragons: Dragons, beasts: Beasts | null, spray: Spray) {
    this.root = root
    this.stage = stage
    this.birds = birds
    this.sea = sea
    this.dragons = dragons
    this.beasts = beasts
    if (beasts) {
      beasts.clash.omen = (x, z) => birds.gulls.leave(x, z, 340)
      beasts.met = ({ quarries }) => (sea.whale.ships = quarries)
    }
    this.#spray = spray
  }

  join(world: Joined) {
    this.beasts?.join(world)
  }

  add(biome: Biome) {
    this.birds.add(biome)
    this.sea.add(biome)
  }

  update(frame: Frame) {
    const { stage, birds, sea, dragons, beasts } = this
    this.#spray.time = frame.time
    stage.begin()
    dragons.update(frame)
    birds.update(frame)
    sea.update(frame)
    beasts?.update(frame)
    dragons.show(frame.dt)
    beasts?.show()
    birds.show()
    sea.show(stage)
    stage.end()
  }

  dispose() {
    this.beasts?.dispose()
    this.dragons.dispose()
    this.stage.dispose()
    this.root.removeFromParent()
  }
}
