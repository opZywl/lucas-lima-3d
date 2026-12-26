export interface Mover {
  x: number
  z: number
  vx: number
  vz: number
}

const DIRECT = 0.46

export function aim(car: Mover, wait: number, random: () => number, out: { x: number; z: number }) {
  const direct = random() < DIRECT
  const lead = wait * (0.6 + random() * 0.45)
  const turn = random() * Math.PI * 2
  const miss = direct ? random() * 2.4 : 5 + random() * 14
  out.x = car.x + car.vx * lead + Math.cos(turn) * miss
  out.z = car.z + car.vz * lead + Math.sin(turn) * miss
  return direct
}

export class Lives {
  left: number
  readonly total: number
  #safe = 0

  constructor(total: number) {
    this.total = this.left = total
  }

  hit(rest = 1.2) {
    if (this.#safe > 0 || this.left <= 0) return false
    this.left--
    this.#safe = rest
    return true
  }

  step(dt: number) {
    this.#safe = Math.max(0, this.#safe - dt)
  }

  get text() {
    return '●'.repeat(this.left) + '○'.repeat(this.total - this.left)
  }
}
