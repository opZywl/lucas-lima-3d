import { rest } from '../core/rest.ts'
import { clamp, Dice, Filter, wave } from './synth/parts.ts'

const RATE = 24000
const SECONDS = 10
const WARM = 9600
const SLICE = 9600
const TURN = 48
const FLAP = 34

export const burnt = async () => {
  const count = RATE * SECONDS
  const dice = new Dice(47)
  const white = new Float32Array(count)
  const out = new Float32Array(count)
  dice.fill(white, count)
  const [flame, flap, breath] = [new Filter(RATE, 170, 0.6), new Filter(RATE, 8), new Filter(RATE, 2600, 0.5)]
  const heat = (u: number) => 0.6 + 0.22 * wave(3 * u + 0.2) + 0.18 * wave(7 * u + 0.7)
  let glow = 0
  for (let i = -WARM; i < count; i++) {
    if (i % TURN === 0) glow = heat(i / count)
    const x = white[(i + count) % count]
    flame.step(x)
    breath.step(x)
    flap.step(white[(i + count + count / 2) % count])
    if (i < 0) continue
    out[i] = flame.band * 0.7 * glow * clamp(0.75 + 0.5 * flap.low * FLAP, 0.15, 1.8) + breath.band * 0.07 * glow * glow
    if (i % SLICE) continue
    const pause = rest()
    if (pause) await pause
  }
  const snap = (at: number, hz: number, q: number, long: number, loud: number) => {
    const ring = new Filter(RATE, hz, q)
    const start = Math.floor(at * RATE)
    const tail = long + Math.ceil((RATE * q * 2) / hz)
    for (let i = 0; i < tail; i++) {
      ring.step(i < long ? dice.noise() * (1 - i / long) : 0)
      out[(start + i) % count] += ring.band * loud
    }
  }
  const wait = (rate: number) => -Math.log(1 - dice.unit()) / rate
  for (let at = wait(5); at < SECONDS; at += wait(3 + 5 * heat(at / SECONDS))) {
    const loud = 0.36 * (dice.unit() + 0.05) ** -0.75
    if (loud < 0.7) {
      snap(at, 2800 + 4200 * dice.unit(), 1, 8 + 14 * dice.unit(), loud * 2)
      continue
    }
    snap(at, 900 + 1900 * dice.unit(), 1.6, 20 + 50 * dice.unit(), loud * 1.7)
    if (loud > 1.95) snap(at + 0.002, 380 + 260 * dice.unit(), 3, 70, loud * 1.6)
    let next = at
    for (let more = Math.floor(dice.unit() * 7) - 1, soft = loud * 0.8; more > 0; more--, soft *= 0.8) snap((next += 0.012 + 0.05 * dice.unit()), 2200 + 3800 * dice.unit(), 1.2, 14, soft)
    const pause = rest()
    if (pause) await pause
  }
  return out
}
