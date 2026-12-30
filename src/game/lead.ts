import { Path, blankStep } from '../happenings/path.ts'
import type { Spot3 } from './gate.ts'

const AHEAD = 27
const CLOSE = 34

export class Lead {
  readonly #paths: Path[]
  readonly #back: Path[]
  readonly #step = blankStep()
  readonly #spot: Spot3 = { x: 0, y: 0, z: 0 }

  constructor(legs: readonly (readonly (readonly number[])[])[]) {
    this.#paths = legs.map((leg) => new Path(leg.map(([x, z]) => [x, 0, z] as const)))
    this.#back = [...this.#paths].reverse().map((path) => path.turned())
  }

  aim(leg: number, way: 1 | -1, gate: Spot3, car: Spot3): Spot3 {
    const path = (way > 0 ? this.#paths : this.#back)[leg]
    if (!path || Math.hypot(gate.x - car.x, gate.z - car.z) < CLOSE) return gate
    const { at, gap } = path.nearest(car.x, car.z)
    const goal = at + Math.max(AHEAD, gap)
    if (goal >= path.length) return gate
    const { x, z } = path.sample(goal, this.#step)
    this.#spot.x = x
    this.#spot.y = gate.y
    this.#spot.z = z
    return this.#spot
  }
}
