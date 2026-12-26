export interface Gale {
  x: number
  z: number
  born: number
  reach: number
  power: number
}

export interface Push {
  x: number
  z: number
  power: number
}

export const PACE = 46
export const HOLD = 0.2
export const LIVES = 1.6

export function galeAt(gales: readonly Gale[], time: number, x: number, z: number, out: Push) {
  out.x = out.z = out.power = 0
  for (const { x: fromX, z: fromZ, born, reach, power } of gales) {
    const dx = x - fromX
    const dz = z - fromZ
    const gap = Math.sqrt(dx * dx + dz * dz)
    if (gap > reach) continue
    const since = time - born - gap / PACE
    if (since < 0 || since > HOLD) continue
    const share = 1 - gap / reach
    const strong = power * share * (2 - share)
    const flat = Math.max(gap, 0.3)
    out.x += (dx / flat) * strong
    out.z += (dz / flat) * strong
    out.power += strong
  }
  return out
}

export class Gales {
  readonly live: Gale[] = []
  #pool: Gale[] = []

  blow(x: number, z: number, reach: number, power: number, time: number) {
    const gale = this.#pool.pop() ?? { x: 0, z: 0, born: 0, reach: 0, power: 0 }
    gale.x = x
    gale.z = z
    gale.reach = reach
    gale.power = power
    gale.born = time
    this.live.push(gale)
    if (this.live.length > 6) this.#pool.push(this.live.shift()!)
  }

  settle(time: number) {
    const { live } = this
    for (let i = live.length - 1; i >= 0; i--) if (time - live[i].born > LIVES || time < live[i].born) this.#pool.push(live.splice(i, 1)[0])
  }
}
