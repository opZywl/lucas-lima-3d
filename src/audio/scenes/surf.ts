import { clamp, Dice, mix } from '../synth/parts.ts'
import { blank, breathe, dark, type Data, drop, fill, RATE, scale, type Scene, some, wait } from './drops.ts'

const CALM = 8
const ROLL = 7.4
const BREAK = 2.3
const TURN = 48
const WAVES = [[131, 0.7, 0], [137, 0.5, 0.5], [149, 0.6, -0.35]] as const

const die = (late: number, power: number) => Math.exp(-(Math.max(0, late) ** power))
const swell = (t: number, up: number, down: number, power = 1.2) => (t < 0 ? clamp(1 + t / up) ** 2.2 : die(t / down, power))

const roll = async (seed: number, size: number, late: number): Promise<Data> => {
  const out = blank(ROLL)
  const count = out.length
  const dice = new Dice(seed)
  const top = BREAK + late * 0.6
  const [heave, body, lip, sheet, grit, beat, lace] = [dark(75), dark(210, 0.6), dark(400), dark(900, 0.6), dark(2600, 0.6), dark(17), dark(43)]
  let [low, mid, thrown, wash, foam] = [0, 0, 0, 0, 0]
  await fill(out, (i) => {
    if (i % TURN === 0) {
      const t = i / RATE - top
      const end = clamp((ROLL - i / RATE) / 1.1)
      low = 0.9 * swell(t, 2.1, 1.5) * end
      mid = 0.85 * swell(t, 1.5, 1.3) * end
      thrown = 0.8 * swell(t, 0.55, 0.95, 1) * end
      wash = 0.5 * clamp((t + 0.2) / 0.8) ** 1.4 * die((t - 0.8) / 2.1, 1.3) * end
      foam = 0.5 * clamp((t - 0.35) / 1.3) * die((t - 1.6) / 1.7, 1.3) * end
      lip.tune(t < 0 ? mix(260, 1900, clamp(1 + t / 0.6) ** 2) : mix(1900, 420, clamp(t / 1.9) ** 0.7), 0.6)
      sheet.tune(mix(1300, 620, clamp(t / 3.4)), 0.6)
    }
    const x = dice.noise()
    const y = dice.noise()
    heave.step(x)
    body.step(x)
    lip.step(x)
    sheet.step(y)
    grit.step(y)
    beat.step(y)
    lace.step(x)
    const churn = clamp(0.7 + beat.low * 17, 0.1, 2.2)
    const holes = Math.max(0, lace.low * 14 - 0.35)
    return heave.low * 2.4 * low + body.band * 1.6 * mid + lip.low * 0.8 * thrown * churn + sheet.band * 0.7 * wash * churn + grit.band * 0.7 * foam * holes
  })
  for (let at = top + 1.4 + wait(dice, 12); at < ROLL - 0.5; at += wait(dice, 26 * clamp((ROLL - at) / 3) + 1)) {
    drop(out, at, 340 * some(dice, 0.8, 1) * 2 ** (2 * dice.unit()), 0.035 * dice.unit() + 0.008, 0.14)
    await breathe()
  }
  for (let i = 0; i < count; i++) out[i] *= size
  return out
}

export const rolled = async (): Promise<Scene> => {
  const bed = blank(CALM)
  const count = bed.length
  const dice = new Dice(109)
  const white = blank(CALM)
  dice.fill(white, count)
  const [far, near, dim, slow, lap] = [dark(130, 0.6), dark(430, 0.6), dark(700), dark(0.6), dark(3.2)]
  await fill(bed, (i) => {
    const x = white[(i + count) % count]
    const y = white[(i + count + count / 2) % count]
    far.step(x)
    near.step(x)
    dim.step(near.band)
    slow.step(y)
    lap.step(y)
    return far.band * 1.2 * clamp(0.6 + slow.low * 70, 0.2, 1.4) + dim.low * 0.5 * clamp(0.45 + lap.low * 42, 0.06, 1.6)
  })
  const asides: Data[] = []
  for (const [seed, size, late] of WAVES) asides.push(await roll(seed, size, late))
  return { bed: await scale(bed, 0.05), asides }
}
