import type { GameEvents } from '../../types.ts'
import { dash, join } from './errands.ts'
import { angleIn, calm, ELBOW, nearest, placeIn, tell } from './news.ts'
import type { Person, Town } from './person.ts'
import { SCRIPTS, type Script } from './scripts.ts'
import { REAL } from '../real.ts'

type State = GameEvents['happening']['state']
type Place = { x: number; y: number; z: number } | null

interface Mood {
  high: number
  soon: Script[]
  start: Script[]
  during: Script[]
  crowd?: Script[]
  flee?: number
}

const { gasp, point, cheer, clap, photo, dance, jive, hello, laugh, scared, freeze, puffed, shrug, crowdJoy, crowdSky, crowdParty, crowdPoint, crowdLaugh } = SCRIPTS

const joy: Mood = { high: 5, soon: [point, gasp, cheer], start: [cheer, clap, hello, jive], during: [cheer, clap, point, photo, hello], crowd: [crowdJoy, crowdJoy, crowdSky] }
const sky: Mood = { high: 16, soon: [point, gasp], start: [cheer, point, photo], during: [photo, cheer, clap, point], crowd: [crowdSky, crowdSky, crowdJoy] }
const terror: Mood = { high: 12, soon: [gasp, point, scared], start: [scared, gasp], during: [scared, gasp, puffed, point], flee: 30 }

const MOODS: Record<string, Mood> = {
  balloons: joy,
  fireworks: sky,
  meteors: { ...sky, high: 14 },
  sleigh: { ...joy, high: 9 },
  party: { ...joy, high: 2, start: [dance, jive, cheer], during: [dance, jive, clap, cheer], crowd: [crowdParty] },
  treasure: { ...joy, high: 1, start: [point, photo, cheer], during: [point, photo, clap], crowd: [crowdPoint, crowdJoy] },
  sheep: { ...joy, high: 1, soon: [point, laugh], start: [laugh, point], during: [laugh, photo, point], crowd: [crowdLaugh, crowdPoint] },
  bombs: terror,
  tornado: terror,
  boulder: { ...terror, high: 3 },
  storm: { high: 12, soon: [gasp, point], start: [scared, freeze], during: [freeze, scared, gasp] },
  blizzard: { high: 8, soon: [gasp, freeze], start: [freeze], during: [freeze, freeze, laugh] }
}

const EAR = 62
const CROWD = 10
const WALK = 34
const MEETINGS = [
  [11, 6.4],
  [14, 6.4],
  [17, 6.4],
  [6, 7.6],
  [20, 6.4],
  [9, 10],
  [2, 8.4]
]
const EYES = 1.3
const PAUSE = 0.75
const LONGEST = 90

export class Shows {
  #town: Town
  #mood: Mood | null = null
  #left = REAL
  #next = REAL
  #place: Place = null

  constructor(town: Town) {
    this.#town = town
  }

  hear(id: string, state: State, place: Place) {
    const mood = MOODS[id] ?? joy
    const live = state === 'soon' || state === 'start'
    this.#mood = live ? mood : null
    this.#place = place && { x: place.x, y: place.y, z: place.z }
    this.#left = LONGEST
    this.#next = 3
    if (state === 'end') return
    if (state === 'won') this.#all(id === 'party' ? [dance, jive, cheer] : [cheer, clap, jive, hello], 1, 0.95)
    else if (state === 'lost') this.#all([shrug, shrug, laugh], 1, 0.7)
    else this.#all(mood[state], mood.high, 0.75)
    if (state === 'start' && mood.crowd) this.#gather(mood.crowd)
    if (state === 'start' && mood.flee) this.#scatter(mood.flee)
  }

  update(dt: number) {
    const mood = this.#mood
    if (!mood) return
    this.#left -= dt
    if (this.#left <= 0) this.#mood = null
    this.#next -= dt
    if (this.#next > 0) return
    const { near, luck, threat } = this.#town
    this.#next = PAUSE * (0.6 + luck())
    if (!near.length) return
    const p = near[Math.floor(luck() * near.length)]
    if (p.cue || !p.shown || !calm(p) || Math.abs(p.actor.x - threat.x) + Math.abs(p.actor.z - threat.z) > EAR) return
    this.#look(p, mood.high, 2.8)
    if (mood.flee && luck() < 0.4) this.#flee(p, threat.x, threat.z)
    else this.#say(p, mood.during, 0)
  }

  #look(p: Person, high: number, seconds: number) {
    const { threat } = this.#town
    const spot = this.#place
    p.lookAt(spot?.x ?? threat.x, (spot ? spot.y : p.base) + high, spot?.z ?? threat.z, seconds)
  }

  #say(p: Person, scripts: Script[], wait: number) {
    const spot = this.#place
    tell(p, scripts[Math.floor(this.#town.luck() * scripts.length)], wait, spot?.x, spot?.z)
  }

  #all(scripts: Script[], high: number, share: number) {
    const { near, luck, threat } = this.#town
    for (const p of near) {
      const d = Math.abs(p.actor.x - threat.x) + Math.abs(p.actor.z - threat.z)
      if (d > EAR * 1.4 || p.cue || p.mode === 'run') continue
      this.#look(p, high, 3.4)
      if (luck() < share) this.#say(p, scripts, 0.15 + d * 0.01 + luck() * 0.7)
    }
  }

  #flee(p: Person, x: number, z: number) {
    if (p.kept) return tell(p, scared, 0.1, x, z)
    const { luck, solids } = this.#town
    const { actor } = p
    const away = Math.atan2(actor.x - x, actor.z - z)
    for (let i = 0; i < 6; i++) {
      const a = away + (luck() - 0.5) * (0.8 + i * 0.7)
      const far = 7 + luck() * 5
      const gx = actor.x + Math.sin(a) * far
      const gz = actor.z + Math.cos(a) * far
      if (!solids.open(gx, p.base, gz) || !solids.open((actor.x + gx) / 2, p.base, (actor.z + gz) / 2)) continue
      p.cue = null
      return dash(p, gx, gz, 'flee', 3.4, luck() < 0.5 ? puffed : scared)
    }
  }

  #scatter(reach: number) {
    const { near, luck, threat } = this.#town
    const { x, z } = this.#place ?? threat
    for (const p of near) if (calm(p) && luck() < 0.6 && Math.abs(p.actor.x - x) + Math.abs(p.actor.z - z) < reach) this.#flee(p, x, z)
  }

  #seen(x: number, y: number, z: number) {
    const { threat, solids } = this.#town
    const steps = Math.ceil(Math.hypot(x - threat.x, z - threat.z) / 0.5)
    for (let i = 1; i < steps; i++) {
      const k = i / steps
      if (solids.inside(threat.x + (x - threat.x) * k, threat.y + (y - threat.y) * k + EYES, threat.z + (z - threat.z) * k)) return false
    }
    return true
  }

  #meeting(out: { x: number; z: number; toX: number; toZ: number }) {
    const { threat, solids, ground } = this.#town
    const spot = this.#place
    if (spot && Math.abs(spot.x - threat.x) + Math.abs(spot.z - threat.z) < EAR) {
      out.x = out.toX = spot.x
      out.z = out.toZ = spot.z
      return true
    }
    const { tx, tz } = threat
    const count = MEETINGS.length * 2
    for (let i = 0; i < count * 2; i++) {
      const [ahead, wide] = MEETINGS[(i % count) >> 1]
      const aside = i & 1 ? -wide : wide
      const x = threat.x + tx * ahead - tz * aside
      const z = threat.z + tz * ahead + tx * aside
      const y = ground.height(x, z)
      if (Math.abs(y - threat.y) > 2 || !solids.open(x, y, z) || !solids.open(x + 1.6, y, z) || !solids.open(x - 1.6, y, z)) continue
      if (i < count && !this.#seen(x, y, z)) continue
      out.x = x
      out.z = z
      out.toX = threat.x + tx * ahead * 0.4
      out.toZ = threat.z + tz * ahead * 0.4
      return true
    }
    return false
  }

  #gather(scripts: Script[]) {
    const { luck, solids, ground, threat } = this.#town
    const at = { x: REAL, z: REAL, toX: REAL, toZ: REAL }
    if (!this.#meeting(at)) return
    const ring = at.x === at.toX && at.z === at.toZ
    const front = ring ? 0 : Math.atan2(at.toX - at.x, at.toZ - at.z)
    const fans = nearest(this.#town, at.x, at.z, WALK, CROWD)
    let taken = 0
    for (let i = 0; i < fans.length; i++) {
      const p = fans[i]
      const deep = i >= 5 ? 1.15 : 0
      const place = ring ? placeIn(taken, Math.atan2(p.actor.x - at.x, p.actor.z - at.z)) : 0
      taken |= 1 << place
      const a = ring ? angleIn(place) : front + Math.PI
      const side = ((i % 5) - 2 + (deep ? 0.5 : 0)) * 0.92
      const x = ring ? at.x + Math.sin(a) * (4.4 + (i & 1)) : at.x + Math.cos(front) * side + Math.sin(a) * deep
      const z = ring ? at.z + Math.cos(a) * (4.4 + (i & 1)) : at.z - Math.sin(front) * side + Math.cos(a) * deep
      if (!solids.open(x, ground.height(x, z), z) || threat.covers(x, z, ELBOW)) continue
      p.cue = null
      join(p, x, z, at.toX, at.toZ, scripts[Math.floor(luck() * scripts.length)])
      this.#look(p, 1, 5)
    }
  }
}
