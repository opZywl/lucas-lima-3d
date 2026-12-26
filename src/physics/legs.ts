import type { BodyState } from './body.ts'
import { HALF } from './car.ts'
import { ease, vec } from './math.ts'
import { PACE } from './pace.ts'
import type { Physics, RayFilter } from './world.ts'

const HEAD = 1.2
const LOWEST = 1.4
const BELLY = 0.44
const TALLEST = 0.86
const SPARE = 0.07
const COLUMNS = [-0.78, 0, 0.78]
const NOTICE = 0.3
const TOP = 0.5
const APART = 0.5
const NEAREST = 0.35
const FARTHEST = 8
const EARLY = 0.14
const SLOWEST = 0.6
const CREEP = 0.5
const SWIFT = 24
const STRETCH = 22
const RELAX = 7

export class Legs {
  reach = 0
  #aim = 0
  #hold = 0
  #turn = 0
  #origin = vec()
  #down = vec()

  step(physics: Physics, own: BodyState, along: number, real: number, ready: boolean, ignore: number) {
    const pace = Math.abs(along) * PACE
    this.#hold -= Math.max(pace, CREEP) * real
    if (this.#hold <= 0) this.#aim = 0
    if (ready && pace > SLOWEST) for (let looks = Math.min(3, 1 + Math.floor(pace / SWIFT)); looks > 0; looks--) this.#look(physics, own, along > 0 ? -1 : 1, pace, ignore)
    if (this.reach === 0 && this.#aim === 0) return
    this.reach += (this.#aim - this.reach) * ease(this.#aim > this.reach ? STRETCH : RELAX, real)
    if (this.#aim === 0 && this.reach < 0.002) this.reach = 0
  }

  rest() {
    this.reach = this.#aim = this.#hold = 0
  }

  #look(physics: Physics, own: BodyState, way: number, pace: number, ignore: number) {
    this.#turn = (this.#turn + 1) % COLUMNS.length
    const x = COLUMNS[this.#turn]
    const far = HALF.z + Math.min(FARTHEST, NEAREST + pace * EARLY)
    const top = this.#height(physics, own, x, way * far, 'fixed', ignore)
    if (!(top + this.reach > NOTICE)) return
    const rise = top - this.#height(physics, own, x, way * (far - APART), 'solid', ignore)
    if (!(rise > BELLY && rise < TALLEST)) return
    this.#aim = Math.max(this.#aim, rise - BELLY + SPARE)
    this.#hold = far + HALF.z + 0.6
  }

  #height(physics: Physics, own: BodyState, x: number, z: number, filter: RayFilter, ignore: number) {
    const down = this.#down
    down.x = -own.up.x
    down.y = -own.up.y
    down.z = -own.up.z
    const hit = physics.cast(own.toWorld(x, HEAD, z, this.#origin), down, HEAD + LOWEST, filter, ignore)
    if (!hit) return -LOWEST
    const { normal } = hit
    return normal.x * own.up.x + normal.y * own.up.y + normal.z * own.up.z > TOP ? HEAD - hit.distance : NaN
  }
}
