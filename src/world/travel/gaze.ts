import type { World } from '../world'
import type { Arrival } from './arrivals'

const STAY = 5

export class Gaze {
  #world: World
  #spot: Arrival | null = null
  #look = { x: 0, y: 0, z: 0 }

  constructor(world: World) {
    this.#world = world
  }

  turn(spot: Arrival | null) {
    this.#spot = spot?.look ? spot : null
    if (spot?.look) [this.#look.x, this.#look.y, this.#look.z] = spot.look
  }

  update() {
    const spot = this.#spot
    if (!spot) return
    const { engine, rig } = this.#world
    const { x, z } = engine.ctx.car.position
    if ((x - spot.x) ** 2 + (z - spot.z) ** 2 > STAY ** 2) this.#spot = null
    else rig.heed(this.#look)
  }
}
