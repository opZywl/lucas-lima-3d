import { CENTRE, wrap } from '../src/sanctuary/plan.ts'

export const DT = 1 / 60
export const local = (p: { x: number; y: number; z: number }) => [p.x - CENTRE.x, p.y, p.z - CENTRE.z] as const

export interface Seat {
  state: { position: { x: number; y: number; z: number }; speed: number }
  input(wish: Record<string, number | boolean>): void
  heading(): number
}

export interface Pilot {
  route: number[][]
  boost?: boolean
  top?: number
  look?: number
}

export class Robot {
  readonly route: number[][]
  readonly sums: number[] = [0]
  at = 0
  still = 0
  worst = 0
  where: number[] = []
  top = 0
  #seat: Seat
  #boost: boolean
  #limit: number

  constructor(seat: Seat, { route, boost = false, top = 14 }: Pilot) {
    this.#seat = seat
    this.route = route
    this.#boost = boost
    this.#limit = top
    for (let i = 1; i < route.length; i++) this.sums.push(this.sums[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]))
  }

  get length() {
    return this.sums[this.sums.length - 1]
  }

  point(s: number) {
    const { route, sums } = this
    let i = 0
    while (i < route.length - 2 && sums[i + 1] < s) i++
    const k = (s - sums[i]) / (sums[i + 1] - sums[i] || 1)
    return [route[i][0] + (route[i + 1][0] - route[i][0]) * k, route[i][1] + (route[i + 1][1] - route[i][1]) * k]
  }

  drive() {
    const { state, input, heading } = this.#seat
    const [x, , z] = local(state.position)
    let best = 1e9
    let found = this.at
    for (let s = Math.max(0, this.at - 4); s < Math.min(this.length, this.at + 16); s += 0.5) {
      const [px, pz] = this.point(s)
      const d = (px - x) ** 2 + (pz - z) ** 2
      if (d < best) [best, found] = [d, s]
    }
    this.at = Math.max(this.at, found)
    const speed = Math.abs(state.speed)
    this.top = Math.max(this.top, speed)
    const [tx, tz] = this.point(this.at + 4.5 + speed * 0.34)
    const want = Math.atan2(x - tx, z - tz)
    const off = wrap(want - heading())
    const [ax, az] = this.point(this.at + 5 + speed * 0.5)
    const [bx, bz] = this.point(this.at + 12 + speed * 0.9)
    const bend = Math.abs(wrap(Math.atan2(ax - bx, az - bz) - heading()))
    const cap = Math.max(7, Math.min(this.#limit, this.#limit * (1.35 - bend * 0.85)))
    input({ throttle: speed < cap ? 1 : 0, brake: speed > cap + 3 ? 0.7 : 0, steer: Math.max(-1, Math.min(1, -off * 2.3)), boost: this.#boost && speed < cap - 1 && Math.abs(off) < 0.35 })
    if (speed < 0.6) {
      this.still += DT
      if (this.still > this.worst) {
        this.worst = this.still
        this.where = [...local(state.position)]
      }
    } else this.still = 0
    return Math.sqrt(best)
  }
}

const ray = (deg: number, r: number) => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r]
export const SAIL = [[118, 5], [88, 6], [70, 6], [61, 6], [50, 5], [42, 2], [34, -3], [24, -4], [19, 6], [14, 17]]
export const climb = (way: number[][], until = 514) => way.slice(1).filter((_, i) => 54 + i * 4 <= until).map(([x, , z]) => [x, z])
export const LEAP = [ray(162, 32.4), ray(168, 34.6), ray(170, 38), ray(170, 46), ray(170, 60), ray(170, 78), ray(170, 110)]
export const journey = (way: number[][]) => [...SAIL, ...climb(way), ...LEAP]
export const FOREHEAD = [ray(332, 31), ray(339, 31.6), ray(345, 34), [38, -7.4], [45, -7.4], [52.5, -7.4]]
export const toHead = (way: number[][]) => [...SAIL, ...climb(way, 326), ...FOREHEAD]
