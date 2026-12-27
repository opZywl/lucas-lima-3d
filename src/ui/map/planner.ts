import { assetUrl } from '../../core/url.ts'
import type { MapRoad } from '../chart'
import { Search, type Route } from './search.ts'
import { Ways } from './ways.ts'

export interface Aim {
  x: number
  z: number
  endX: number
  endZ: number
}

const SLICE = 0.7
const ASTRAY = 38
const LOST = 110
const PATIENCE = 1.2
const AHEAD = 14
const BEHIND = 2

const fetchWays = async () => {
  const answer = await fetch(assetUrl('terrain/map_ways.bin'))
  if (!answer.ok) throw new Error(`map_ways ${answer.status}`)
  return new Uint8Array(await answer.arrayBuffer())
}

export class Planner {
  route: Route | null = null
  onChange: () => void = () => {}
  gap = 0
  #roads: readonly MapRoad[]
  #bring: () => Promise<Uint8Array>
  #search: Search | null = null
  #job: Promise<void> | null = null
  #aim: Aim | null = null
  #fresh = false
  #astray = 0

  constructor(roads: readonly MapRoad[], bring = fetchWays) {
    this.#roads = roads
    this.#bring = bring
  }

  get busy() {
    return !!this.#aim && (this.#fresh || !this.#search || !this.#search.done)
  }

  aim(aim: Aim | null) {
    this.#aim = aim
    this.#fresh = !!aim
    this.#astray = 0
    this.route = null
    if (aim) void this.ready()
  }

  move(aim: Aim) {
    this.#aim = aim
    if (this.#search?.done) this.#fresh = true
  }

  strayed(x: number, z: number, reach: number) {
    return !!this.#aim && (this.#aim.endX - x) ** 2 + (this.#aim.endZ - z) ** 2 > reach * reach
  }

  ready() {
    this.#job ??= this.#bring()
      .then((bytes) => void (this.#search = new Search(new Ways(bytes), this.#roads)))
      .catch((error) => {
        this.#job = null
        console.warn('map ways', error)
      })
    return this.#job
  }

  update(dt: number, x: number, z: number, slice = SLICE) {
    const aim = this.#aim
    const search = this.#search
    if (!aim || !search) return
    if (this.#fresh) {
      this.#fresh = false
      this.#astray = 0
      search.begin(x, z, aim.x, aim.z)
      return
    }
    if (!search.done) {
      if (search.step(slice)) this.#land(search, aim)
      return
    }
    if (!this.route) return
    this.gap = follow(this.route, x, z)
    if (this.gap < ASTRAY) this.#astray = 0
    else this.#astray += dt
    if (this.gap > LOST || this.#astray > PATIENCE) this.#fresh = true
  }

  #land(search: Search, aim: Aim) {
    this.route = search.route(aim.endX, aim.endZ)
    this.onChange()
  }
}

export function follow(route: Route, x: number, z: number) {
  const { points, count } = route
  let best = route.first
  let gap = Infinity
  const from = Math.max(1, route.first - BEHIND)
  const to = Math.min(count - 1, route.first + AHEAD)
  for (let i = from; i <= to; i++) {
    const ax = points[i * 2 - 2]
    const az = points[i * 2 - 1]
    const dx = points[i * 2] - ax
    const dz = points[i * 2 + 1] - az
    const run = dx * dx + dz * dz
    const share = run > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / run)) : 0
    const offX = ax + dx * share - x
    const offZ = az + dz * share - z
    const away = offX * offX + offZ * offZ
    if (away >= gap - 0.05) continue
    gap = away
    best = i
  }
  route.first = best
  return count > 1 ? Math.sqrt(gap) : 0
}
