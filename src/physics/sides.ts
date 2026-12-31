import { ringOf, type Near } from '../biomes/near.ts'
import { boundsOf, type StaticSpec } from './shapes.ts'

const ORIGIN = [0, 0, 0]

export const sidesOf = (list: StaticSpec[], near?: Near): StaticSpec[][] => {
  if (!near) return [list]
  const sides: StaticSpec[][] = [...near.map(() => []), []]
  for (const spec of list) {
    const [x, , z, room] = boundsOf(spec)
    const at = spec.at ?? ORIGIN
    sides[ringOf(near, x + at[0], z + at[2], room)].push(spec)
  }
  return sides
}
