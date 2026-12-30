import { ease } from '../../../math.ts'
import { M, type Script, type Self } from '../self.ts'
import { hold } from './sky.ts'

export function* breathe(me: Self, seconds: number, aim: (k: number, out: number[]) => void, move: (k: number, t: number) => unknown, gather = 0.6, push = true): Script {
  const { body, volt } = me
  const { wish } = body
  const goal = [0, 0, 0]
  const seek = (k: number, quick: number) => {
    aim(k, goal)
    body.look(goal[0], goal[1], goal[2], me.dt, quick)
  }
  me.sound('charge', 1, 0.42 / gather, 100)
  const off = yield* hold(me, gather, (k, t) => {
    const over = move(0, t)
    seek(0, 9)
    body.charge = k
    me.hum = 0.3 + 0.7 * k
    Object.assign(wish, { rear: 0.5 * k, jaw: 0.35 * k, glow: 1 + k, snarl: 1, slant: 1, fork: 1 })
    if (k > 0.35) volt.brew(me.nose[0], me.nose[1], me.nose[2], 2.4 * M, 0.2)
    return over
  })
  if (off) {
    me.hum = body.charge = 0
    return false
  }
  me.roar(1, 1.02)
  body.bolt = 1
  body.spring(5)
  const cut = yield* hold(me, seconds, (k, t) => {
    const over = move(k, t)
    seek(k, 14)
    const power = ease(0, 0.12, k) * (1 - ease(0.88, 1, k))
    body.charge = 0.7 + 0.3 * power
    Object.assign(wish, { rear: 0.1, jaw: 1.05, glow: 2, snarl: 1, slant: 1, fork: 1 })
    me.pour(goal, power, push)
    return over
  })
  me.hum = body.charge = 0
  body.bolt = 0.6
  return !cut
}
