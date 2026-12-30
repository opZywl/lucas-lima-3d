import { ACTS, DANCES, type Act } from '../acting/index.ts'
import { clamp, type Luck } from './dice.ts'
import type { Beat, Person, Town } from './person.ts'

const beat = (act: Act, low: number, high = low, face = false): Beat => ({ act, low, high, face })
const { chill, landing, scold, laugh, startle, duck, plop, daze, shake, rise, dust, gasp, photo, point, cheer, clap, greet, bigWave, shrug, look, ponder, dodgeStep, phone, shift, stretch } = ACTS

const FALL = [beat(plop, 0.5), beat(daze, 1.6, 2.5), beat(shake, 0.9), beat(rise, 0.78)]

export const SCRIPTS = {
  scolded: [beat(landing, 0.42), beat(scold, 1.9, 2.8, true)],
  amused: [beat(landing, 0.42), beat(laugh, 1.7, 2.6, true)],
  relieved: [beat(landing, 0.5), beat(shake, 0), beat(dodgeStep, 0.9, 1.3, true), beat(shrug, 1.4, 1.4, true)],
  thrilled: [beat(landing, 0.36), beat(cheer, 1.86, 2.5, true)],
  angry: [...FALL, beat(scold, 2, 3, true), beat(dust, 1, 1.4)],
  merry: [...FALL, beat(laugh, 1.8, 2.8, true), beat(dust, 0.9, 1.3)],
  again: [...FALL, beat(cheer, 1.86, 2.5, true), beat(dust, 0.8, 1.1)],
  slipped: [beat(plop, 0.5), beat(shake, 0.86), beat(rise, 0.78), beat(laugh, 1.3, 2)],
  jump: [beat(startle, 1.25, 1.5, true)],
  scared: [beat(startle, 1.2, 1.4, true), beat(gasp, 1.2, 2, true)],
  cowed: [beat(duck, 1.5, 2.7, true), beat(look, 1, 1.6, true), beat(chill, 1.2, 2.2, true)],
  spooked: [beat(startle, 0.9, 1.1, true), beat(look, 1.2, 2, true), beat(chill, 1.4, 2.4, true)],
  turned: [beat(look, 1.8, 2.8, true)],
  gasp: [beat(gasp, 1.6, 2.8, true)],
  laugh: [beat(laugh, 1.8, 3, true)],
  point: [beat(point, 2.2, 3.2, true)],
  photo: [beat(photo, 5, 6.2, true)],
  cheer: [beat(cheer, 1.86, 3.7, true)],
  clap: [beat(clap, 2.2, 3.8, true)],
  greet: [beat(greet, 1.9, 2.7, true)],
  hello: [beat(bigWave, 1.9, 2.6, true)],
  shrug: [beat(shrug, 1.4, 1.4, true)],
  dance: [beat(DANCES[0], 2.6, 4, true)],
  jive: [beat(DANCES[3], 2.6, 4, true)],
  step: [beat(dodgeStep, 0.8, 1.1, true)],
  crowdGasp: [beat(gasp, 1.6, 2.4, true), beat(photo, 5, 6.2, true)],
  crowdPoint: [beat(point, 2.4, 3.2, true), beat(ponder, 2.5, 4, true)],
  crowdLaugh: [beat(gasp, 1.1, 1.6, true), beat(laugh, 2.4, 4, true)],
  crowdJoy: [beat(cheer, 2.4, 3.7, true), beat(clap, 2.2, 3.8, true), beat(bigWave, 1.9, 2.6, true), beat(cheer, 1.86, 3.7, true)],
  crowdSky: [beat(point, 2.2, 3.2, true), beat(photo, 5, 6.2, true), beat(cheer, 1.86, 3.7, true), beat(clap, 2, 3, true)],
  crowdParty: [beat(DANCES[0], 4, 6, true), beat(cheer, 1.86, 2.5, true), beat(DANCES[3], 4, 6, true), beat(clap, 2, 3, true)],
  fanPhoto: [beat(bigWave, 1.6, 2.2, true), beat(photo, 2.8, 3.8, true), beat(cheer, 1.86, 2.5, true), beat(photo, 2.8, 3.8, true), beat(greet, 1.9, 2.7, true), beat(laugh, 1.6, 2.4, true)],
  fanPoint: [beat(point, 2.2, 3.2, true), beat(laugh, 1.6, 2.6, true), beat(ponder, 2.2, 3, true), beat(greet, 1.9, 2.7, true), beat(clap, 2, 3, true)],
  fanCheer: [beat(bigWave, 1.9, 2.6, true), beat(cheer, 1.86, 3.7, true), beat(DANCES[3], 3.4, 5, true), beat(clap, 2.2, 3.4, true), beat(cheer, 1.86, 2.5, true)],
  fanDance: [beat(cheer, 1.86, 2.5, true), beat(DANCES[0], 4, 6, true), beat(photo, 2.8, 3.6, true), beat(DANCES[3], 3, 5, true)],
  puffed: [beat(gasp, 1.4, 2, true), beat(look, 1.2, 2.2, true)],
  cross: [beat(scold, 2, 3, true)],
  bonk: [beat(shake, 0.86), beat(laugh, 1.2, 1.9)],
  robbed: [beat(startle, 1.1, 1.3), beat(shrug, 1.4), beat(ponder, 2, 3.4)],
  freeze: [beat(chill, 5, 9)],
  linger: [beat(look, 3, 5), beat(ponder, 3, 5), beat(phone, 6, 10), beat(shift, 3, 5)],
  fidget: [beat(look, 3, 5), beat(shift, 3, 5), beat(stretch, 6.3), beat(look, 3, 5)],
  snowed: [beat(gasp, 0.7, 0.9), beat(shake, 0.86), beat(laugh, 1, 1.7)]
} satisfies Record<string, Beat[]>

export type Script = readonly Beat[]

const cue = (town: Town, p: Person) => {
  const { act, low, high } = p.script![p.line]
  p.left = low + (high - low) * town.luck()
  p.actor.again(act, p.left)
}

export const perform = (town: Town, p: Person, script: Script) => {
  p.mode = 'react'
  p.script = script
  p.line = 0
  p.rest = 0
  p.aimed = false
  p.actor.layer(null)
  while (p.line < script.length - 1 && script[p.line].high <= 0) p.line++
  cue(town, p)
}

export const proceed = (town: Town, p: Person, dt: number) => {
  p.left -= dt
  if (p.left > 0) return true
  do p.line++
  while (p.line < p.script!.length && p.script![p.line].high <= 0)
  if (p.line >= p.script!.length) return false
  cue(town, p)
  return true
}

const drop = (value: number, amount: number) => Math.sign(value) * Math.max(0, Math.abs(value) - amount)

export const slide = (town: Town, p: Person, dt: number, brake: number) => {
  const size = Math.sqrt(p.dirX * p.dirX + p.dirZ * p.dirZ)
  if (size < 0.02) {
    p.dirX = p.dirZ = 0
    return
  }
  const { actor } = p
  const x = actor.x + p.dirX * dt
  const z = actor.z + p.dirZ * dt
  if (town.solids.open(x, p.base, z)) {
    actor.x = x
    actor.z = z
  } else {
    p.dirX *= -0.3
    p.dirZ *= -0.3
  }
  const k = clamp((brake * dt) / size, 0, 1)
  p.dirX = drop(p.dirX, Math.abs(p.dirX) * k)
  p.dirZ = drop(p.dirZ, Math.abs(p.dirZ) * k)
}

export const temper = (p: Person, luck: Luck): 'angry' | 'merry' | 'again' => {
  if (p.small) return 'again'
  const roll = luck() + (p.home?.age === 'elder' ? -0.2 : 0) + (p.home?.age === 'teen' ? 0.25 : 0)
  return roll < 0.52 ? 'angry' : 'merry'
}
