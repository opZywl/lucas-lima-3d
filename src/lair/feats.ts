import type { World } from '../world/world.ts'
import { FLOOR, inward } from './plan.ts'

const WIDE = 15
const DEEP = 4
const LIP = 36
const HIGH = 2.5
const PAUSE = 1

type Spot = { readonly x: number; readonly y: number; readonly z: number }

export class Feats {
  #ledger: World['ui']['achievements']['ledger']
  #inside = 0

  constructor({ ui }: World) {
    this.#ledger = ui.achievements.ledger
  }

  step(dt: number, { x, y, z }: Spot) {
    if (this.#inside > PAUSE) return
    const [u, v] = inward(x, z)
    this.#inside = Math.abs(u) < WIDE && v > DEEP && v < LIP && Math.abs(y - FLOOR) < HIGH ? this.#inside + dt : 0
    if (this.#inside > PAUSE) this.#ledger.reach('lair', 1)
  }
}
