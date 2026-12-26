export const NAME = 'LUCAS LIMA'
export const FLOOR = 14
export const CENTRE = { x: -0.5, z: 36.6 }
export const TURN = 0.2
export const GAP = 0.2
export const SPACE = 0.9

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
  let gone = -total / 2
  for (const char of chars) {
    if (char === ' ') {
      gone += SPACE - GAP
      continue
    }
    const wide = wideOf(char)
    const along = gone + wide / 2
    out.push({ char, wide, x: CENTRE.x + Math.cos(TURN) * along, z: CENTRE.z + Math.sin(TURN) * along, yaw: -TURN })
    gone += wide + GAP
  }
  return out
}
