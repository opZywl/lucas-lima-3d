import { STONES, SHAPES, topOf } from '../../life/prey/stones.ts'
import type { StaticSpec } from '../../physics/shapes.ts'
import type { World } from '../../world/world.ts'
import { HALO, POOL, type Glow } from '../draw/glow.ts'
import type { Player, Troupe } from '../draw/troupe.ts'
import { ASHES, HIDE, SCOPE, SLEDGE, WALL, type Spot } from './plan.ts'
import { REACH, TRACES, type Trace } from './traces.ts'

const FAR = 340
const FINE = 46
const DEEP = 2.1
const LAMP = [1, 0.62, 0.22] as const
const LIT = 260
const COATS: Record<Trace['kind'], string> = { print: 'peak2', snapped: 'peak3', claws: 'peak0', ribs: 'peak0', bones: 'peak1', lost: 'peak0' }

export class Scenery {
  readonly stones: Player[]
  readonly hide: Player
  readonly sledge: Player
  readonly scope: Player
  readonly #world: World
  readonly #troupe: Troupe
  readonly #solids: number[]
  readonly #lamp: { readonly x: number; readonly y: number; readonly z: number }

  constructor(world: World, troupe: Troupe) {
    const { ground } = world.engine.ctx
    this.#world = world
    this.#troupe = troupe
    this.stones = STONES.map(({ shape, x, z, yaw, size }, i) => {
      const stone = troupe.cast(shape, i % 3 ? 'peak0' : 'peak1', { far: FAR, fine: FINE })
      stone.at(x, ground.height(x, z), z, yaw)
      stone.scale = size
      stone.still = true
      return stone
    })
    this.hide = this.lay('hide', 'peak0', [HIDE.x, HIDE.z], HIDE.yaw, 3.2, 1)
    this.lay('ashes', 'peak1', ASHES, 0.6, 0.7, 0.7)
    this.scope = this.lay('scope', 'peak0', SCOPE.spot, HIDE.yaw, 0, 0)
    this.scope.turn(this.scope.bone('tube'), SCOPE.pitch)
    this.sledge = this.lay('sledge', 'peak1', SLEDGE.spot, SLEDGE.yaw, 0.5, 1.1)
    for (const { kind, at, yaw, size } of TRACES) {
      const { wide, long } = REACH[kind]
      this.lay(kind, COATS[kind], at, yaw, wide * size, long * size).scale = size
    }
    const [x, y, z] = this.sledge.model.marks.lamp
    this.#lamp = this.sledge.point(x, y, z, { x: 0, y: 0, z: 0 })
    this.#solids = world.physics.addStatics([
      ...TRACES.filter(({ kind }) => REACH[kind].post).map(({ kind, at: [x, z], yaw, size }): StaticSpec => {
        const { post, tall } = REACH[kind]
        return { shape: 'box', at: [x, ground.height(x, z) + (tall * size) / 2 - 0.3, z], half: [post * size * 0.72, (tall * size) / 2 + 0.3, post * size * 0.72], yaw, surface: kind === 'claws' ? 'stone' : 'wood' }
      }),
      ...WALL.map(({ x, z, r }): StaticSpec => ({ shape: 'box', at: [x, ground.height(x, z) + 0.35, z], half: [r * 0.8, 0.6, r * 0.8], yaw: HIDE.yaw, surface: 'snow' })),
      ...STONES.map((stone): StaticSpec => {
        const { radius, tall } = SHAPES[stone.shape]
        const half = ((stone.shape === 'slab' || stone.shape === 'shelf' ? DEEP : tall + 0.6) * stone.size) / 2
        return { shape: 'box', at: [stone.x, topOf(stone, ground) - half, stone.z], half: [radius * stone.size * 1.05, half, radius * stone.size * 0.95], yaw: stone.yaw, surface: 'stone' }
      })
    ])
  }

  lay(kind: string, coat: string, [x, z]: Spot, yaw: number, wide: number, long: number, sink = 0.06) {
    const { ground } = this.#world.engine.ctx
    const thing = this.#troupe.cast(kind, coat, { far: FAR, fine: FINE })
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const at = (side: number, back: number) => ground.height(x + side * c + back * s, z - side * s + back * c)
    const left = at(-wide, 0)
    const right = at(wide, 0)
    const front = at(0, -long)
    const rear = at(0, long)
    const level = wide || long ? (left + right + front + rear) / 4 : ground.height(x, z)
    thing.at(x, level - sink, z, yaw, long ? Math.atan2(front - rear, long * 2) : 0, wide ? Math.atan2(right - left, wide * 2) : 0)
    thing.still = true
    return thing
  }

  shine(glow: Glow, away: number) {
    if (away > LIT) return
    const { x, y, z } = this.#lamp
    glow.add(HALO, x, y, z, 1.4, ...LAMP)
    glow.add(POOL, x, this.sledge.y + 0.35, z, 2.4, LAMP[0] * 0.6, LAMP[1] * 0.6, LAMP[2] * 0.6)
  }

  dispose() {
    this.#world.physics.removeStatics(this.#solids)
  }
}
