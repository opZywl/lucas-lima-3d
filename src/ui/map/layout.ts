import { settle, thin, type Box, type Icon, type Tag } from './labels.ts'
import type { Kind } from './marks'
import { TEMPLE, footOf, gapOf, liftOf, sideOf, type Thing } from './pose.ts'
import type { Projection } from './projection.ts'
import { CRESTS } from './sites.ts'

export interface Sight {
  base: number
  zoom: number
  u: number
  v: number
  wide: number
  high: number
  bar: number
}

export interface Badge extends Thing {
  u: number
  v: number
  rank: number
  from?: number
  until?: number
}

export interface Naming {
  tag: Tag
  badge: Badge | null
  u: number
  v: number
  from: number
  until: number
  heart?: { u: number; v: number }
}

export interface Wish {
  hidden: ReadonlySet<Kind>
  chosen: readonly (string | undefined)[]
  car: { u: number; v: number }
}

export interface Shift {
  dx: number
  dy: number
}

export const ARROW = 26

const SMALL = 620
const AFAR = 1.6
const BARE = 2.6
const MARGIN = 0.6
const SHARE = 0.34
const CROWD = 1.7
const FOUND = 2.5
const TOOLS = { wide: 60, high: 158 }

export const isSmall = (wide: number) => wide < SMALL
export const isFar = (zoom: number) => zoom < AFAR
export const growOf = (wide: number) => (isSmall(wide) ? 0.84 : 1)

export const mannerOf = ({ id, kind, rank }: Badge) => {
  const crest = kind === 'crest'
  const tag = { rank: crest ? (id === TEMPLE ? 0 : 3) : 10 + rank, gap: gapOf({ id, kind }), foot: footOf({ id, kind }), firm: crest }
  return { tag, from: crest ? 0 : kind === 'project' || kind === 'contact' ? 1.7 : 2.6, until: Infinity }
}

export function arrange(view: Projection, { base, zoom, u, v, wide, high, bar }: Sight, badges: readonly Badge[], names: readonly Naming[], { hidden, chosen, car }: Wish) {
  const across = base * zoom
  const unit = across / view.wide
  const grow = growOf(wide)
  const tight = isSmall(wide) && isFar(zoom)
  const at = (x: number, y: number, lift = 0) => ({ x: x * across, y: (y * across) / view.aspect - lift })
  const lift = (badge: Badge) => liftOf(badge, unit, high, grow)
  const off = (kind: Badge['kind']) => kind !== 'crest' && kind !== 'region' && hidden.has(kind)

  const open = badges.filter(({ id, kind, from = 0, until = Infinity }) => chosen.includes(id) || kind === 'crest' || (!off(kind) && zoom >= from && zoom < until))
  const icons = open.map((badge): Icon => {
    const size = sideOf(badge) * grow * (tight && badge.kind === 'unknown' ? CROWD : 1)
    return { id: badge.id, ...at(badge.u, badge.v, lift(badge)), wide: size, high: size, rank: chosen.includes(badge.id) ? -1 : badge.rank - (badge.kind === 'found' ? FOUND : 0) }
  })
  const kept = thin(icons, SHARE)

  const middle = at(u, v)
  const [left, top, right, bottom] = [middle.x - wide / 2, middle.y - high / 2, middle.x + wide / 2, middle.y + high / 2]
  const things = CRESTS.map((crest): Box => {
    const spot = at(view.u(crest.x), view.v(0, crest.z))
    return { x: spot.x, y: spot.y + ((crest.down - crest.up) / 2) * unit, wide: crest.wide * unit, high: (crest.up + crest.down) * unit, weight: BARE }
  })
  const blocks: Box[] = [...icons.filter(({ id }) => kept.has(id)), { ...at(car.u, car.v), wide: ARROW, high: ARROW }, { x: right - TOOLS.wide / 2, y: bottom - TOOLS.high / 2, ...TOOLS }, ...things]

  const tags: Tag[] = []
  const hearts = names.flatMap(({ tag, heart }) => (heart ? { id: tag.id, ...at(heart.u, heart.v) } : []))
  for (const { tag, badge, u, v, from, until, heart } of names) {
    const asked = chosen.includes(tag.id)
    if (badge) {
      if (!kept.has(tag.id) || (tight && badge.kind === 'crest' && tag.id !== TEMPLE && !asked)) continue
      if (!asked && (zoom < from || off(badge.kind))) continue
    } else if (!asked && zoom >= until) continue
    const spot = at(u, v, badge ? lift(badge) : 0)
    if (Math.abs(spot.x - middle.x) > wide * (0.5 + MARGIN) || Math.abs(spot.y - middle.y) > high * (0.5 + MARGIN)) continue
    tags.push({ ...tag, ...spot, rank: asked ? 0.5 : tag.rank, hearts: heart && hearts, loose: spot.x < left || spot.x > right || spot.y < top || spot.y > bottom })
  }
  const spots = settle(tags, blocks, { left, top, right, bottom: bottom - bar })
  const shifts = new Map<string, Shift>()
  for (const { id, x, y } of tags) {
    const spot = spots.get(id)
    if (spot) shifts.set(id, { dx: spot.x - x, dy: spot.y - y })
  }
  return { kept, shifts }
}
