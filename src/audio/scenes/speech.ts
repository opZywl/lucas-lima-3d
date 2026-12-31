import { clamp, type Dice, mix } from '../synth/parts.ts'
import { breathe, dark, type Data, RATE, SLICE, some } from './drops.ts'

export interface Talker {
  pitch: number
  size: number
  loud: number
  pace: number
}

type Vowel = readonly [number, number, number]

interface Beat {
  long: number
  shut: number
  vowel: Vowel
  tone: number
  slide: number
  loud: number
  hiss: number
}

const TURN = 48
const OPEN: Vowel = [680, 1180, 2450]
const VOWELS: Vowel[] = [OPEN, [600, 1520, 2450], [430, 1650, 2400], [320, 1880, 2600], [480, 880, 2400], [350, 740, 2300], [540, 1280, 2380]]
const WIDTHS = [95, 140, 260]
const LEVELS = [1, 0.62, 0.3]
const RISE = 0.42
const FALL = 0.6
const SHAKE = 0.014
const ASPIRE = 3

const flow = (turn: number) => {
  if (turn < RISE) return 0.5 - 0.5 * Math.cos((Math.PI * turn) / RISE)
  return turn < FALL ? Math.cos((Math.PI * (turn - RISE)) / (2 * (FALL - RISE))) : 0
}

const voice = async (out: Data, dice: Dice, at: number, { pitch, size, loud }: Talker, beats: Beat[], shape: (u: number) => number, breath: number) => {
  const mouth = LEVELS.map(() => dark(800))
  const teeth = dark(3600, 0.9)
  const now = [...beats[0].vowel]
  let from = Math.floor(at * RATE)
  let [turn, last, tone, level, shake] = [dice.unit(), 0, beats[0].tone, 0, 1]
  for (const beat of beats) {
    const count = Math.round(beat.long * RATE)
    let aim = 0
    let air = breath
    for (let i = 0; i < count; i++) {
      const u = i / count
      if (i % TURN === 0) {
        aim = loud * beat.loud * (u < beat.shut ? 0.07 : shape((u - beat.shut) / (1 - beat.shut)))
        air = breath * (u < beat.shut + 0.06 ? ASPIRE : 1)
        tone += (beat.tone * (1 + beat.slide * (0.5 - u)) - tone) * 0.055
        mouth.forEach((one, k) => {
          now[k] += (beat.vowel[k] - now[k]) * 0.07
          one.tune(now[k] * size, now[k] / WIDTHS[k])
        })
      }
      level += (aim - level) * 0.008
      turn += (pitch * tone * shake) / RATE
      if (turn >= 1) {
        turn -= 1
        shake = 1 + SHAKE * dice.noise()
      }
      const open = flow(turn)
      const noise = dice.noise()
      const source = ((open - last) * RATE) / (pitch * 14) + noise * air * (1.2 - open)
      last = open
      let x = 0
      for (let k = 0; k < mouth.length; k++) {
        mouth[k].step(source)
        x += mouth[k].band * LEVELS[k]
      }
      teeth.step(noise)
      out[(from + i) % out.length] += x * level + teeth.band * beat.hiss * loud * clamp(1 - Math.abs(u - 0.07) / 0.07)
      if (i % SLICE === 0) await breathe()
    }
    from += count
  }
}

const SAID = (u: number) => 0.12 + 0.88 * Math.sin(Math.PI * u) ** 0.6
const LAUGHED = (u: number) => 1.1 * Math.exp(-((u / 0.45) ** 2))

export const speak = async (out: Data, dice: Dice, at: number, who: Talker) => {
  const count = 3 + Math.floor(dice.unit() * 9)
  const end = dice.unit() < 0.3 ? 1.22 : 0.82
  const beats = Array.from({ length: count }, (_, i): Beat => {
    const [u, over] = [i / count, i === count - 1]
    const heavy = dice.unit() < 0.34
    return {
      long: (some(dice, 0.7, 1.32) * (over ? 1.5 : 1)) / who.pace,
      shut: dice.unit() < 0.6 ? some(dice, 0.08, 0.26) : 0.02,
      vowel: VOWELS[Math.floor(dice.unit() * VOWELS.length)],
      tone: mix(1.12, 0.9, u) * (heavy ? some(dice, 1.1, 1.28) : some(dice, 0.92, 1.06)) * (over ? end : 1),
      slide: over ? (1 - end) * 1.4 : heavy ? some(dice, -0.1, 0.34) : some(dice, -0.16, 0.2),
      loud: heavy ? 1 : some(dice, 0.45, 0.75),
      hiss: dice.unit() < 0.45 ? some(dice, 0.05, 0.16) : 0
    }
  })
  await voice(out, dice, at, who, beats, SAID, 0.02)
  return beats.reduce((sum, { long }) => sum + long, 0)
}

export const laugh = async (out: Data, dice: Dice, at: number, who: Talker, count: number) => {
  const beats = Array.from({ length: count }, (_, i): Beat => {
    const u = i / count
    return {
      long: mix(0.16, 0.225, u) * some(dice, 0.93, 1.07),
      shut: some(dice, 0.2, 0.32),
      vowel: OPEN,
      tone: (i === 0 ? 1.3 : mix(1.46, 0.92, u ** 0.8)) * some(dice, 0.96, 1.04),
      slide: some(dice, 0.16, 0.34),
      loud: (i === 0 ? 0.7 : 1 - 0.62 * u) * some(dice, 0.85, 1),
      hiss: 0
    }
  })
  await voice(out, dice, at, who, beats, LAUGHED, 0.13)
}
