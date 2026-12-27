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

export const CHEER = landsAt(8)

export const POP = 0.72

export const boing = (age: number, last = POP) => {
  const t = age / last
  if (t <= 0) return { wide: 0.02, tall: 0.02 }
  if (t >= 1) return { wide: 1, tall: 1 }
  const fade = Math.exp(-5.4 * t)
  const turn = t * Math.PI * 4.2
  return { wide: Math.max(0.02, 1 - fade * Math.cos(turn - 0.75)), tall: Math.max(0.02, 1 - fade * Math.cos(turn)) }
}
