import { wander } from '../random.ts'

export interface Pendulum {
  angle: number
  omega: number
  side: number
  spin: number
  reach: number
  beat: number
  seed: number
}

export const hang = (reach: number, period: number, seed: number): Pendulum => ({
  angle: wander(seed * 37, seed) * reach * 0.5,
  omega: 0,
  side: wander(seed * 53, seed + 0.3) * reach * 0.2,
  spin: 0,
  reach,
  beat: (Math.PI * 2) / (Math.max(0.2, period) * (0.92 + seed * 0.16)),
  seed
})

const LOSS = 0.09
const CROSS = 0.46

export function gust(time: number, seed: number) {
  const breath = wander(time * 0.31, seed + 0.11) * 0.5 + 0.5
  return breath * breath * 1.7
}

export function swing(p: Pendulum, time: number, dt: number, wind: number, push: number, cross = 1, across = 0) {
  const { beat, seed, reach } = p
  const steps = Math.min(3, Math.ceil(dt / 0.034))
  const h = Math.min(dt, 0.1) / (steps || 1)
  const force = gust(time, seed)
  const lean = reach * 0.16 * wind
  const jolt = reach * 0.62 * force * wind
  for (let i = 0; i < steps; i++) {
    const t = time + h * i
    const drive = wander(t * beat * 0.83, seed + 0.5) * 0.62 + wander(t * beat * 0.29, seed + 0.8) * 0.5
    const excess = Math.max(0, Math.abs(p.angle) / reach - 0.9)
    p.omega += (-(p.angle - lean) * beat * beat - 2 * (LOSS + excess * 0.7) * beat * p.omega + (jolt * drive) * beat * beat * 0.42 + push) * h
    p.angle += p.omega * h
    const other = beat * 1.13
    const slip = wander(t * other * 0.79, seed + 0.27)
    p.spin += (-p.side * other * other - 2 * LOSS * other * p.spin + jolt * slip * other * other * 0.42 * CROSS * cross + across) * h
    p.side += p.spin * h
  }
}
