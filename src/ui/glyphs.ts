import { hints, type Glyph } from '../input/guide'
import type { Device } from '../input/mapping'
import type { Text } from '../types'
import { drawing, h } from './dom'
import { icon } from './icons'

type Translate = (text: Text) => string

export const drawGlyph = (glyph: Glyph, t: Translate) => {
  if ('key' in glyph) return h('kbd', { class: 'key', text: glyph.key })
  if ('icon' in glyph) return drawing(icon(glyph.icon, { size: 18 }), 'icon key')
  return h('b', { class: 'said', text: t(glyph.text) })
}

export const drawHints = (device: Device, t: Translate, limit = 9) =>
  hints[device].slice(0, limit).map(({ keys, label }) => h('li', null, h('span', { class: 'keys' }, ...keys.map((glyph) => drawGlyph(glyph, t))), h('span', { text: t(label) })))
