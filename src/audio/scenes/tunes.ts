import { Dice, soften } from '../synth/parts.ts'
import { yard } from './crowd.ts'
import { blank, breathe, dark, type Data, fill, ping, RATE, scale, type Scene } from './drops.ts'

type Partial = readonly [number, number, number]
type Note = readonly [number, number]

export interface Tune {
  root: number
  step: number
  bar: number
  bars: number
  sound: readonly Partial[]
  ring: number
  lead: readonly Note[]
  bass: readonly number[]
  beats: readonly number[]
  drum: readonly number[]
  tick: readonly number[]
  chord: readonly number[]
}

export const STEPS = [0, 2, 4, 7, 9]
const HUSH = -1

export const TUNES: Record<string, Tune> = {
  lucas: {
    root: 311.13,
    step: 60 / 84 / 2,
    bar: 8,
    bars: 7,
    sound: [[1, 1, 1], [2, 0.16, 0.6], [3, 0.24, 0.4], [5, 0.08, 0.25]],
    ring: 0.42,
    lead: [[3, 2], [3, 4], [2, 3], [3, 1], [1, 3], [4, 5], [2, 4], [3, 6], [1, 5], [2, 2], [5, 3], [1, HUSH], [2, 1], [1, 4], [2, 2], [3, 5], [2, 3], [4, 0]],
    bass: [0, 3, 4, 3, 4, 0],
    beats: [0, 5],
    drum: [0, 3],
    tick: [2, 6],
    chord: [3, 7]
  },
  natal: {
    root: 349.23,
    step: 60 / 106,
    bar: 3,
    bars: 10,
    sound: [[2, 1, 1], [4.02, 0.3, 0.6], [5.52, 0.26, 0.4], [10.4, 0.1, 0.16]],
    ring: 0.55,
    lead: [[1, 4], [1, 2], [1, 5], [2, 3], [1, 1], [1, 2], [2, 6], [3, 4], [1, 3], [1, 5], [1, 1], [2, 4], [1, 0], [1, 6], [1, 3], [1, 2], [3, 0]],
    bass: [0, 3, 4, 1, 3, 4, 3, 0],
    beats: [0],
    drum: [0],
    tick: [1, 2],
    chord: [1, 2]
  },
  praia: {
    root: 293.66,
    step: 60 / 128 / 2,
    bar: 8,
    bars: 9,
    sound: [[1, 1, 1], [2, 0.5, 0.7], [3, 0.3, 0.5], [4, 0.16, 0.4], [6, 0.08, 0.25]],
    ring: 0.24,
    lead: [[1, 2], [2, 4], [1, 3], [2, 6], [2, 4], [1, HUSH], [2, 5], [1, 3], [4, 1], [1, 2], [2, 5], [1, 4], [2, 7], [2, 5], [1, HUSH], [2, 6], [1, 4], [4, 3], [2, 1], [1, 3], [2, 6], [3, 5], [1, HUSH], [2, 2], [1, 4], [2, 1], [2, 3], [1, 5], [2, 1], [1, 3], [2, 4], [2, 2], [6, 0]],
    bass: [0, 1, 4, 3, 1, 4, 3, 0],
    beats: [0, 3],
    drum: [0, 5],
    tick: [0, 1, 2, 3, 4, 5, 6, 7],
    chord: [3, 6]
  }
}

const pitch = (root: number, degree: number) => root * 2 ** ((STEPS[degree % 5] + 12 * Math.floor(degree / 5)) / 12)

const strike = async (out: Data, at: number, hz: number, { sound, ring }: Tune, loud: number) => {
  for (const [ratio, level, long] of sound) {
    if (hz * ratio > 9000) continue
    ping(out, at, hz * ratio, ring * long * (440 / hz) ** 0.3, loud * level, 60)
    await breathe()
  }
}

const thump = (out: Data, at: number, loud: number) => {
  const from = Math.floor(at * RATE)
  let turns = 0
  for (let i = 0; i < 4800; i++) {
    turns += (95 + 110 * Math.exp(-i / 500)) / RATE
    out[(from + i) % out.length] += Math.sin(turns * Math.PI * 2) * loud * Math.exp(-i / 1300) * Math.min(1, i / 40)
  }
}

const brush = (out: Data, dice: Dice, at: number, loud: number) => {
  const from = Math.floor(at * RATE)
  const thin = dark(4200, 1.1)
  for (let i = 0; i < 1900; i++) {
    thin.step(dice.noise())
    out[(from + i) % out.length] += thin.band * loud * Math.exp(-i / 420) * Math.min(1, i / 90)
  }
}

export const played = async (region = 'lucas'): Promise<Scene> => {
  const tune = TUNES[region] ?? TUNES.lucas
  const { root, step, bar, bars, lead, bass, beats, drum, tick, chord } = tune
  const dry = blank(step * bar * bars)
  const dice = new Dice(271)
  let at = 0
  for (const [long, degree] of lead) {
    if (degree !== HUSH) await strike(dry, (at + 0.02 * dice.unit()) * step, pitch(root, degree), tune, 0.5 + 0.08 * dice.noise() + (at % bar === 0 ? 0.1 : 0))
    at += long
  }
  for (let k = 0; k < bass.length; k++) {
    const low = pitch(root / 2, bass[k])
    const from = k * bar
    for (const beat of beats) await strike(dry, (from + beat) * step, low, tune, 0.3)
    for (const beat of chord) await strike(dry, (from + beat) * step, pitch(root, bass[k] + 2), tune, 0.1)
    for (const beat of drum) thump(dry, (from + beat) * step, 0.42)
    for (const beat of tick) brush(dry, dice, (from + beat) * step, beat % 2 ? 0.2 : 0.12)
  }
  const [floor, box, lid] = [dark(230), dark(1050, 1.2), dark(5200)]
  const count = dry.length
  const small = await fill(blank(count / RATE), (i) => {
    floor.step(dry[(i + count) % count])
    box.step(floor.high)
    return lid.step(soften((floor.high + box.band * 0.35) * 1.5))
  })
  return { bed: await scale(await yard(small, 5200, true), 0.1) }
}
