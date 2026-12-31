import { Dice } from '../synth/parts.ts'
import { blank, cap, dark, type Data, fill, RATE, scale, some, type Scene } from './drops.ts'
import { laugh, speak, type Talker } from './speech.ts'

const SECONDS = 13
const VOICES = 9
const SOUND = 0.1
const LAUGH = 0.62
const WALLS = [[0.019, 0.42], [0.031, 0.36], [0.047, 0.3], [0.068, 0.22]] as const
const LAUGHS: [Talker, number][] = [
  [{ pitch: 238, size: 1.16, loud: 1, pace: 5 }, 6],
  [{ pitch: 132, size: 1, loud: 1, pace: 5 }, 5],
  [{ pitch: 300, size: 1.3, loud: 1, pace: 5 }, 7]
]

export const yard = async (dry: Data, hz: number, loop: boolean) => {
  const out = blank(dry.length / RATE)
  const [far, dull] = [dark(hz), dark(170)]
  const at = (i: number) => (i >= 0 ? dry[i] : loop ? dry[i + dry.length] : 0)
  return fill(out, (i) => {
    let x = at(i)
    for (const [late, loud] of WALLS) x += at(i - Math.round(late * RATE)) * loud
    dull.step(far.step(x))
    return dull.high
  }, loop ? 4800 : 0)
}

export const gather = async (seed: number, seconds: number, count: number, loud = 1) => {
  const dice = new Dice(seed)
  const out = blank(seconds)
  for (let k = 0; k < count; k++) {
    const woman = k % 2 === 0
    const who = { pitch: woman ? some(dice, 185, 232) : some(dice, 102, 142), size: woman ? some(dice, 1.1, 1.2) : some(dice, 0.96, 1.04), loud: loud * some(dice, 0.35, 1), pace: some(dice, 4.4, 6) }
    const first = dice.unit() * seconds
    let at = first
    while (at < first + seconds - 1.2) at += (await speak(out, dice, at, who)) + some(dice, 0.35, 2.4)
  }
  return out
}

export const chattered = async (): Promise<Scene> => {
  const bed = await scale(await yard(await gather(59, SECONDS, VOICES), 2300, true), SOUND)
  const asides: Data[] = []
  for (const [who, count] of LAUGHS) {
    const dry = blank(count * 0.21 + 0.45)
    await laugh(dry, new Dice(who.pitch), 0.02, who, count)
    asides.push(cap(await yard(dry, 2600, false), LAUGH))
  }
  return { bed, asides }
}
