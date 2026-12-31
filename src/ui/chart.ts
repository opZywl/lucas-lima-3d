import { carousel } from '../portfolio/carousel'
import type { PlaceBook, PlaceData } from '../progress/places'
import { BIOMES, type BiomeId, type PanelRequest, type Text } from '../types'
import type { Arrival } from '../world/travel/arrivals'
import type { IconName } from './icons'
import type { Look } from './map/figures'
import { isStand, marksOf, type Kind, type Mark } from './map/marks'
import { Pictures } from './map/pictures'
import { Planner } from './map/planner'
import { Projection, TOP, VIEW, type Height } from './map/projection'

export interface MapPoint {
  id: string
  x: number
  z: number
  icon: IconName
  label: Text
  line?: Text
  request?: PanelRequest
}

export interface MapExit {
  id: string
  x: number
  z: number
  color: string
  label: Text
}

export interface MapRoad {
  width: number
  surface: string
  points: readonly (readonly number[])[]
}

export interface WorldMap {
  size: number
  roads: readonly MapRoad[]
  biomes: Record<BiomeId, { x: number; z: number }>
  points?: readonly MapPoint[]
  stops?: readonly MapPoint[]
  height?: Height
  arrival?: (x: number, z: number) => Arrival | null
}

export interface Soul {
  id: string
  kin: string
  order: number
  icon: IconName
  look: Look
  size: number
  rank: number
  name: Text
  line: Text
  tone: string
  x: number
  y: number
  z: number
  yaw: number
  on: boolean
}

export interface Goal {
  id: string
  x: number
  y: number
  z: number
  r: number
  name: Text
  tone: string
  biome: BiomeId
  place: PlaceData | null
  soul: Soul | null
  stand: boolean
}

interface LayoutLike {
  size: number
  biomes: Record<BiomeId, { center: readonly number[] }>
  roads: Record<string, MapRoad>
}

export function worldFromLayout(layout: LayoutLike, points: readonly MapPoint[] = [], more: Pick<WorldMap, 'stops' | 'height' | 'arrival'> = {}): WorldMap {
  const place = (id: BiomeId) => ({ x: layout.biomes[id].center[0], z: layout.biomes[id].center[2] })
  return {
    size: layout.size,
    roads: Object.values(layout.roads),
    biomes: Object.fromEntries(BIOMES.map((id) => [id, place(id)])) as WorldMap['biomes'],
    points,
    ...more
  }
}

const CHASE = 40

export const biomeIcons: Record<BiomeId, IconName> = { lucas: 'brace', natal: 'tree', praia: 'sun', serra: 'peak', mistico: 'wand' }

export class Chart {
  readonly world: WorldMap
  readonly top = new Projection(TOP)
  readonly view = new Projection(VIEW)
  readonly pictures: Pictures
  readonly planner: Planner
  readonly hidden = new Set<Kind>()
  places: PlaceBook | null = null
  exits: readonly MapExit[] = []
  beacon: MapExit | null = null
  souls: readonly Soul[] = []
  duel = false
  goal: Goal | null = null
  marks: readonly Mark[] = []
  edition = 0
  onReady: () => void = () => {}
  #target: PlaceData | null = null
  #lead = { x: 0, z: 0 }

  constructor(world: WorldMap, small: boolean) {
    this.world = world
    this.pictures = new Pictures(small)
    this.pictures.onChange = () => this.onReady()
    this.planner = new Planner(world.roads)
    this.planner.onChange = () => this.#changed()
    this.#gather()
  }

  get route() {
    return this.planner.route
  }

  get left() {
    const { route } = this
    if (!route) return 0
    let sum = 0
    for (let i = Math.max(1, route.first + 1); i < route.count; i++) sum += Math.hypot(route.points[i * 2] - route.points[i * 2 - 2], route.points[i * 2 + 1] - route.points[i * 2 - 1])
    return sum
  }

  ahead(x: number, z: number, reach = 24) {
    const { route } = this
    if (!route) return null
    const { points, count } = route
    let i = Math.min(route.first, count - 1)
    while (i < count - 1 && Math.hypot(points[i * 2] - x, points[i * 2 + 1] - z) < reach) i++
    this.#lead.x = points[i * 2]
    this.#lead.z = points[i * 2 + 1]
    return this.#lead
  }

  arrivalOf(mark: { x: number; z: number }) {
    return this.world.arrival?.(mark.x, mark.z) ?? null
  }

  get height(): Height {
    return this.world.height ?? (() => 0)
  }

  setPlaces(places: PlaceBook) {
    this.places = places
    this.#gather()
  }

  setPoints(points: readonly MapPoint[], stops: readonly MapPoint[] = []) {
    this.world.points = points
    this.world.stops = stops
    this.#gather()
  }

  setExits(exits: readonly MapExit[]) {
    this.exits = exits
    this.beacon = null
    this.#gather()
  }

  show(kind: Kind, on: boolean) {
    if (on) this.hidden.delete(kind)
    else this.hidden.add(kind)
    this.#changed()
  }

  aim(mark: Mark | null) {
    const { places } = this
    if (places?.target) places.follow(null)
    else if (this.goal) places?.onFollow(null)
    this.#target = null
    this.goal = null
    if (mark) {
      const { id, x, y, z, reach: r, name, tone, biome } = mark
      const known = mark.place ? (places?.get(mark.place) ?? null) : null
      this.goal = { id, x, y, z, r, name, tone, biome, place: known, soul: this.soulOf(id), stand: isStand(id, mark.kind) }
      if (known) places!.follow(known.id)
      else this.#guide(this.goal)
      this.#target = known
    }
    this.#plan()
  }

  update(dt: number, x: number, z: number, slice?: number) {
    const target = this.places?.target ?? null
    if (target !== this.#target) {
      this.#target = target
      this.goal = target && this.#goalOf(target)
      this.#plan()
      return
    }
    this.planner.update(dt, x, z, slice)
    this.#chase()
    const { goal, places } = this
    if (goal?.stand) carousel.held = true
    if (!goal || goal.place || (goal.x - x) ** 2 + (goal.z - z) ** 2 > goal.r ** 2) return
    const { id, biome, r, name } = goal
    this.goal = null
    places?.onArrive({ id, biome, x: goal.x, z: goal.z, r, name, line: name, hint: name })
    places?.onFollow(null)
    this.#plan()
  }

  soulOf(id: string) {
    return this.souls.find((one) => `soul:${one.id}` === id) ?? null
  }

  #guide({ id, biome, x, z, r, name }: Goal) {
    this.places?.onFollow({ id, biome, x, z, r, name, line: name, hint: name })
  }

  #chase() {
    const { goal } = this
    if (!goal?.soul) return
    const { x, y, z, on } = goal.soul
    if (!on) return this.aim(null)
    goal.x = x
    goal.y = y
    goal.z = z
    if (!this.planner.strayed(x, z, CHASE)) return
    this.planner.move({ x, z, endX: x, endZ: z })
    this.#guide(goal)
  }

  #plan() {
    const { goal } = this
    const spot = goal && this.arrivalOf(goal)
    this.planner.aim(goal && { x: spot?.x ?? goal.x, z: spot?.z ?? goal.z, endX: goal.x, endZ: goal.z })
    this.#changed()
  }

  #goalOf(place: PlaceData): Goal {
    const mark = this.marks.find((one) => one.place === place.id)
    return { soul: null, stand: false, id: mark?.id ?? `place:${place.id}`, x: place.x, y: mark?.y ?? 0, z: place.z, r: place.r, name: place.name, tone: mark?.tone ?? '#fafafa', biome: place.biome, place }
  }

  #gather() {
    this.marks = marksOf(this.world, this.places, this.exits)
    this.#changed()
  }

  #changed() {
    this.edition++
    this.onReady()
  }
}
