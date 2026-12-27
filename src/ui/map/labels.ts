export interface Tag {
  id: string
  x: number
  y: number
  wide: number
  high: number
  rank: number
  gap?: number
  firm?: boolean
}

export interface Box {
  x: number
  y: number
  wide: number
  high: number
  weight?: number
}

export interface Place {
  x: number
  y: number
}

export interface Icon extends Box {
  id: string
  rank: number
}

const AIR = 3
const BREATH = 14
const LETTER = 56
const ORDER = 0.12
const COVER = 7
const RINGS = 7
const FAR = 0.5
const DRIFT = 0.014

const overlap = (a: Box, b: Box, air = 0, breath = 0) => {
  const x = Math.min(a.x + a.wide / 2, b.x + b.wide / 2) - Math.max(a.x - a.wide / 2, b.x - b.wide / 2) + breath
  const y = Math.min(a.y + a.high / 2, b.y + b.high / 2) - Math.max(a.y - a.high / 2, b.y - b.high / 2) + air
  return x > 0 && y > 0 ? x * y : 0
}

type Seat = readonly [x: number, y: number, cost: number]

const NUDGES: Seat[] = [0, -8, 8, -16, 16, -24, 24].flatMap((x) => [0, -7, 7, -14, 14].map((y): Seat => [x, y, Math.hypot(x, y) * DRIFT]))

const seats = ({ wide, high, gap = 0 }: Tag, ring: number): readonly Seat[] => {
  if (!gap && !ring) return NUDGES
  const up = gap + high / 2 + ring * (high * 0.8 + 4)
  const side = gap + wide / 2 + ring * 10
  return [[0, -up], [0, up], [side, 0], [-side, 0], [side * 0.62, -up], [-side * 0.62, -up], [side * 0.62, up], [-side * 0.62, up]].map(([x, y], order): Seat => [x, y, ring * FAR + order * ORDER])
}

export function settle(tags: readonly Tag[], blocks: readonly Box[] = [], frame?: { wide: number; high: number }): Map<string, Place> {
  const placed: Box[] = []
  const out = new Map<string, Place>()
  const inside = ({ x, y, wide, high }: Box) => !frame || (x - wide / 2 >= 2 && x + wide / 2 <= frame.wide - 2 && y - high / 2 >= 2 && y + high / 2 <= frame.high - 2)
  for (const tag of [...tags].sort((a, b) => a.rank - b.rank)) {
    let best: Box | null = null
    let lowest = Infinity
    for (let ring = 0; ring < (tag.firm ? RINGS : 1); ring++) {
      if (ring * FAR >= lowest) break
      for (const [dx, dy, away] of seats(tag, ring)) {
        const box = { x: tag.x + dx, y: tag.y + dy, wide: tag.wide, high: tag.high }
        if (placed.some((other) => overlap(box, other, AIR, BREATH) > 0) || !inside(box)) continue
        let hidden = 0
        let price = 0
        for (const block of blocks) {
          const under = overlap(box, block)
          price += (under / (tag.wide * tag.high)) * (block.weight ?? COVER)
          if (!block.weight) hidden += under
        }
        const cost = away + price
        if (cost >= lowest || (!tag.firm && hidden >= LETTER)) continue
        lowest = cost
        best = box
      }
    }
    if (!best) continue
    placed.push(best)
    out.set(tag.id, { x: best.x, y: best.y })
  }
  return out
}

export function thin(icons: readonly Icon[], share = 0.4): Set<string> {
  const kept: Icon[] = []
  const out = new Set<string>()
  for (const icon of [...icons].sort((a, b) => a.rank - b.rank)) {
    const own = icon.wide * icon.high
    if (kept.some((other) => overlap(icon, other) > Math.min(own, other.wide * other.high) * share)) continue
    kept.push(icon)
    out.add(icon.id)
  }
  return out
}
