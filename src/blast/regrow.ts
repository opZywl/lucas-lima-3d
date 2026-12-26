export const REST = 45
export const CLEAR = 78
export const BEYOND = 190

export interface Watch {
  gone: number
  away: number
  seen: boolean
}

export const mayReturn = ({ gone, away, seen }: Watch) => gone >= REST && away >= CLEAR && (!seen || away >= BEYOND)

export const LETTER_REST = 12
export const LETTER_CLEAR = 40
export const LETTER_STEP = 0.16

export const mayRise = (quiet: number, away: number) => quiet >= LETTER_REST && away >= LETTER_CLEAR

export const LETTER_LAST = 0.72
export const LETTER_TOUCH = 0.68

export const landsAt = (order: number) => order * LETTER_STEP + LETTER_TOUCH * LETTER_LAST

export const hopAt = (age: number, order: number) => {
  const t = (age - order * LETTER_STEP) / LETTER_LAST
  if (t <= 0) return { share: 0, lift: 0, squash: 0 }
  if (t >= 1) return { share: 1, lift: 0, squash: 0 }
  const k = Math.min(1, t / (LETTER_TOUCH * 0.86))
  const share = k * k * (3 - 2 * k)
  const arc = Math.max(0, Math.sin((t / LETTER_TOUCH) * Math.PI)) * (t < LETTER_TOUCH ? 1 : 0)
  const after = (t - LETTER_TOUCH) / (1 - LETTER_TOUCH)
  const thud = after > 0 ? Math.sin(after * Math.PI * 2) * (1 - after) : 0
  return { share, lift: arc * 1.7, squash: thud * 0.2 - arc * 0.07 }
}

export const DROP_STEP = 0.13
export const DROP_FALL = 0.62
export const DROP_LAST = 1.5
export const ARRIVAL = 8 * DROP_STEP + DROP_LAST
const DROP_HIGH = 34
const DROP_BOUNCES = [[0.42, 1.5], [0.24, 0.4]]

export const thudsAt = (order: number) => order * DROP_STEP + DROP_FALL

export const dropAt = (age: number, order: number) => {
  const t = age - order * DROP_STEP
  if (t < 0) return { shown: false, lift: DROP_HIGH, squash: 0, lean: 0 }
  if (t < DROP_FALL) {
    const k = t / DROP_FALL
    return { shown: true, lift: DROP_HIGH * (1 - k * k), squash: -0.18 * k, lean: (1 - k) * (order % 2 ? 0.5 : -0.5) }
  }
  const after = t - DROP_FALL
  let lift = 0
  let from = 0
  for (const [last, high] of DROP_BOUNCES) {
    const u = (after - from) / last
    if (u >= 0 && u < 1) lift = high * 4 * u * (1 - u)
    from += last
  }
  return { shown: true, lift, squash: Math.exp(-6.5 * after) * Math.cos(after * 21) * 0.32, lean: 0 }
}

export const POP = 0.72

export const boing = (age: number, last = POP) => {
  const t = age / last
  if (t <= 0) return { wide: 0.02, tall: 0.02 }
  if (t >= 1) return { wide: 1, tall: 1 }
  const fade = Math.exp(-5.4 * t)
  const turn = t * Math.PI * 4.2
  return { wide: Math.max(0.02, 1 - fade * Math.cos(turn - 0.75)), tall: Math.max(0.02, 1 - fade * Math.cos(turn)) }
}
