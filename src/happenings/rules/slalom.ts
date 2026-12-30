import { blankStep, type Path } from '../path.ts'

export interface Seat {
  x: number
  y: number
  z: number
  at: number
  side: number
}

export function slalom(path: Path, count: number, swing: number, settle: (x: number, z: number, y: number) => number, open: (from: Seat, to: Seat) => boolean = () => true): Seat[] {
  const step = blankStep()
  const seats: Seat[] = []
  const gap = path.length / Math.max(1, count - 1)
  for (let i = 0; i < count; i++) {
    const at = i * gap
    path.sample(at, step)
    const lean = Math.sin(i * 0.62 + 1.1) * swing
    const before = seats[seats.length - 1]
    let spare: Seat | null = null
    let seat: Seat | null = null
    for (const side of [lean, 0, -lean]) {
      const x = step.x - step.dz * side
      const z = step.z + step.dx * side
      const y = settle(x, z, step.y)
      if (Number.isNaN(y)) continue
      seat = { x, y, z, at, side }
      if (!before || open(before, seat)) break
      spare ??= seat
      seat = null
    }
    seat ??= spare
    if (seat) seats.push(seat)
  }
  return seats
}

export class Streak {
  chain = 0
  #left = 0
  readonly patience: number

  constructor(patience = 1.6) {
    this.patience = patience
  }

  hit() {
    this.chain = this.#left > 0 ? this.chain + 1 : 1
    this.#left = this.patience
    return this.chain
  }

  step(dt: number) {
    this.#left -= dt
    if (this.#left <= 0) this.chain = 0
  }
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
export const rung = (index: number) => SCALE[Math.min(SCALE.length - 1, Math.max(0, index))]
