import { GAITS, Performer, type Act } from '../acting/index.ts'
import type { Look } from '../draw/wardrobe.ts'
import type { PersonBody } from '../types.ts'
import type { Ground } from '../../types.ts'
import type { Luck } from './dice.ts'
import type { Home } from './homes.ts'
import type { Solids } from './solids.ts'
import type { Threat } from './threat.ts'

export type Mode = 'off' | 'spot' | 'walk' | 'follow' | 'react' | 'leap' | 'fly' | 'run' | 'back' | 'skate' | 'swim' | 'play' | 'perch'

export interface Beat {
  act: Act
  low: number
  high: number
  face?: boolean
}

export interface Town {
  ground: Ground
  solids: Solids
  threat: Threat
  luck: Luck
  people: Person[]
  near: Person[]
  time: number
  beat: number
  still: boolean
  thud: (person: Person, force: number) => void
  splash: (person: Person) => void
}

const HIDDEN = -500

export class Person {
  readonly id: number
  readonly actor: Performer
  readonly body: PersonBody = { x: 0, y: HIDDEN, z: 0, vx: 0, vz: 0, radius: 0.3, height: 1.6 }
  home: Home | null = null
  mode: Mode = 'off'
  left = 0
  step = 0
  age = 0
  spin = 0
  speed = 0
  s = 0
  dir = 1
  lane = 0
  laneTo = 0
  laneIn = 0
  pause = 0
  rest = 0
  side = 1
  detour = 0
  stuck = 0
  ghost = 0
  goalX = 0
  goalZ = 0
  goalY = 0
  haste = 0
  fromX = 0
  fromZ = 0
  dirX = 0
  dirZ = 0
  far = 0
  wind = 0
  high = 0
  base = 0
  lift = 0
  air = 0
  vy = 0
  turns = 0
  rolls = 0
  rolled = 0
  hits = 0
  script: readonly Beat[] | null = null
  line = 0
  late = 0
  alarm = -1
  notice = 0
  cue: readonly Beat[] | null = null
  cueIn = 0
  fan = 0
  next: Mode = 'spot'
  aimX = 0
  aimZ = 0
  aimed = false
  away = false
  peek = 0
  peekX = 0
  peekY = 0
  peekZ = 0
  dodge = 0
  yields = 0
  oldX = 0
  oldZ = 0
  gradeX = 0
  gradeZ = 0
  gradeIn = 0
  level = 1
  lag = 0
  seen = -9
  inView = false
  distance = 0
  born = 0
  fresh = true
  owed = 0

  constructor(id: number, look: Look, seed: number) {
    this.id = id
    this.actor = new Performer(look, seed)
  }

  get small() {
    const age = this.home?.age
    return age === 'child' || age === 'tot'
  }

  get seated() {
    return this.mode === 'spot' && this.home !== null && this.home.seat >= 0
  }

  get floored() {
    return this.actor.act.low === true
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
    body.y = mode === 'fly' || mode === 'leap' || this.yields > 0 ? HIDDEN : actor.y
    body.z = actor.z
  }
}
