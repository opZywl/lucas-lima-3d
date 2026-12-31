import { rest } from '../core/rest.ts'
import { Dice, Filter, wave } from './synth/parts.ts'

const RATE = 24000
const SECONDS = 9
const WARM = 24000
const SLICE = 9600
const TURN = 48

export const blown = async () => {
  const count = RATE * SECONDS
  const dice = new Dice(29)
  const white = new Float32Array(count)
  const out = new Float32Array(count)
  dice.fill(white, count)
  const [dark, body, breath, moan, pipe] = [1100, 190, 480, 300, 700].map((hz) => new Filter(RATE, hz))
  let gust = 0
  for (let i = -WARM; i < count; i++) {
    if (i % TURN === 0) {
      const u = i / count
      gust = 0.5 + 0.27 * wave(2 * u + 0.1) + 0.15 * wave(5 * u + 0.55) + 0.08 * wave(11 * u + 0.8)
      const bend = 0.5 + 0.34 * wave(3 * u + 0.3) + 0.16 * wave(7 * u + 0.62)
      moan.tune(240 + 170 * gust + 40 * bend, 9)
      pipe.tune(560 + 300 * bend + 160 * gust, 22)
    }
    const x = dark.step(white[(i + count) % count])
    body.step(x)
    breath.step(x)
    moan.step(x)
    pipe.step(x)
    if (i < 0) continue
    out[i] = body.band * (0.3 + 0.4 * gust) + breath.band * 0.26 * gust + moan.band * 3.4 * gust * gust + pipe.band * 5 * gust * gust * gust
    if (i % SLICE) continue
    const pause = rest()
    if (pause) await pause
  }
  return out
}
