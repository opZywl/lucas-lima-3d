import type { Layout } from '../../core/layout'
import { socialIcon } from '../../ui/icons'
import { L, biomes, count, sections, socialLines, titles } from '../../ui/labels'
import type { Wording } from './panels'

export const wordingOf = (layout: Layout): Wording => ({
  titles,
  sections,
  biomes,
  count,
  L,
  socialLines,
  iconOf: socialIcon,
  places: Object.entries(layout.biomes).map(([id, { center }]) => ({ id, x: center[0], z: center[2] }))
})
