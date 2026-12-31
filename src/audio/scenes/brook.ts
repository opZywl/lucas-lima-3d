import { clamp, Dice } from '../synth/parts.ts'
import { blank, breathe, dark, drop, fill, scale, type Scene, some, wait } from './drops.ts'

const SECONDS = 9
const POOLS = [[360, 9], [540, 14], [820, 20], [1250, 25], [1900, 28]] as const
const WASH = 0.042
const DROPS = 0.09

export const babbled = async (): Promise<Scene> => {
  const drops = blank(SECONDS)
  const white = blank(SECONDS)
  const count = drops.length
  const dice = new Dice(83)
  dice.fill(white, count)
  for (const [hz, rate] of POOLS) {
    for (let at = wait(dice, rate / 3); at < SECONDS; at += wait(dice, rate / 3)) {
      const more = 1 + Math.floor(dice.unit() ** 2 * 7)
      const lean = some(dice, 0.97, 1.09)
      let pitch = hz * some(dice, 0.78, 1.3)
      let next = at
      for (let k = 0; k < more; k++) {
        drop(drops, next, pitch, (0.08 + 0.42 * dice.unit() ** 2.4) * (500 / pitch) ** 0.7, some(dice, 0.04, 0.16))
        next += some(dice, 0.018, 0.075)
        pitch *= lean
      }
      await breathe()
    }
  }
  const [body, thin, edge, lap, slow] = [dark(620, 0.8), dark(260), dark(1500), dark(14), dark(1.3)]
  const wash = await fill(blank(SECONDS), (i) => {
    const x = white[(i + count) % count]
    const y = white[(i + count + count / 3) % count]
    body.step(x)
    thin.step(body.band)
    lap.step(y)
    slow.step(y)
    return edge.step(thin.high) * clamp(0.8 + lap.low * 17 + slow.low * 20, 0.25, 1.9)
  })
  await scale(drops, DROPS)
  await scale(wash, WASH)
  for (let i = 0; i < count; i++) drops[i] += wash[i]
  return { bed: drops }
}
