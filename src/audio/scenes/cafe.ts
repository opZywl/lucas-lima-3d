import { clamp, Dice } from '../synth/parts.ts'
import { gather, yard } from './crowd.ts'
import { blank, breathe, cap, dark, type Data, fill, ping, RATE, scale, some, type Scene } from './drops.ts'

const SECONDS = 11
const VOICES = 4
const MODES = [[1, 1, 1], [1.62, 0.55, 0.7], [2.41, 0.4, 0.45], [3.37, 0.22, 0.3]] as const

const clink = (out: Data, dice: Dice, at: number, hz: number, ring: number, loud: number) => {
  for (const [ratio, level, long] of MODES) ping(out, at, hz * ratio * some(dice, 0.99, 1.01), ring * long, loud * level * some(dice, 0.7, 1))
  ping(out, at, hz * 0.31, 0.012, loud * 0.6)
}

const saucer = async (seed: number, hz: number) => {
  const dice = new Dice(seed)
  const out = blank(0.95)
  let [at, loud, gap] = [0.01, 1, some(dice, 0.06, 0.085)]
  for (let i = 0; i < 4; i++) {
    clink(out, dice, at, hz * (i % 2 ? 1.19 : 1), 0.07, loud)
    at += gap
    gap *= 0.62
    loud *= 0.5
    await breathe()
  }
  return cap(await yard(out, 6500, false), 0.5)
}

const stir = async (seed: number, hz: number, turns: number) => {
  const dice = new Dice(seed)
  const out = blank(turns * 0.26 + 1.3)
  let at = 0.02
  for (let i = 0; i < turns; i++) {
    clink(out, dice, at, hz * (i % 2 ? 1.07 : 1) * (1 + 0.012 * i), 0.034, some(dice, 0.3, 0.55))
    at += some(dice, 0.2, 0.27)
    await breathe()
  }
  for (let i = 0; i < 2; i++) clink(out, dice, (at += 0.15), hz * 1.32, 0.09, 0.8 - 0.15 * i)
  clink(out, dice, at + 0.42, hz * 0.8, 0.06, 0.6)
  return cap(await yard(out, 6500, false), 0.36)
}

const steam = async () => {
  const out = blank(1.9)
  const dice = new Dice(211)
  const [jet, milk, growl] = [dark(2300, 0.8), dark(640, 2.2), dark(26)]
  await fill(out, (i) => {
    const t = i / RATE
    const x = dice.noise()
    if (i % 48 === 0) {
      jet.tune(1500 + 1100 * clamp(t / 0.5), 0.8)
      milk.tune(520 + 420 * clamp(t / 1.7), 2.2)
    }
    jet.step(x)
    milk.step(x)
    growl.step(dice.noise())
    const open = clamp(t / 0.12) * clamp((1.8 - t) / 0.35) ** 1.5
    return open * (jet.band * 0.5 + milk.band * 1.1 * clamp(0.6 + growl.low * 13, 0.1, 1.8))
  }, 0)
  return cap(await yard(out, 3000, false), 0.2)
}

export const served = async (): Promise<Scene> => {
  const bed = await scale(await yard(await gather(97, SECONDS, VOICES), 1350, true), 0.05)
  return { bed, asides: [await saucer(151, 2250), await stir(157, 2620, 8), await saucer(163, 1980), await steam(), await stir(167, 2380, 6), await saucer(173, 2520)] }
}
