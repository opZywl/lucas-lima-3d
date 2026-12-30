import type { Vec3Like } from '../../types.ts'
import { ACTS } from '../acting/index.ts'
import { TAU } from './dice.ts'
import { dash, join } from './errands.ts'
import type { Person, Town } from './person.ts'
import { SCRIPTS, type Script } from './scripts.ts'
import { launch, leap } from './stunts.ts'

const { greet, hello, cheer, clap, jive, dance, gasp, laugh, point, photo, jump, scared, cowed, spooked, turned, puffed, cross, crowdGasp, crowdPoint, crowdLaugh, crowdJoy, fanPhoto, fanPoint, fanCheer, fanDance } = SCRIPTS
const CROWD = [crowdGasp, crowdPoint, crowdLaugh, crowdGasp]
const HEARD = 26
const NOISY = 4
const PLACES = 10
const SKYWARD = 62
const COWED = 60
const AUDIBLE = 240
const UNDER = 27
const TALL = 48
const TRIES = 14
const COMES = 32
const EAGER = 20
const ROUND = 7.2
const BESIDE = [0.66, -0.66, 1.08, -1.08, 1.6, -1.6, 2.3, -2.3]
const ABREAST = 1.15
const FLAT = 0.7
const KERB = 13
const STEP = 0.7
export const ELBOW = 0.9

export const calm = (p: Person) => p.mode === 'walk' || p.mode === 'follow' || p.mode === 'play' || (p.mode === 'spot' && !p.seated && !p.actor.act.low && p.home?.pose !== 'dance' && p.home?.pose !== 'fish')

export const cringing = (p: Person) => p.mode === 'react' && p.script === cowed && p.line === 0

export const tell = (p: Person, script: Script, wait: number, x?: number, z?: number) => {
  if (p.cue === cowed) return
  p.cue = script
  p.cueIn = wait
  p.cueAimed = x !== undefined
  if (x === undefined) return
  p.cueX = x
  p.cueZ = z!
}

const gapTo = (p: Person, x: number, z: number) => Math.sqrt((p.actor.x - x) ** 2 + (p.actor.z - z) ** 2)

export const nearest = ({ near }: Town, x: number, z: number, reach: number, most: number, least = 0) =>
  near
    .filter((p) => !p.rooted && calm(p) && gapTo(p, x, z) < reach && gapTo(p, x, z) > least)
    .sort((a, b) => gapTo(a, x, z) - gapTo(b, x, z))
    .slice(0, most)

export const placeIn = (taken: number, angle: number) => {
  const want = Math.round((angle / TAU) * PLACES)
  for (let k = 0; k < PLACES; k++) {
    const place = (((want + (k & 1 ? (k + 1) >> 1 : -(k >> 1))) % PLACES) + PLACES) % PLACES
    if (!(taken & (1 << place))) return place
  }
  return 0
}

export const angleIn = (place: number) => (place / PLACES) * TAU

export class News {
  #town: Town
  #honks = 0
  #last = -9

  constructor(town: Town) {
    this.#town = town
  }

  horn() {
    const { near, threat, luck, time } = this.#town
    this.#honks = time - this.#last < 1.6 ? this.#honks + 1 : 1
    this.#last = time
    for (const p of near) {
      const d = gapTo(p, threat.x, threat.z)
      if (d > HEARD || p.cue || p.mode === 'run') continue
      threat.aim(p.actor.x, p.actor.z)
      const roll = luck()
      const wait = 0.06 + d * 0.006 + luck() * 0.3
      if (d < 7.5 && threat.along > 0 && Math.abs(threat.lateral) < 3) tell(p, jump, 0.03 + luck() * 0.08)
      else if (this.#honks >= NOISY && d < 16) tell(p, p.small ? jive : roll < 0.4 ? cross : roll < 0.7 ? dance : hello, wait)
      else if (roll < (d < 18 ? 0.93 : 0.55)) tell(p, p.small || roll < 0.16 ? hello : greet, wait)
      p.notice = Math.max(p.notice, 2.4)
    }
  }

  boom({ x, z }: { x: number; z: number }, radius: number) {
    const { near, luck, solids } = this.#town
    for (const p of near) {
      if (p.mode === 'fly') continue
      const { actor } = p
      const d = gapTo(p, x, z)
      if (d > 70) continue
      if (p.kept) {
        p.lookAt(x, p.base + 1, z, 3)
        tell(p, scared, 0.05 + d * 0.012, x, z)
        continue
      }
      const dx = d > 0.1 ? (actor.x - x) / d : 1
      const dz = d > 0.1 ? (actor.z - z) / d : 0
      if (d < radius * 1.15) {
        const k = 1 - d / (radius * 1.5)
        if (p.small) leap(this.#town, p, dx, dz, 1.6 + 2 * k, 0.1)
        else launch(this.#town, p, dx * (3 + 6 * k), 5.4 + 3 * k, dz * (3 + 6 * k))
        continue
      }
      p.lookAt(x, p.base + 1, z, 3)
      if (d < radius * 3.2 && calm(p)) {
        const far = 6 + luck() * 4
        const turn = (luck() - 0.5) * 0.8
        const gx = dx * Math.cos(turn) + dz * Math.sin(turn)
        const gz = dz * Math.cos(turn) - dx * Math.sin(turn)
        const open = solids.open(actor.x + gx * 2, p.base, actor.z + gz * 2)
        dash(p, actor.x + (open ? gx : -gz) * far, actor.z + (open ? gz : gx) * far, 'flee', 2.4, puffed)
        continue
      }
      const roll = luck()
      tell(p, roll < 0.3 ? scared : roll < 0.6 ? point : roll < 0.8 ? gasp : laugh, 0.05 + d * 0.012 + luck() * 0.25, x, z)
    }
  }

  crash({ x, z }: { x: number; z: number }, force: number) {
    this.rouse(x, z, 16 + force * 12, 0.65, (p, roll) => (roll < 0.45 ? gasp : roll < 0.8 || p.small ? laugh : point), 0.12)
  }

  wreck({ x, z }: { x: number; z: number }) {
    const { near, luck, threat } = this.#town
    const fans = nearest(this.#town, x, z, 42, 8, 8)
    let taken = 0
    for (const p of near) {
      const d = gapTo(p, x, z)
      if (d > 42) continue
      p.lookAt(x, p.base + 1, z, 6)
      if (!fans.includes(p)) {
        tell(p, luck() < 0.5 ? gasp : point, 0.1 + d * 0.01 + luck() * 0.3, x, z)
        continue
      }
      const place = placeIn(taken, Math.atan2(p.actor.x - x, p.actor.z - z))
      taken |= 1 << place
      const a = angleIn(place) + (luck() - 0.5) * 0.3
      const far = 4.8 + luck() * 1.3
      const gx = x + Math.sin(a) * far
      const gz = z + Math.cos(a) * far
      if (threat.covers(gx, gz, ELBOW)) tell(p, point, 0.2 + luck() * 0.3, x, z)
      else join(p, gx, gz, x, z, CROWD[Math.floor(luck() * CROWD.length)])
    }
  }

  party(reach: number, share = 0.85) {
    const { threat } = this.#town
    this.rouse(threat.x, threat.z, reach, share, (p, roll) => (roll < 0.36 ? cheer : roll < 0.66 ? clap : p.small ? jive : roll < 0.82 ? hello : photo), 0.1)
  }

  topple() {
    const { threat } = this.#town
    this.rouse(threat.x, threat.z, 34, 0.7, (p, roll) => (roll < 0.45 || p.small ? laugh : roll < 0.8 ? gasp : point), 0.1)
  }

  roar({ x, y, z }: Vec3Like) {
    const { near, luck } = this.#town
    for (const p of near) {
      const d = gapTo(p, x, z)
      if (d > AUDIBLE || p.mode === 'fly' || p.home?.part) continue
      p.lookAt(x, y, z, 2.4 + luck() * 1.6)
      if (d < COWED) tell(p, cowed, luck() * 0.4, x, z)
      else if (!p.cue && luck() < 0.6) tell(p, turned, 0.1 + luck() * 0.5, x, z)
    }
  }

  shade() {
    const { near, dread, luck } = this.#town
    if (!dread?.flying) return
    for (const p of near) {
      if (p.home?.part || dread.y - p.base > TALL || gapTo(p, dread.x, dread.z) > UNDER) continue
      if (cringing(p)) p.left = Math.max(p.left, 0.5)
      else tell(p, cowed, luck() * 0.25, dread.x, dread.z)
    }
  }

  hail(x: number, z: number, high: number, seconds: number, glad = false) {
    const { near, luck } = this.#town
    for (const p of near) {
      const d = gapTo(p, x, z)
      if (d > SKYWARD) continue
      const roll = luck()
      p.lookAt(x, p.base + high, z, seconds)
      if (roll < 0.86) tell(p, roll < 0.34 ? point : roll < 0.6 ? gasp : !glad ? spooked : p.small || roll < 0.7 ? hello : photo, luck() * 0.7, x, z)
    }
  }

  court(x: number, z: number) {
    const { near, luck } = this.#town
    let best: Person | null = null
    for (let i = 0; i < TRIES && near.length; i++) {
      const p = near[Math.floor(luck() * near.length)]
      if (p.shown && !p.kept && !p.cue && calm(p) && p.range < (best ? best.range : SKYWARD)) best = p
    }
    if (!best) return
    const roll = luck()
    tell(best, best.small ? (roll < 0.5 ? hello : roll < 0.8 ? jive : cheer) : roll < 0.4 ? hello : roll < 0.6 ? cheer : roll < 0.78 ? dance : roll < 0.9 ? jive : photo, 0, x, z)
  }

  flock(most: number) {
    const { near, threat, luck, solids } = this.#town
    const { x, y, z, fx, fz } = threat
    const road = solids.paved(x, z)
    const round = road ? KERB : ROUND
    let here = 0
    let guest: Person | null = null
    let best = COMES
    for (const p of near) {
      const { actor } = p
      const bound = this.#bound(p)
      const d = gapTo(p, x, z)
      if (bound || d < round) here += bound || (actor.x - x) * fx + (actor.z - z) * fz > 0.5 ? 1 : 0
      else if (d < best && p.fan < EAGER && !p.rooted && !p.cue && p.mode !== 'play' && calm(p) && Math.abs(p.base - y) < FLAT * 2) {
        guest = p
        best = d
      }
    }
    if (!guest || here >= most) return
    const from = Math.atan2(guest.actor.x - x, guest.actor.z - z) - Math.atan2(fx, fz)
    const side = Math.sin(from) < 0 ? 1 : 0
    for (let i = 0; i < BESIDE.length; i++) {
      const a = BESIDE[i ^ side]
      const wayX = fx * Math.cos(a) + fz * Math.sin(a)
      const wayZ = fz * Math.cos(a) - fx * Math.sin(a)
      let far = 4.9 + luck() * 1.2
      while (road && far < KERB && solids.paved(x + wayX * (far - STEP), z + wayZ * (far - STEP))) far += STEP
      const gx = x + wayX * far
      const gz = z + wayZ * far
      const gy = solids.floor(gx, gz, y + 0.4)
      if (far >= KERB || solids.paved(gx, gz) || Math.abs(gy - y) > FLAT || !solids.roomy(gx, gy, gz, 0.32) || this.#claimed(gx, gz)) continue
      guest.fan = 45 + luck() * 45
      const roll = luck()
      join(guest, gx, gz, x, z, guest.small ? fanCheer : roll < 0.42 ? fanPhoto : roll < 0.68 ? fanPoint : roll < 0.86 ? fanCheer : fanDance)
      return
    }
  }

  #bound(p: Person) {
    const { threat } = this.#town
    return p.mode === 'run' && p.aimed && Math.abs(p.aimX - threat.x) + Math.abs(p.aimZ - threat.z) < 2
  }

  #claimed(x: number, z: number) {
    for (const p of this.#town.near) {
      const bound = this.#bound(p)
      if (Math.abs((bound ? p.goalX : p.actor.x) - x) + Math.abs((bound ? p.goalZ : p.actor.z) - z) < ABREAST) return true
    }
    return false
  }

  applaud(x: number, z: number) {
    this.rouse(x, z, 75, 0.95, (p, roll) => (roll < 0.7 ? crowdJoy : p.small ? jive : clap), 0.05)
  }

  rouse(x: number, z: number, reach: number, share: number, pick: (p: Person, roll: number) => Script, wait: number) {
    const { near, luck } = this.#town
    for (const p of near) {
      const d = gapTo(p, x, z)
      if (d > reach || p.cue || p.mode === 'run') continue
      p.lookAt(x, p.base + 1, z, 2.6)
      if (luck() < share) tell(p, pick(p, luck()), wait + d * 0.012 + luck() * 0.45, x, z)
    }
  }
}

export const softly = (script: Script) => {
  const { act } = script[0]
  return act === ACTS.cheer || act === ACTS.bigWave ? ACTS.greet : act === ACTS.startle ? ACTS.gasp : act
}
