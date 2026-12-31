import { rest } from '../../core/rest.ts'
import { Dice, Filter, wave } from '../synth/parts.ts'

export const RATE = 24000
export type Data = Float32Array<ArrayBuffer>

export interface Scene {
  bed: Data
  asides?: Data[]
}

export const SLICE = 2400
const WARM = 48000

export const breathe = async () => {
  const pause = rest()
  if (pause) await pause
}

export const blank = (seconds: number): Data => new Float32Array(Math.round(RATE * seconds))
export const wait = (dice: Dice, rate: number) => -Math.log(1 - dice.unit()) / rate
export const some = (dice: Dice, low: number, high: number) => low + (high - low) * dice.unit()

export const fill = async (out: Data, step: (i: number) => number, warm = WARM) => {
  for (let i = -warm; i < out.length; i++) {
    const x = step(i)
    if (i >= 0) out[i] += x
    if (i % SLICE === 0) await breathe()
  }
  return out
}

export const drop = (out: Data, at: number, hz: number, loud: number, rise = 0.1) => {
  const size = 3 / hz
  const damp = 0.13 / size + 0.0072 * size ** -1.5
  const from = Math.floor(at * RATE)
  const long = Math.min(out.length, Math.ceil((RATE * 6) / damp))
  const fall = Math.exp(-damp / RATE)
  const bend = (rise * damp) / RATE
  let level = loud
  let turns = 0
  for (let i = 0; i < long; i++) {
    out[(from + i) % out.length] += wave(turns) * level * Math.min(1, i / 10)
    turns += (hz / RATE) * (1 + bend * i)
    level *= fall
  }
}

export const ping = (out: Data, at: number, hz: number, ring: number, loud: number, soft = 8) => {
  const from = Math.floor(at * RATE)
  const long = Math.min(out.length, Math.ceil(RATE * ring * 7))
  const fall = Math.exp(-1 / (ring * RATE))
  let level = loud
  for (let i = 0; i < long; i++) {
    out[(from + i) % out.length] += wave((hz / RATE) * i) * level * Math.min(1, i / soft)
    level *= fall
  }
}

export const scale = async (out: Data, level: number) => {
  let sum = 0
  await breathe()
  for (let i = 0; i < out.length; i++) sum += out[i] * out[i]
  await breathe()
  const gain = level / Math.sqrt(sum / out.length)
  for (let i = 0; i < out.length; i++) out[i] *= gain
  return out
}

export const cap = (out: Data, peak: number) => {
  let most = 0
  for (let i = 0; i < out.length; i++) most = Math.max(most, Math.abs(out[i]))
  for (let i = 0; i < out.length; i++) out[i] *= peak / most
  return out
}

export const dark = (hz: number, q?: number) => new Filter(RATE, hz, q)
