export const NAME = 'LUCAS LIMA'
export const FLOOR = 14
export const FRONT = 22.5
export const BOW = 70
export const GAP = 0.44
export const SPACE = 1.75

export interface Glyph {
  char: string
  x: number
  z: number
  yaw: number
  wide: number
}

export const seatsOf = (wideOf: (char: string) => number): Glyph[] => {
  const chars = [...NAME]
  const total = chars.reduce((sum, char) => sum + (char === ' ' ? SPACE - GAP : wideOf(char) + GAP), -GAP)
  const out: Glyph[] = []
  let x = -total / 2
  for (const char of chars) {
    if (char === ' ') {
      x += SPACE - GAP
      continue
    }
    const wide = wideOf(char)
    const angle = (x + wide / 2) / BOW
    out.push({ char, wide, x: Math.sin(angle) * BOW, z: FRONT + BOW - Math.cos(angle) * BOW, yaw: -angle })
    x += wide + GAP
  }
  return out
}
