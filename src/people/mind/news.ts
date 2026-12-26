import { ACTS } from '../acting/index.ts'
import type { GameEvents } from '../../types.ts'
import { dash } from './errands.ts'
import type { Person, Town } from './person.ts'
import { SCRIPTS, type Script } from './scripts.ts'
import { launch, leap } from './stunts.ts'

const { greet, hello, cheer, clap, jive, dance, gasp, laugh, point, photo, jump, scared, puffed, cross, shrug, crowdGasp, crowdPoint, crowdLaugh } = SCRIPTS
const CROWD = [crowdGasp, crowdPoint, crowdLaugh, crowdGasp]
const HEARD = 26
const NOISY = 4

export const calm = (p: Person) => p.mode === 'walk' || p.mode === 'follow' || p.mode === 'play' || (p.mode === 'spot' && !p.seated && p.actor.act.low !== true && p.home?.pose !== 'dance' && p.home?.pose !== 'fish')

const tell = (p: Person, script: Script, wait: number, x?: number, z?: number) => {
  p.cue = script
  p.cueIn = wait
  p.aimed = x !== undefined
  if (x === undefined) return
  p.aimX = x
  p.aimZ = z!
}

const gapTo = (p: Person, x: number, z: number) => Math.sqrt((p.actor.x - x) ** 2 + (p.actor.z - z) ** 2)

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
      if (d > HEARD || p.cue) continue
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
    const { near, luck } = this.#town
    let count = 0
    const start = luck() * 6.28
    for (const p of near) {
      const d = gapTo(p, x, z)
      if (d > 42) continue
      p.lookAt(x, p.base + 1, z, 6)
      if (d > 8 && calm(p) && count < 8) {
        const a = start + count * 0.785 + luck() * 0.3
        const far = 4.8 + luck() * 1.3
        dash(p, x + Math.sin(a) * far, z + Math.cos(a) * far, p.small ? 'skip' : 'jog', 14, CROWD[Math.floor(luck() * CROWD.length)])
        count++
      } else tell(p, luck() < 0.5 ? gasp : point, 0.1 + d * 0.01 + luck() * 0.3, x, z)
    }
  }

  party(reach: number, share = 0.85) {
    const { threat } = this.#town
    this.rouse(threat.x, threat.z, reach, share, (p, roll) => (roll < 0.36 ? cheer : roll < 0.66 ? clap : p.small ? jive : roll < 0.82 ? hello : photo), 0.1)
  }

  happening(state: GameEvents['happening']['state']) {
    const { threat } = this.#town
    if (state === 'won') return this.party(80)
    const pick = (p: Person, roll: number) => (state === 'lost' ? shrug : state === 'soon' ? (roll < 0.5 ? gasp : point) : roll < 0.45 ? cheer : roll < 0.75 ? (p.small ? jive : photo) : point)
    if (state !== 'end') this.rouse(threat.x, threat.z, 70, 0.7, pick, 0.2)
  }

  rouse(x: number, z: number, reach: number, share: number, pick: (p: Person, roll: number) => Script, wait: number) {
    const { near, luck } = this.#town
    for (const p of near) {
      const d = gapTo(p, x, z)
      if (d > reach || p.cue) continue
      p.lookAt(x, p.base + 1, z, 2.6)
      if (luck() < share) tell(p, pick(p, luck()), wait + d * 0.012 + luck() * 0.45, x, z)
    }
  }
}

export const softly = (script: Script) => {
  const { act } = script[0]
  return act === ACTS.cheer || act === ACTS.bigWave ? ACTS.greet : act === ACTS.startle ? ACTS.gasp : act
}
