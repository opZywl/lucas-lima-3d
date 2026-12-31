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
const { look, shift, stretch, phone, call, photo, wait, snack, sip, read, ponder, point, clap, cheer, greet, signal, laugh, bigWave } = ACTS
const { warm, sing, train, eager, admire } = ACTS
const { sit, sitPhone, sitRead, sitSip, sitGuitar, sitFish, sitGround, lie, nap, roast, fish } = ACTS

const STAND: Record<Home['biome'], Habit[]> = {
  lucas: [habit(look, 3, 5), habit(shift, 3, 6), habit(phone, 5, 9), habit(stretch, 6.5), habit(sip, 5, 9), habit(photo, 6, 12), habit(wait, 3, 6), habit(read, 5, 9), habit(ponder, 3, 5), habit(call, 6, 10)],
  natal: [habit(look, 3, 5), habit(shift, 3, 6), habit(sip, 5, 9), habit(stretch, 6.5), habit(photo, 6, 12), habit(phone, 5, 9), habit(point, 3, 4), habit(wait, 3, 6)],
  praia: [habit(look, 3, 5), habit(shift, 3, 6), habit(snack, 5, 10), habit(stretch, 6.5), habit(photo, 6, 12), habit(phone, 5, 8), habit(point, 3, 4)],
  serra: [habit(look, 3, 5), habit(stretch, 6.5), habit(photo, 6, 13), habit(sip, 5, 9), habit(point, 3, 4), habit(ponder, 3, 5), habit(read, 5, 8)],
  mistico: [habit(look, 3, 5), habit(read, 6, 11), habit(ponder, 3, 6), habit(point, 3, 4), habit(sip, 5, 9), habit(read, 5, 8), habit(shift, 3, 6), habit(photo, 6, 12)]
}
const YOUNG = [habit(look, 2, 4), habit(shift, 2, 4), habit(stretch, 6.5), habit(snack, 5, 9), habit(point, 3, 4), habit(DANCES[3], 4, 7)]
const SPARKS = [habit(greet, 2, 2.8), habit(laugh, 2, 3.2), habit(clap, 2.4, 4), habit(DANCES[0], 4, 7), habit(DANCES[1], 4, 7), habit(cheer, 1.9, 3.7), habit(bigWave, 1.9, 2.6)]
const LEAPS = [habit(cheer, 1.9, 3.7), habit(DANCES[3], 4, 7), habit(bigWave, 1.9, 2.6), habit(DANCES[1], 4, 7), habit(laugh, 2, 3)]
const ADULT_ONLY = new Set<Act>([phone, call, read, sip, photo])

const WONDER = [habit(point, 3), habit(ponder, 5), habit(sip, 8), habit(phone, 8)]

const pick = (list: readonly Habit[], count: number, luck: Luck) => {
  const pool = [...list]
  const out: Habit[] = []
  while (out.length < count && pool.length) out.push(...pool.splice(Math.floor(luck() * pool.length), 1))
  return out
}

const lively = (list: readonly Habit[], young: boolean, luck: Luck) => {
  const sparks = pick(young ? LEAPS : SPARKS, list.length, luck)
  return list.flatMap((one, i) => (sparks[i] ? [one, sparks[i]] : [one]))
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
    idle: () => lively(pick(stand, 4, luck), young, luck),
    talk: () => pick(stand.filter((one) => !ADULT_ONLY.has(one.act)), 3, luck),
    listen: () => pick(stand.filter((one) => !ADULT_ONLY.has(one.act)), 3, luck),
    phone: () => [habit(phone, 9, 16), habit(laugh, 2, 3), habit(luck() < 0.5 ? call : phone, 8, 14), habit(luck() < 0.5 ? greet : shift, 2.4, 3.4)],
    call: () => [habit(call, 10, 18), habit(laugh, 2, 3), habit(call, 9, 15), habit(shift, 3, 5)],
    photo: () => [habit(photo, 12.4, 18.6), habit(look, 3, 5), habit(point, 2.6, 3.6)],
    wave: () => [habit(look, 2, 4), habit(greet, 2, 2.8), habit(shift, 2, 4), habit(young ? cheer : bigWave, 1.9, 2.6)],
    cheer: () => [habit(clap, 3, 5), habit(cheer, 2.5, 4.5), habit(look, 2, 3), habit(luck() < 0.3 ? signal : clap, 3, 5)],
    clap: () => [habit(clap, 4, 6), habit(look, 2, 3), habit(clap, 3, 5), habit(cheer, 1.9, 3.7)],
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
    snow: () => [],
    ride: () => [],
    watch: () => [habit(admire, 5, 9), habit(young ? point : pick(WONDER, 1, luck)[0].act, 4, 7), habit(young ? LEAPS[0].act : clap, 2.4, 3.6), habit(admire, 4, 8), habit(young ? eager : photo, 6.2, 12.4)],
    queue: () => (young ? [habit(eager, 8, 15), habit(look, 3, 6), habit(eager, 6, 11), habit(shift, 3, 5)] : [habit(wait, 4, 8), habit(look, 3, 5), habit(phone, 6, 11), habit(shift, 3, 5)]),
    warm: () => [habit(warm, 16, 30), habit(young ? eager : sip, 6, 11), habit(warm, 14, 24)],
    map: () => [habit(read, 10, 17), habit(look, 3, 5), habit(read, 8, 13), habit(point, 2.6, 3.6)],
    read: () => [habit(sitRead, 22, 40), habit(sit, 4, 8)],
    sing: () => [habit(sing, 40, 70), habit(clap, 2.4, 3.4)],
    train: () => [habit(train, 26, 44), habit(stretch, 6.5)]
  }
  return (plans[home.pose] ?? plans.idle)()
}
