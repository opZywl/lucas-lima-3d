import { wrapAngle } from '../../wings/math.ts'
import { LEVEL } from './plan.ts'
import type { Stag } from './stag.ts'

const EAR = 180
const LAMPS = 110
const BELOW = 17
const LINGER = 5
const FACE = 0.62
const FRONT = [13, 36] as const
const PAUSE = 1.1
const SLOW = 6
const REST = { sing: 9, bow: 40, bless: 46 }

export interface Visitor {
  x: number
  y: number
  z: number
  speed: number
  lights: boolean
}

export class Manners {
  readonly #stag: Stag
  #sing = 0
  #bow = 0
  #bless = 6
  #under = 0
  #before = 0
  #lights: boolean | null = null

  constructor(stag: Stag) {
    this.#stag = stag
  }

  #far(x: number, z: number) {
    const { here } = this.#stag
    return Math.sqrt((x - here.x) ** 2 + (z - here.z) ** 2)
  }

  honk({ x, z }: { x: number; z: number }) {
    if (this.#sing > 0 || this.#far(x, z) > EAR || !this.#stag.answer('sing')) return
    this.#sing = REST.sing
  }

  #curtsy() {
    if (this.#stag.answer('bow')) this.#bow = REST.bow
  }

  step(dt: number, { x, y, z, speed, lights }: Visitor) {
    const { here } = this.#stag
    this.#sing -= dt
    this.#bow -= dt
    this.#bless -= dt
    const far = this.#far(x, z)
    if (this.#lights !== null && lights !== this.#lights && far < LAMPS && this.#bow < REST.bow - 12) this.#curtsy()
    this.#lights = lights
    const low = y < LEVEL + 14
    this.#under = far < BELOW && low && speed < 0.8 ? this.#under + dt : 0
    if (this.#under > LINGER && this.#bow < 0) {
      this.#curtsy()
      this.#under = 0
    }
    const facing = Math.abs(wrapAngle(Math.atan2(here.x - x, here.z - z) - here.yaw))
    const before = low && facing < FACE && far > FRONT[0] && far < FRONT[1] && speed < SLOW
    this.#before = before ? this.#before + dt : 0
    if (this.#before > PAUSE && this.#bless < 0 && this.#stag.answer('bless')) this.#bless = REST.bless
  }
}
