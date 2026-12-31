import type { BiomeId } from '../../types.ts'
import { STYLES, type StyleId } from '../acting/index.ts'
import { makeLook, type Age, type Look } from '../draw/wardrobe.ts'
import type { GamePlan, Pace, Part, PeoplePlan, Point, PoseId, RidePlan, SeatPlan, SpotPlan } from '../types.ts'
import { clamp, dice, span, type Luck } from './dice.ts'
import { habitsOf, type Habit } from './habits.ts'
import type { Person } from './person.ts'
import { Route } from './route.ts'
import { REAL } from '../real.ts'

const CIRCLE = 2.7
const CHAIR = new Set<PoseId>(['sit', 'roast', 'guitar', 'nap', 'read'])
const FLOOR = new Set<PoseId>(['sitGround', 'lie'])
const GROWN = new Set<PoseId>(['phone', 'call', 'photo', 'lie', 'guitar', 'fish', 'nap'])
const CHATTY = new Set<PoseId>(['talk', 'listen', 'idle', 'wave', 'sit'])
const LONE = new Set<PoseId>(['skate', 'swim', 'ride'])
const PLAYFUL = new Set<PoseId>(['cheer', 'clap', 'idle'])
const FIRESIDE = 3.4
const PAIRED = 0.34
const STEP = 0.5
const NEIGHBOUR = 14
const PRIME = 0.62
const DENSE = 0.07
const MODEST = 2

export interface Scene {
  id: number
  x: number
  z: number
  homes: Home[]
  chatty: boolean
  speaker: Home | null
  left: number
  laugh: number
  live: number
  since: number
  game: GamePlan | null
  pull: number
}

export interface Home {
  id: number
  biome: BiomeId
  pose: PoseId
  x: number
  y: number
  z: number
  yaw: number
  seat: number
  front: number
  chair: SeatPlan | null
  lost: boolean
  stay: boolean
  ride: RidePlan | null
  view: Point | null
  pull: number
  radius: number
  route: Route | null
  start: number
  dir: number
  cruise: number
  style: StyleId
  lead: Home | null
  mate: Home | null
  scene: Scene | null
  chatty: boolean
  age: Age
  look: Look
  seed: number
  gift: boolean
  habits: Habit[]
  person: Person | null
  rank: number
  asked: number
  shut: number
  masked: boolean
  part: Part | null
}

export const styleFor = (age: Age, pace: Pace, luck: Luck): StyleId => {
  if (pace === 'run') return 'jog'
  if (pace === 'skip') return age === 'tot' ? 'toddle' : 'skip'
  if (age === 'tot') return 'toddle'
  if (age === 'child') return luck() < 0.6 ? 'skip' : 'relaxed'
  if (age === 'elder') return 'old'
  const roll = luck()
  if (pace === 'brisk') return roll < 0.6 ? 'hurried' : 'proud'
  if (pace === 'stroll') return roll < 0.68 ? 'relaxed' : roll < 0.9 ? 'proud' : 'hurried'
  return roll < 0.5 ? 'relaxed' : roll < 0.75 ? 'hurried' : 'proud'
}

export const cruiseOf = (style: StyleId, look: Look, luck: Luck) => STYLES[style].speed * (0.55 + 0.45 * clamp(look.shape.tall * look.shape.stride, 0.4, 1.3)) * (0.92 + 0.16 * luck())

export class Homes {
  readonly list: Home[] = []
  readonly scenes: Scene[] = []
  #luck: Luck
  #singing = new Set<number>()
  #rest: () => Promise<void> | null

  constructor(seed: number, rest: () => Promise<void> | null = () => null) {
    this.#luck = dice(seed)
    this.#rest = rest
  }

  async settle(plan: PeoplePlan) {
    for (const walk of plan.walks) {
      if (walk.path.length < 2) continue
      const way = plan.pave ? await plan.pave(walk.path, walk.loop, walk.high) : walk
      if (!way) continue
      const route = new Route(way.path, way.loop)
      if (route.total < 2) continue
      if (plan.rise) route.rise(way.high ?? NaN, plan.rise)
      for (let i = 0; i < walk.count; i++) {
        const luck = this.#luck
        const pace = walk.pace ?? 'walk'
        const bunch = pace === 'skip'
        const start = bunch ? i * 1.7 : ((i + luck() * 0.6) / walk.count) * route.total
        const dir = bunch || luck() < 0.5 ? 1 : -1
        const lead = this.#add(walk.biome, 'idle', pace === 'skip' ? 'child' : undefined, pace)
        lead.route = route
        lead.pull = walk.pull ?? (i ? 1 + 0.5 * luck() : 0.7)
        lead.gift = walk.biome === 'natal' && !bunch && lead.age !== 'child' && lead.age !== 'tot' && luck() < 0.4
        lead.start = start
        lead.dir = dir
        lead.part = walk.part ?? null
        if (pace !== 'run' && pace !== 'skip' && i + 1 < walk.count && luck() < PAIRED) {
          i++
          const mate = this.#add(walk.biome, 'idle', luck() < 0.42 ? 'child' : undefined, pace)
          mate.route = route
          mate.start = start
          mate.dir = dir
          mate.lead = lead
          mate.pull = lead.pull
          mate.cruise = lead.cruise
          lead.mate = mate
        }
        await this.#rest()
      }
    }
    const spots: Home[] = []
    const players = (plan.games ?? []).map((game) => ({ game, homes: [] as Home[] }))
    for (const spot of plan.spots) {
      const claim = players.find(({ game: { claim, at, biome, across: [ax, az] = [1, 0] } }) => {
        if (!claim || biome !== spot.biome || !PLAYFUL.has(spot.pose)) return false
        const [dx, dz] = [spot.at[0] - at[0], spot.at[2] - at[1]]
        return span(dx * ax + dz * az, (dz * ax - dx * az) * 1.5) < claim
      })
      const home = this.#place(claim ? { ...spot, pose: 'ball' } : spot, plan.fires ?? [])
      if (claim) claim.homes.push(home)
      else if (!LONE.has(home.pose)) spots.push(home)
      else home.pull ||= 1
      await this.#rest()
    }
    for (const { game, homes } of players) {
      const { at, biome, kind, young, players: around = [] } = game
      for (const [dx, dz] of around) {
        const [x, z] = this.#nudge(at[0] + dx, at[1] + dz, plan)
        homes.push(this.#place({ at: [x, plan.floor?.(x, z) ?? 0, z], yaw: Math.atan2(dx, dz), pose: kind === 'snow' ? 'snow' : 'ball', biome }, [], young ? 'child' : undefined))
      }
      if (homes.length > 1) this.#scene(homes, game)
    }
    await this.#gather(spots)
    await this.#balance()
    for (const home of this.list) {
      home.habits = habitsOf(home, dice(home.id * 131 + 7))
      if (home.id % 24 === 0) await this.#rest()
    }
  }

  #add(biome: BiomeId, pose: PoseId, age: Age | undefined, pace: Pace): Home {
    const luck = this.#luck
    const id = this.list.length
    const child = age === 'child'
    const look = makeLook({ biome, child, pose, floor: FLOOR.has(pose), age: child ? undefined : age }, dice(id * 977 + 11))
    const style = styleFor(look.age, pace, luck)
    const home: Home = {
      id, biome, pose, x: 0, y: 0, z: 0, yaw: 0, seat: -1, front: STEP, chair: null, lost: false, stay: false, ride: null, view: null, pull: 1, radius: 0, route: null, start: 0, dir: 1,
      cruise: cruiseOf(style, look, luck), style, lead: null, mate: null, scene: null, chatty: CHATTY.has(pose), age: look.age, look, seed: luck(), gift: false, habits: [], person: null, rank: REAL, asked: -9.5, shut: REAL, masked: false, part: null
    }
    this.list.push(home)
    return home
  }

  #nudge(x: number, z: number, { open }: PeoplePlan) {
    for (let k = 0; open && k < 40; k++) {
      const far = 0.09 * k
      const a = k * 2.4
      if (open(x + Math.sin(a) * far, z + Math.cos(a) * far, 0.7)) return [x + Math.sin(a) * far, z + Math.cos(a) * far]
    }
    return [x, z]
  }

  #place(spot: SpotPlan, fires: Point[], age?: Age) {
    const { at, yaw, biome, seat = -1, radius, view = null, ride = null, chair = null, stay = false, pull = 0, part = null } = spot
    const luck = this.#luck
    let { pose } = spot
    const fire = pose === 'sit' ? fires.findIndex((one) => span(one[0] - at[0], one[2] - at[2]) < FIRESIDE) : -1
    if (fire >= 0) {
      pose = this.#singing.has(fire) ? (luck() < 0.7 ? 'roast' : 'sit') : 'guitar'
      this.#singing.add(fire)
    }
    const young = !GROWN.has(pose) && luck() < 0.17
    const home = this.#add(biome, pose, age ?? spot.age ?? (young && pose !== 'ball' ? 'child' : pose === 'guitar' || pose === 'ball' ? 'adult' : undefined), 'walk')
    Object.assign(home, { view, ride, chair, stay, pull, part, front: chair?.front ?? STEP })
    home.x = at[0]
    home.y = at[1]
    home.z = at[2]
    home.yaw = yaw
    home.radius = radius ?? (pose === 'skate' && seat > 1.3 ? seat : 3.5)
    if (CHAIR.has(pose)) home.seat = seat > 1.3 ? seat - at[1] : seat >= 0 ? seat : 0.46
    return home
  }

  async #balance() {
    const done: Scene[] = []
    for (const scene of [...this.scenes].sort((a, b) => a.pull - b.pull)) {
      let company = 0
      for (const { x, z, homes } of done) if (span(x - scene.x, z - scene.z) < NEIGHBOUR) company += homes.length
      scene.pull = Math.min(MODEST, PRIME + DENSE * company)
      for (const home of scene.homes) home.pull = scene.pull
      if (done.push(scene) % 48 === 0) await this.#rest()
    }
  }

  async #gather(spots: Home[]) {
    const taken = new Set<Home>()
    const cells = new Map<number, Home[]>()
    const key = (x: number, z: number) => Math.floor(x / CIRCLE) * 4096 + Math.floor(z / CIRCLE)
    for (const home of spots) {
      const at = key(home.x, home.z)
      const cell = cells.get(at)
      if (cell) cell.push(home)
      else cells.set(at, [home])
    }
    await this.#rest()
    for (const first of spots) {
      if (taken.has(first)) continue
      const homes = [first]
      taken.add(first)
      for (let i = 0; i < homes.length && homes.length < 7; i++) {
        const { x, y, z } = homes[i]
        for (let a = -1; a < 2; a++) {
          for (let b = -1; b < 2; b++) {
            for (const other of cells.get(key(x + a * CIRCLE, z + b * CIRCLE)) ?? []) {
              if (taken.has(other) || other.biome !== first.biome || Math.abs(other.y - y) > 0.8 || span(other.x - x, other.z - z) > CIRCLE) continue
              taken.add(other)
              homes.push(other)
            }
          }
        }
      }
      this.#scene(homes, null)
      if (this.scenes.length % 24 === 0) await this.#rest()
    }
  }

  #scene(homes: Home[], game: GamePlan | null) {
    const middle = (axis: 'x' | 'z') => homes.reduce((sum, home) => sum + home[axis], 0) / homes.length
    const given = homes.filter((home) => home.pull).map((home) => home.pull)
    const pull = game?.pull ?? (given.length ? Math.min(...given) : 0.85 + 0.35 * this.#luck())
    const scene: Scene = { id: this.scenes.length, homes, x: middle('x'), z: middle('z'), chatty: !game && homes.filter(({ chatty }) => chatty).length > 1, speaker: null, left: REAL, laugh: REAL, live: 0, since: REAL, game, pull }
    for (const home of homes) home.scene = scene
    this.scenes.push(scene)
  }
}
