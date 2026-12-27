import type { Glyph } from '../input/guide'
import type { Text } from '../types'
import { drawing, h } from './dom'
import { icon } from './icons'

type Translate = (text: Text) => string

export const drawGlyph = (glyph: Glyph, t: Translate) => {
  if ('key' in glyph) return h('kbd', { class: 'key', text: glyph.key })
  if ('icon' in glyph) return drawing(icon(glyph.icon, { size: 18 }), 'icon key')
  return h('b', { class: 'said', text: t(glyph.text) })
}
