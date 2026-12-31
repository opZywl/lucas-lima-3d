import type { Vehicle } from '../../physics/vehicle.ts'
import type { Footing } from './footing.ts'
import { Hold } from './hold.ts'
import { Homeward } from './homeward.ts'

const FIRM = 0.12
const CERTAIN = 0.6
const SURE = 0.75
const IDLE = 2.6
const WAIT = 1.1
const WEDGED = 1.8
const DROWNED = 1.2
const DEEP = 1.4
const LONG = 14

export type Verdict = 'wait' | 'safe' | 'home'

export class Watch {
  readonly hold = new Hold()
  lost = false
  #vehicle: Vehicle
  #footing: Footing
  #firm = 0
  #wedged = 0
  #drowned = 0
  #idle = 0
  #age = 0
  #judged = false

  constructor(vehicle: Vehicle, footing: Footing) {
    this.#vehicle = vehicle
    this.#footing = footing
  }

  begin() {
    this.lost = this.#judged = false
    this.#firm = this.#wedged = this.#drowned = this.#idle = this.#age = 0
  }

  judge() {
    const footing = this.#footing
    const { at, yaw } = this.hold
    const floor = footing.floor(at.x, at.y + 0.8, at.z)
    const afloat = footing.under.depth > DEEP
    const free = footing.leads(at.x, floor, at.z)
    if (free && (afloat || footing.even(at.x, at.y + 0.8, at.z, yaw))) footing.keep(at.x, floor, at.z, yaw, afloat)
    return free
  }

  after(real: number): Verdict {
    const vehicle = this.#vehicle
    const { at, go, up } = this.hold.read(vehicle)
    let touching = 0
    for (const { contact } of vehicle.wheels) if (contact) touching++
    const level = this.#footing.physics.water.still(at.x, at.z)
    const afloat = vehicle.state.afloat === true
    this.#age += real
    const standing = up.y > SURE && (touching > 2 || afloat)
    this.#firm = standing ? this.#firm + real : 0
    this.#wedged = !standing && vehicle.airTime === 0 ? this.#wedged + real : 0
    this.#drowned = !afloat && level - at.y > DEEP ? this.#drowned + real : 0
    if (vehicle.airTime > 0.1) this.#judged = this.lost = false
    if (this.#firm > FIRM && !this.#judged) {
      this.#judged = true
      this.lost = !this.judge()
    }
    if (this.#judged && !this.lost && this.#firm > CERTAIN) return 'safe'
    this.#idle = this.lost && Math.hypot(go.x, go.z) < IDLE ? this.#idle + real : 0
    return this.#idle > WAIT || this.#wedged > WEDGED || this.#drowned > DROWNED || this.#age > LONG ? 'home' : 'wait'
  }

  ride() {
    const { at, turn } = this.hold.read(this.#vehicle)
    return new Homeward(at, turn, this.#footing.haven)
  }
}
