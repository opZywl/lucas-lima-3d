import { STONES, SHAPES, topOf } from '../../life/prey/stones.ts'
import type { StaticSpec } from '../../physics/shapes.ts'
import type { World } from '../../world/world.ts'
import type { Player, Troupe } from '../draw/troupe.ts'

const FAR = 340
const FINE = 46
const WALL = 2.1

export class Scenery {
  readonly stones: Player[]
  readonly #world: World
  readonly #solids: number[]

  constructor(world: World, troupe: Troupe) {
    const { ground } = world.engine.ctx
    this.#world = world
    this.stones = STONES.map(({ shape, x, z, yaw, size }, i) => {
      const stone = troupe.cast(shape, i % 3 ? 'peak0' : 'peak1', { far: FAR, fine: FINE })
      stone.at(x, ground.height(x, z), z, yaw)
      stone.scale = size
      stone.still = true
      return stone
    })
    this.#solids = world.physics.addStatics(
      STONES.map((stone): StaticSpec => {
        const { radius, tall } = SHAPES[stone.shape]
        const half = ((stone.shape === 'slab' || stone.shape === 'shelf' ? WALL : tall + 0.6) * stone.size) / 2
        return { shape: 'box', at: [stone.x, topOf(stone, ground) - half, stone.z], half: [radius * stone.size * 1.05, half, radius * stone.size * 0.95], yaw: stone.yaw, surface: 'stone' }
      })
    )
  }

  dispose() {
    this.#world.physics.removeStatics(this.#solids)
  }
}
