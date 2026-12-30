import { TAU, lerp, seeded } from '../../math.ts'
import type { Splash } from '../../sea/splash.ts'
import type { Realm } from '../realm.ts'

const random = seeded(90211)
const dice = (from: number, to: number) => lerp(from, to, random())

export function wreath({ mist, calm }: Pick<Realm, 'mist' | 'calm'>, x: number, y: number, z: number, power: number) {
  const { share = 1 } = mist as Realm['mist'] & Partial<Splash>
  const many = Math.ceil(lerp(5, 22, power) * (calm ? 0.4 : Math.min(1, share)))
  const from = 0.8 + 2.6 * power
  const first = random()
  for (let i = 0; i < many; i++) {
    const turn = ((first + i + random() * 0.5) / many) * TAU
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    const pace = (4 + 12 * power) * dice(0.8, 1.15)
    mist.puff(x + c * from, y + 0.4, z + s * from, c * pace, dice(0.6, 1.8) * power + 0.3, s * pace, dice(0.7, 1.2) * (0.8 + 1.9 * power), dice(0.8, 1.2) * (0.8 + 0.7 * power))
    if (i % 2 || calm) continue
    const out = pace * 0.35
    mist.dust(x + c * from, y + 0.5, z + s * from, c * out, dice(4, 10) * power, s * out, dice(0.14, 0.3), dice(1.1, 1.9))
  }
}
