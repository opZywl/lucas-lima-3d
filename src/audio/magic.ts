import type { Climate } from '../types.ts'
import MAGIC from './magic.json' with { type: 'json' }
import { WALL } from './place.ts'
import type { ClipName, Sheet } from './shelf.ts'
import type { PlayOptions, Point } from './voices.ts'

interface Nature {
  near: number
  reach: number
  volume: number
  many?: number
  gap?: number
  along?: number
  story?: boolean
}

export const SOUNDS = {
  hoot: { near: 14, reach: 120, volume: 0.6 },
  hootFar: { near: 60, reach: 420, volume: 0.5 },
  owlWings: { near: 7, reach: 40, volume: 0.6, many: 3 },
  letter: { near: 6, reach: 20, volume: 0.8 },
  whistle: { near: 42, reach: 360, volume: 0.8, story: true },
  chuff: { near: 16, reach: 150, volume: 0.6, many: 4, along: 0.55 },
  brakes: { near: 14, reach: 110, volume: 0.55, many: 1 },
  steam: { near: 11, reach: 70, volume: 0.6 },
  stationBell: { near: 18, reach: 140, volume: 0.7 },
  crossingBell: { near: 16, reach: 130, volume: 0.6, along: 0.4 },
  railClack: { near: 12, reach: 90, volume: 0.5, many: 3, along: 0.15 },
  barkTry: { near: 26, reach: 230, volume: 0.9, story: true },
  barkCatch: { near: 26, reach: 230, volume: 0.9, story: true },
  barkFinally: { near: 28, reach: 250, volume: 0.95, story: true },
  dogSnore: { near: 12, reach: 70, volume: 0.7, many: 1 },
  dogWhimper: { near: 18, reach: 130, volume: 0.8 },
  dogGrowl: { near: 16, reach: 90, volume: 0.8 },
  chainClink: { near: 8, reach: 50, volume: 0.55 },
  chainTaut: { near: 14, reach: 90, volume: 0.8 },
  houseSnore: { near: 12, reach: 62, volume: 0.65, many: 1 },
  houseHuff: { near: 14, reach: 80, volume: 0.85, many: 1 },
  howl: { near: 46, reach: 360, volume: 0.85, story: true },
  howlFar: { near: 90, reach: 600, volume: 0.6, story: true },
  wolfGrowl: { near: 12, reach: 70, volume: 0.8 },
  wolfBreath: { near: 7, reach: 30, volume: 0.7, many: 1 },
  wolfSnap: { near: 14, reach: 90, volume: 0.9 },
  aetherCall: { near: 46, reach: 360, volume: 0.9, story: true },
  aetherStep: { near: 26, reach: 200, volume: 0.8, many: 4 },
  starfall: { near: 18, reach: 120, volume: 0.6 },
  griffinCry: { near: 36, reach: 320, volume: 0.8, story: true },
  griffinRoar: { near: 34, reach: 300, volume: 0.9, story: true },
  griffinPurr: { near: 10, reach: 45, volume: 0.7, many: 1 },
  wingBeat: { near: 20, reach: 150, volume: 0.8, along: 0.4 },
  claws: { near: 11, reach: 70, volume: 0.7 },
  cloakOpen: { near: 10, reach: 50, volume: 0.8, story: true },
  cloakClose: { near: 10, reach: 50, volume: 0.8, story: true },
  lantern: { near: 6, reach: 28, volume: 0.4 },
  spellFloat: { near: 14, reach: 90, volume: 0.8, story: true },
  spellClone: { near: 14, reach: 90, volume: 0.8, story: true },
  spellHue: { near: 14, reach: 90, volume: 0.8, story: true },
  spellJump: { near: 14, reach: 90, volume: 0.8, story: true },
  spellFeather: { near: 14, reach: 90, volume: 0.8, story: true },
  spellTurbo: { near: 14, reach: 90, volume: 0.85, story: true },
  spellStorm: { near: 28, reach: 240, volume: 0.9, story: true },
  mageVolt: { near: 18, reach: 140, volume: 0.85, story: true },
  mageFire: { near: 18, reach: 140, volume: 0.85, story: true },
  mageIce: { near: 18, reach: 140, volume: 0.8, story: true },
  mirrorIn: { near: 14, reach: 70, volume: 0.8, story: true },
  mirrorOut: { near: 14, reach: 70, volume: 0.8, story: true },
  carpetFlap: { near: 9, reach: 50, volume: 0.6, along: 0.4 },
  broomSwish: { near: 10, reach: 60, volume: 0.6 },
  domeChime: { near: 20, reach: 120, volume: 0.8, story: true },
  sheepBaa: { near: 10, reach: 60, volume: 0.6 },
  goatChuckle: { near: 10, reach: 60, volume: 0.6 },
  bookFlutter: { near: 7, reach: 35, volume: 0.6 },
  pageTurn: { near: 5, reach: 20, volume: 0.5 },
  frog: { near: 9, reach: 60, volume: 0.5 },
  bubbles: { near: 7, reach: 35, volume: 0.5, many: 1 },
  pop: { near: 8, reach: 45, volume: 0.6, many: 4 },
  drumTap: { near: 9, reach: 50, volume: 0.7, many: 4, gap: 0.03 }
} satisfies Record<string, Nature>

export type MagicName = keyof typeof SOUNDS

export interface MagicOptions {
  position?: Point
  volume?: number
  rate?: number
  take?: number
  tone?: number
}

export interface Stage {
  play(name: ClipName, options: PlayOptions): boolean
  learn(sheet: Sheet): void
  hollow?(at: Point): number
}

const NAMES = Object.keys(SOUNDS) as MagicName[]
const CLIPS = MAGIC.clips as Partial<Record<MagicName, number[][]>>
const PACE = MAGIC.pace as Partial<Record<MagicName, number>>
const LAND = { west: 134, east: 368, north: -216, south: 206 }
const DOOR = 80
const ROOM = 9
const PLAIN: MagicOptions = {}
const GAP = 0.06
const MANY = 2
const CLEAR = 20000
const HAZE = 60
const HUSH = 25
const EDGE = 0.35
const HEED = 0.25
const LULL = 3
const DRIFT = 5
const GROW = 5
const FADE = 3

export class Magic {
  #stage: Stage | null = null
  #ear: Point = { x: 0, y: 0, z: 0 }
  #now = 0
  #tunnel = 0
  #woods = 0
  #asked = false
  #ends = new Float64Array(ROOM)
  #busy = new Int16Array(ROOM).fill(-1)
  #said = new Float64Array(NAMES.length).fill(-1e3)
  #until = 0
  #told = 0
  #last = new Int8Array(NAMES.length).fill(-1)
  #gone = new Float32Array(NAMES.length)
  #used = new Float32Array(NAMES.length)
  #say: PlayOptions = {}

  bind(stage: Stage) {
    this.#stage = stage
    this.#asked = false
    this.#busy.fill(-1)
  }

  leave(stage: Stage) {
    if (this.#stage === stage) this.#stage = null
  }

  get awake() {
    return this.#asked
  }

  get told() {
    return this.#now < this.#until ? this.#told : 0
  }

  since(name: MagicName) {
    return this.#now - this.#said[NAMES.indexOf(name)]
  }

  fetch() {
    if (this.#asked || !this.#stage) return
    this.#asked = true
    this.#stage.learn(MAGIC)
  }

  seconds(name: MagicName, take = 0) {
    const takes = CLIPS[name]
    return takes?.length ? takes[Math.min(take, takes.length - 1)][1] / (PACE[name] ?? 1) : 0
  }

  takes(name: MagicName) {
    return CLIPS[name]?.length ?? 0
  }

  update(ear: Point, at: Point, weights: Climate['weights'], tunnel: number, woods: number, dt: number) {
    this.#now += dt
    this.#ear.x = ear.x
    this.#ear.y = ear.y
    this.#ear.z = ear.z
    this.#tunnel = tunnel
    this.#woods = woods
    if (this.#asked) return
    const near = at.x > LAND.west - DOOR && at.x < LAND.east + DOOR && at.z > LAND.north - DOOR && at.z < LAND.south + DOOR
    if (near || weights.mistico > 0.02) this.fetch()
  }

  play(name: MagicName, options: MagicOptions = PLAIN) {
    const takes = CLIPS[name]
    if (!this.#stage || !this.#asked || !takes?.length) return false
    const nature: Nature = SOUNDS[name]
    const { position, volume = 1, rate = 1, tone = CLEAR } = options
    const { x, y, z } = this.#ear
    const away = position ? Math.hypot(position.x - x, position.y - y, position.z - z) : 0
    if (away >= nature.reach || volume <= 0) return false
    const id = NAMES.indexOf(name)
    const slot = this.#slot(id, nature)
    if (slot < 0) return false
    const take = this.#take(id, takes.length, options.take)
    const outside = position && away > HUSH && this.#tunnel > 0 ? this.#tunnel * (1 - (this.#stage.hollow?.(position) ?? 0)) : 0
    const pace = (PACE[name] ?? 1) * rate
    const say = this.#say
    say.position = position
    say.take = take
    say.rate = pace
    say.near = nature.near
    say.volume = nature.volume * volume * Math.min(1, (nature.reach - away) / (nature.reach * EDGE)) * (1 - WALL.level * outside) * this.#habit(id, away, nature)
    say.tone = Math.min(tone, (CLEAR / (1 + (away / HAZE) ** 1.25)) * (1 - WALL.tone * outside) * (1 - 0.4 * this.#woods))
    if (!this.#stage.play(name as string as ClipName, say)) return false
    this.#said[id] = this.#now
    this.#busy[slot] = id
    this.#ends[slot] = this.#now + takes[take][1] / pace
    if (nature.story) this.#tell(Math.min(1, (1.5 * say.volume * nature.near) / Math.max(nature.near, away)), takes[take][1] / pace)
    return true
  }

  #habit(id: number, away: number, { along = 0 }: Nature) {
    const gap = this.#now - this.#said[id]
    const beside = gap < LULL && Math.abs(away - this.#gone[id]) < DRIFT * gap
    const used = this.#used[id]
    this.#gone[id] = away
    this.#used[id] = beside ? used + (1 - used) * (1 - Math.exp(-gap / GROW)) : used * Math.exp(-gap / FADE)
    return 1 - along * this.#used[id]
  }

  #tell(weight: number, seconds: number) {
    if (weight < Math.max(HEED, this.told)) return
    this.#told = weight
    this.#until = this.#now + seconds * 0.8
  }

  #slot(id: number, { many = MANY, gap = GAP, story = false }: Nature) {
    if (this.#now - this.#said[id] < gap) return -1
    let free = -1
    let soon = 0
    let same = 0
    for (let i = 0; i < ROOM; i++) {
      if (this.#ends[i] <= this.#now) this.#busy[i] = -1
      if (this.#ends[i] < this.#ends[soon]) soon = i
      if (this.#busy[i] < 0) free = i
      else if (this.#busy[i] === id) same++
    }
    if (same >= many) return -1
    return free < 0 && story ? soon : free
  }

  #take(id: number, count: number, wanted?: number) {
    if (wanted !== undefined) return Math.min(wanted, count - 1)
    if (count < 2) return 0
    const last = this.#last[id]
    const next = Math.floor(Math.random() * (last < 0 ? count : count - 1))
    return (this.#last[id] = last >= 0 && next >= last ? next + 1 : next)
  }
}

export const magic = new Magic()
