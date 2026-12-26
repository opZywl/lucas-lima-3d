import { ACTS, DANCES, type Act } from '../acting/index.ts'
import type { PoseId } from '../types.ts'
import type { Home } from './homes.ts'
import type { Luck } from './dice.ts'

export interface Habit {
  act: Act
  low: number
  high: number
}

const habit = (act: Act, low: number, high = low): Habit => ({ act, low, high })
const { look, shift, stretch, phone, call, photo, wait, snack, sip, read, ponder, point, clap, cheer, greet, signal } = ACTS
const { sit, sitPhone, sitSip, sitGuitar, sitFish, sitGround, lie, nap, roast, fish } = ACTS

const STAND: Record<Home['biome'], Habit[]> = {
  lucas: [habit(look, 5, 9), habit(shift, 5, 8), habit(phone, 8, 15), habit(stretch, 6.5), habit(sip, 9, 15), habit(photo, 6, 12), habit(wait, 6, 10), habit(read, 8, 13), habit(ponder, 5, 8), habit(call, 9, 16)],
  natal: [habit(look, 5, 9), habit(shift, 5, 8), habit(sip, 9, 16), habit(stretch, 6.5), habit(photo, 6, 12), habit(phone, 7, 13), habit(point, 3, 4), habit(wait, 6, 10)],
  praia: [habit(look, 5, 9), habit(shift, 5, 8), habit(snack, 9, 17), habit(stretch, 6.5), habit(photo, 6, 12), habit(phone, 7, 12), habit(point, 3, 4)],
  serra: [habit(look, 5, 9), habit(stretch, 6.5), habit(photo, 6, 13), habit(sip, 8, 13), habit(point, 3, 4), habit(ponder, 5, 8), habit(read, 8, 12)]
}
const YOUNG = [habit(look, 3, 6), habit(shift, 3, 6), habit(stretch, 6.5), habit(snack, 8, 14), habit(point, 3, 4), habit(DANCES[3], 4, 7)]
const ADULT_ONLY = new Set<Act>([phone, call, read, sip, photo])

const pick = (list: readonly Habit[], count: number, luck: Luck) => {
  const pool = [...list]
  const out: Habit[] = []
  while (out.length < count && pool.length) out.push(...pool.splice(Math.floor(luck() * pool.length), 1))
  return out
}

const seated = (home: Home, luck: Luck) => {
  const young = home.age === 'child' || home.age === 'tot'
  const options = young ? [habit(sit, 9, 18)] : [habit(sit, 9, 18), habit(sitPhone, 12, 22), habit(sitSip, 11, 19)]
  const list = pick(options, 2, luck)
  if (!list.some((one) => one.act === sit)) list.push(habit(sit, 7, 14))
  if (home.age === 'elder' && luck() < 0.4) return [habit(nap, 24, 50), habit(sit, 6, 12)]
  return list
}

export const habitsOf = (home: Home, luck: Luck): Habit[] => {
  const young = home.age === 'child' || home.age === 'tot'
  const stand = young ? YOUNG : STAND[home.biome].filter((one) => !(home.age === 'teen' && one.act === read))
  const plans: Record<PoseId, () => Habit[]> = {
    idle: () => pick(stand, 4, luck),
    talk: () => pick(stand.filter((one) => !ADULT_ONLY.has(one.act)), 3, luck),
    listen: () => pick(stand.filter((one) => !ADULT_ONLY.has(one.act)), 3, luck),
    phone: () => [habit(phone, 14, 26), habit(look, 4, 7), habit(luck() < 0.5 ? call : phone, 10, 18), habit(shift, 4, 6)],
    call: () => [habit(call, 16, 28), habit(shift, 4, 7), habit(call, 12, 20), habit(look, 3, 6)],
    photo: () => [habit(photo, 12.4, 18.6), habit(look, 3, 5), habit(point, 2.6, 3.6)],
    wave: () => [habit(look, 4, 7), habit(greet, 2, 2.8), habit(shift, 4, 8), habit(young ? cheer : greet, 2, 2.6)],
    cheer: () => [habit(clap, 4, 7), habit(cheer, 2.5, 4.5), habit(look, 3, 6), habit(luck() < 0.3 ? signal : clap, 4, 7)],
    clap: () => [habit(clap, 5, 9), habit(look, 3, 5), habit(clap, 4, 7), habit(cheer, 1.9, 3.7)],
    dance: () => [0, 1, 2, 3].map((i) => habit(DANCES[(i + Math.floor(luck() * 4)) % 4], 7, 13)),
    sit: () => seated(home, luck),
    sitGround: () => [habit(sitGround, 30, 60)],
    lie: () => [habit(lie, 60, 120)],
    skate: () => [],
    roast: () => [habit(roast, 14, 26), habit(young ? sit : sitSip, 9, 15)],
    guitar: () => [habit(sitGuitar, 40, 80), habit(sit, 4, 7)],
    fish: () => [habit(home.seat >= 0 ? sitFish : fish, 40, 80)],
    nap: () => [habit(nap, 40, 80)],
    swim: () => [],
    ball: () => [],
    snow: () => []
  }
  return plans[home.pose]()
}
