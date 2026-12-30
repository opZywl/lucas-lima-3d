import { damp } from '../../math.ts'
import type { Field } from '../field.ts'
import { Flyer, type Agility } from '../flyer.ts'

const LOOKS = [0.2, 0.5, 0.9, 1.4, 2.1]
const SIDES = [20, -20, 40, -40]
const GIRTH = 8.5
const BELLY = 3.3
const MOST = 60
const TALL = 11

export type Solid = Pick<Field, 'hits'>

export class Wing extends Flyer {
  lift = 0
  side = 0
  shy = true
  readonly #solid: Solid
  #kept = 0

  constructor(field: Field, agility: Agility, solid: Solid = field) {
    super(field, agility)
    this.#solid = solid
  }

  override place(x: number, y: number, z: number, yaw: number, pitch = 0) {
    super.place(x, y, z, yaw, pitch)
    this.lift = this.side = this.#kept = 0
  }

  #need(y: number, vy: number, side: number, px: number, pz: number) {
    const { spot, velocity } = this
    let need = 0
    for (let i = 0; i < LOOKS.length; i++) {
      const time = LOOKS[i]
      const part = (side - this.side) * Math.min(1, time * 1.4)
      const x = spot[0] + velocity[0] * time + px * part
      const z = spot[2] + velocity[2] * time + pz * part
      const near = Math.exp(-1.7 * time)
      const h = (y + vy * time) * (1 - near) + (spot[1] + velocity[1] * time * 0.5) * near
      let up = need * (1 - near)
      while (up < MOST && this.#solid.hits(x, h + up, z, GIRTH, BELLY)) up += 2
      need = Math.max(need, Math.min(MOST, up / (1 - near)))
    }
    return need
  }

  override join(x: number, y: number, z: number, vx: number, vy: number, vz: number, face: number, dt: number, keen = 1) {
    if (!this.shy || this.trusted) return super.join(x, y, z, vx, vy, vz, face, dt, keen)
    const pace = Math.hypot(this.velocity[0], this.velocity[2])
    const px = pace > 3 ? -this.velocity[2] / pace : 0
    const pz = pace > 3 ? this.velocity[0] / pace : 0
    let need = this.#need(y, vy, this.#kept, px, pz)
    if (this.#kept !== 0 && this.lift < 0.5 && need === 0 && this.#need(y, vy, 0, px, pz) === 0) this.#kept = 0
    if (need > TALL && pace > 3) {
      let best = need + Math.abs(this.#kept) * 0.3
      let stay = this.#kept === 0 ? 1 : 9
      for (let i = 0; i < SIDES.length; i++) {
        const other = this.#need(y, vy, SIDES[i], px, pz)
        const cost = other + Math.abs(SIDES[i]) * 0.3
        if (cost < best - stay) {
          best = cost
          stay = 0
          need = other
          this.#kept = SIDES[i]
        }
      }
    }
    const short = need - this.lift
    this.lift += short * damp(short > 0 ? 7 : 0.8, dt)
    if (this.lift < 0.02) this.lift = 0
    this.side += (this.#kept - this.side) * damp(this.#kept === 0 ? 1.1 : 3.4, dt)
    if (Math.abs(this.side) < 0.02) this.side = 0
    const push = (this.#kept - this.side) * 1.8
    super.join(x + px * this.side, y + this.lift, z + pz * this.side, vx + px * push, vy + (short > 0.5 ? Math.min(14, short * 2.4) : 0), vz + pz * push, face, dt, keen)
  }
}
