import { GAITS, Performer, type Act } from '../acting/index.ts'
import type { Look } from '../draw/wardrobe.ts'
import type { Flat, PersonBody } from '../types.ts'
import type { Ground } from '../../types.ts'
import type { Luck } from './dice.ts'
import type { Clutter } from './clutter.ts'
import type { Home } from './homes.ts'
import type { Solids } from './solids.ts'
import type { Threat } from './threat.ts'
import type { Finder } from './trail.ts'
import { REAL } from '../real.ts'

export type Mode = 'off' | 'spot' | 'walk' | 'follow' | 'react' | 'leap' | 'fly' | 'run' | 'back' | 'skate' | 'swim' | 'play' | 'perch' | 'ride'

export interface Beat {
  act: Act
  low: number
  high: number
  face?: boolean
}

export interface Fear {
  readonly home: boolean
  readonly flying: boolean
  readonly heard: number
  readonly roarX: number
  readonly roarZ: number
  readonly x: number
  readonly y: number
  readonly z: number
  over(x: number, z: number, reach: number): boolean
}

export interface Town {
  ground: Ground
  solids: Solids
  finder: Finder
  threat: Threat
  dread: Fear | null
  clutter: Clutter | null
  luck: Luck
  people: Person[]
  near: Person[]
  time: number
  beat: number
  effort: number
  still: boolean
  thud: (person: Person, force: number) => void
  splash: (person: Person, force?: number) => void
}

const HIDDEN = -500.5
const SOLID = 48

export class Person {
  readonly id: number
  readonly actor: Performer
  readonly body: PersonBody = { who: -1, x: REAL, y: HIDDEN, z: REAL, vx: REAL, vz: REAL, radius: 0.3, height: 1.6 }
  home: Home | null = null
  mode: Mode = 'off'
  left = REAL
  step = 0
  age = 0
  spin = REAL
  speed = REAL
  s = REAL
  dir = 1
  lane = REAL
  laneTo = REAL
  laneIn = REAL
  pause = REAL
  rest = REAL
  side = 1
  detour = REAL
  slid = REAL
  stuck = REAL
  ghost = REAL
  jammed = false
  trail: Flat[] | null = null
  leg = 0
  best = Infinity
  idler = REAL
  tries = 0
  goalX = REAL
  goalZ = REAL
  goalY = REAL
  haste = REAL
  fromX = REAL
  fromZ = REAL
  dirX = REAL
  dirZ = REAL
  far = REAL
  wind = REAL
  high = REAL
  base = REAL
  lift = REAL
  air = REAL
  vy = REAL
  turns = REAL
  rolls = REAL
  rolled = REAL
  hits = 0
  script: readonly Beat[] | null = null
  line = 0
  late = REAL
  alarm = REAL
  notice = REAL
  cue: readonly Beat[] | null = null
  cueIn = REAL
  fan = REAL
  next: Mode = 'spot'
  aimX = REAL
  aimZ = REAL
  aimed = false
  cueX = REAL
  cueZ = REAL
  cueAimed = false
  away = false
  peek = REAL
  peekX = REAL
  peekY = REAL
  peekZ = REAL
  dodge = REAL
  yields = REAL
  wary = REAL
  numb = REAL
  stiff = REAL
  skips = 0
  oldX = REAL
  oldZ = REAL
  gradeX = REAL
  gradeZ = REAL
  gradeIn = REAL
  level = 1
  lag = REAL
  row = -1
  shown = true
  fading = false
  unseen = false
  hid = false
  waited = 0
  idle = REAL
  born = REAL
  veil = REAL
  fresh = true
  owed = REAL
  apart = REAL
  cadence = 1
  range = REAL
  worth = REAL

  constructor(id: number, look: Look, seed: number) {
    this.id = id
    this.actor = new Performer(look, seed)
    this.veil = 1
    this.alarm = -1
  }

  get small() {
    const age = this.home?.age
    return age === 'child' || age === 'tot'
  }

  get chaired() {
    const { home, mode } = this
    return home !== null && home.seat >= 0 && !home.lost && (mode === 'spot' || mode === 'perch')
  }

  get seated() {
    return this.mode === 'spot' && this.chaired
  }

  get afloat() {
    return this.actor.look.float
  }

  get kept() {
    return this.home !== null && this.home.stay
  }

  get rooted() {
    return this.home !== null && (this.home.stay || this.home.part !== null)
  }

  get floored() {
    return this.actor.act.low
  }

  lookAt(x: number, y: number, z: number, seconds: number) {
    this.peek = seconds
    this.peekX = x
    this.peekY = y
    this.peekZ = z
  }

  stroll() {
    const { home, actor } = this
    if (actor.act !== GAITS[home!.style]) actor.walk(home!.style)
  }

  publish(dt: number) {
    const { body, actor, mode } = this
    body.vx = dt > 0 ? (actor.x - body.x) / dt : 0
    body.vz = dt > 0 ? (actor.z - body.z) / dt : 0
    body.x = actor.x
    body.y = mode === 'fly' || mode === 'leap' || this.yields > 0 || this.apart > SOLID || this.chaired ? HIDDEN : actor.y
    body.z = actor.z
  }
}
