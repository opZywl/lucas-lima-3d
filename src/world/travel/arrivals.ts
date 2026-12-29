import table from '@shared/arrivals.json'

export interface Arrival {
  id: string
  at: readonly number[]
  x: number
  z: number
  yaw: number
  y?: number
  afloat?: boolean
  look?: readonly number[]
}

const ARRIVALS = table as readonly Arrival[]
const REACH = 16

export const arrival = (id?: string): Arrival | null => ARRIVALS.find((one) => one.id === id) ?? null

export function arrivalAt(x: number, z: number): Arrival | null {
  let best: Arrival | null = null
  let gap = REACH
  for (const one of ARRIVALS) {
    const away = Math.hypot(one.at[0] - x, one.at[1] - z)
    if (away >= gap) continue
    gap = away
    best = one
  }
  return best
}
