import type { Biome } from '../../biomes/biome.ts'
import type { Ctx } from '../../core/context.ts'
import type { Frame, Tier } from '../../types.ts'
import places from '../data/places.json' with { type: 'json' }
import type { Stage } from '../draw/stage.ts'
import { crown, wild } from '../wild.ts'
import { BIRD_BONES, Bird, type Kind, type Perch } from './bird.ts'
import { Doves } from './doves.ts'
import { Geese } from './geese.ts'
import { Gulls } from './gulls.ts'
import { Hoppers } from './hoppers.ts'
import { Owls } from './owls.ts'
import { Penguins } from './penguins.ts'

const CROWD: Record<Tier, Record<Kind | 'penguin', number>> = {
  low: { gull: 8, dove: 7, toucan: 3, macaw: 2, owl: 2, goose: 5, penguin: 4 },
  medium: { gull: 14, dove: 10, toucan: 4, macaw: 4, owl: 3, goose: 7, penguin: 6 },
  high: { gull: 20, dove: 14, toucan: 6, macaw: 6, owl: 4, goose: 9, penguin: 8 },
  ultra: { gull: 26, dove: 18, toucan: 7, macaw: 8, owl: 4, goose: 11, penguin: 10 }
}

const CROWNED: Partial<Record<Kind, (i: number) => boolean>> = { gull: (i) => i % 4 === 1, owl: (i) => i % 2 === 0 }

export class Birds {
  readonly flocks: Record<Kind, Bird[]>
  readonly gulls: Gulls
  readonly doves: Doves
  readonly toucans: Hoppers
  readonly macaws: Hoppers
  readonly owls: Owls
  readonly geese: Geese
  readonly penguins: Penguins
  #stage: Stage

  static async create(ctx: Ctx, stage: Stage) {
    const { toucans, macaws } = places
    const tall = await wild(ctx, ['araucaria_a', 'araucaria_b'], macaws.center[0], macaws.center[1], macaws.radius)
    const perches: Perch[] = tall.flatMap((plant, i) => [0, 2].map((pick) => ({ ...crown(plant, i + pick), yaw: plant.yaw + pick, taken: false })))
    const low: Perch[] = toucans.perches.map(([x, y, z, yaw]) => ({ x, y, z, yaw, taken: false }))
    for (const perch of perches) if (low.length < 40 && Math.hypot(perch.x - toucans.center[0], perch.z - toucans.center[1]) < toucans.radius && low.every((other) => Math.hypot(other.x - perch.x, other.z - perch.z) > 5)) low.push(perch)
    return new Birds(ctx, stage, low, perches.filter((perch) => !low.includes(perch)))
  }

  private constructor(ctx: Ctx, stage: Stage, low: Perch[], high: Perch[]) {
    const crowd = CROWD[ctx.quality.tier]
    let seed = 0
    const hatch = (kind: Kind) => {
      const bones = stage.bones(kind, BIRD_BONES)
      return Array.from({ length: crowd[kind] }, (_, i) => new Bird(kind, bones, ++seed, i, CROWNED[kind]?.(i)))
    }
    this.#stage = stage
    this.flocks = { gull: hatch('gull'), dove: hatch('dove'), toucan: hatch('toucan'), macaw: hatch('macaw'), owl: hatch('owl'), goose: hatch('goose') }
    const { gull, dove, toucan, macaw, owl, goose } = this.flocks
    this.gulls = new Gulls(ctx, gull, places.gulls.homes)
    this.doves = new Doves(ctx, dove, places.doves)
    this.toucans = new Hoppers(ctx, toucan, low, { pairs: false, far: 70, rise: 4 })
    this.macaws = new Hoppers(ctx, macaw, high, { pairs: true, far: 150, rise: 9 })
    this.owls = new Owls(ctx, owl)
    this.geese = new Geese(ctx, goose, places.geese)
    this.penguins = new Penguins(ctx, stage.bones('penguin', BIRD_BONES), crowd.penguin, places.rink)
  }

  add(biome: Biome) {
    const { points } = biome.data
    let sands = 0
    for (const { name, at, yaw, kind, pose, radius } of points) {
      const [x, y, z] = at
      if (name === 'perch') this.gulls.perch(x, y, z, yaw)
      if (name !== 'animal') continue
      if (kind === 'owl') this.owls.settle(x, y, z, yaw)
      if (kind === 'gull' && pose === 'perch') this.gulls.perch(x, y, z, yaw)
      else if (kind === 'gull') {
        this.gulls.sand(x, z, Math.max(2.5, radius ?? 3))
        sands++
      }
    }
    if (biome.id === 'praia') {
      if (!sands) for (const [x, z, radius] of places.gulls.sands) this.gulls.sand(x, z, radius)
      this.gulls.seat()
    }
    if (biome.id !== 'natal') return
    for (const [x, y, z, yaw] of places.owls) this.owls.settle(x, y, z, yaw)
    this.penguins.settle(biome.data)
  }

  update(frame: Frame) {
    this.gulls.update(frame)
    this.doves.update(frame)
    this.toucans.update(frame)
    this.macaws.update(frame)
    this.owls.update(frame)
    this.geese.update(frame)
    this.penguins.update(frame)
  }

  show() {
    const stage = this.#stage
    const { gull, dove, toucan, macaw, owl } = this.flocks
    for (const flock of [gull, dove, toucan, macaw, owl]) for (const bird of flock) if (bird.y > -100) bird.show(stage)
    this.geese.show((bird) => bird.show(stage))
    this.penguins.show(stage)
  }
}
