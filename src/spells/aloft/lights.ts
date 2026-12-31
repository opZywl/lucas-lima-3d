import type { Vector3 } from 'three/webgpu'
import type { Sight } from '../../core/sight.ts'
import { backOut, clamp, smooth } from '../../happenings/ease.ts'
import type { World } from '../../world/world.ts'
import { shelf, type Shelf } from '../draw/books.ts'
import { Lanterns } from '../draw/lanterns.ts'
import type { Guest } from './flock.ts'
import { Lamps, type Floor, type Free } from './lamps.ts'
import { DOWN, roomy } from './room.ts'

const FAR = 200
const HANGS = 2
const FADE = 1
const GROW = 0.9
const HEARD = 60
const DEEP = 80
const CEILING = 4
const CROWD = 3

type Point = { region: string; at: [number, number, number]; radius: number; height: number; count: number }

interface Street {
  lamps: Lamps
  region: string
  first: number
  veil: number
}

export class Lights {
  readonly lanterns: Lanterns
  readonly streets: Street[]
  #world: World
  #off: (() => void)[]
  readonly #from = { x: 0, y: 0, z: 0 }

  static async create(world: World) {
    const points = world.regions.points('lights') as unknown as Point[]
    return points.length ? new Lights(world, points, await shelf(world.engine.ctx.assets)) : null
  }

  private constructor(world: World, points: Point[], moulds: Shelf) {
    this.#world = world
    let most = 0
    this.streets = points.map(({ region, at: [x, y, z], radius, height, count }) => {
      const first = most
      const wanted = count * (height < CEILING ? CROWD : 1)
      most += wanted
      return { lamps: new Lamps({ x, y, z, radius, height }, wanted), region, first, veil: 0 }
    })
    this.lanterns = new Lanterns(moulds, most)
    const { events, car } = world.engine.ctx
    this.#off = [
      events.on('horn', () => {
        for (const { lamps } of this.streets) lamps.blink(car.position, HEARD)
      }),
      events.on('boom', ({ position, radius }) => {
        for (const { lamps } of this.streets) lamps.jolt(position, radius + 12)
      })
    ]
  }

  #spot(x: number, y: number, z: number) {
    const from = this.#from
    from.x = x
    from.y = y
    from.z = z
    return from
  }

  readonly #floor: Floor = (x, y, z) => {
    const { physics, engine } = this.#world
    return Math.max(engine.ctx.ground.height(x, z), physics.water.still(x, z), physics.cast(this.#spot(x, y, z), DOWN, DEEP, 'solid')?.point.y ?? -Infinity)
  }

  readonly #free: Free = (x, y, z, reach) => roomy(this.#world.physics, this.#spot(x, y, z), reach)

  update(dt: number, eye: Vector3, sight: Sight, guest: Guest) {
    const { ready } = this.#world.regions
    const { lanterns } = this
    let busy = false
    lanterns.begin()
    for (const street of this.streets) {
      const { lamps, region, first } = street
      const shown = lamps.near(eye) < FAR && ready.has(region)
      street.veil = clamp(street.veil + ((shown ? 1 : -1) * dt) / FADE)
      if (!street.veil) continue
      if (!busy && !lamps.done) {
        busy = true
        lamps.hang(HANGS, this.#floor, this.#free)
      }
      lamps.step(dt, guest, eye)
      const veil = smooth(street.veil)
      for (let i = 0; i < lamps.all.length; i++) lanterns.add(lamps.all[i], first + i, veil * backOut(lamps.all[i].age / GROW), sight)
    }
    lanterns.end()
  }

  dispose() {
    for (const off of this.#off) off()
    this.lanterns.dispose()
  }
}
