import { heading as compass, type PlaceState } from '../../progress/places'
import { TONES } from '../../progress/tones'
import { BIOMES, type BiomeId } from '../../types'
import { biomeIcons } from '../chart'
import { drawing, h } from '../dom'
import { icon } from '../icons'
import { L, biomes } from '../labels'
import type { Mark } from '../map/marks'
import { CRESTS } from '../map/sites'
import { M } from '../map/words'
import type { Shell } from '../shell'
import { W, winds } from '../words'

const tidy = (gap: number, exact: boolean) => (exact ? Math.max(5, Math.round(gap / 5) * 5) : Math.max(50, Math.round(gap / 50) * 50))

export function placeList(shell: Shell, see: (id: string) => void) {
  const { achievements, locale, spot, started } = shell
  const { places } = achievements
  const { t } = locale
  const regions = new Map<BiomeId | 'crests', { toggle: HTMLButtonElement; list: HTMLElement }>()
  const rows = new Map<string, HTMLButtonElement>()

  const expand = (id: BiomeId | 'crests' | null) => {
    for (const [biome, { toggle, list }] of regions) {
      const open = biome === id
      toggle.setAttribute('aria-expanded', String(open))
      list.hidden = !open
    }
  }

  const wayTo = (x: number, z: number, exact: boolean) => `${tidy(Math.hypot(x - spot.x, z - spot.z), exact)} m ${t(winds[compass(x - spot.x, z - spot.z)])}`

  const row = (place: PlaceState) => {
    const followed = places.target?.id === place.id
    const way = wayTo(place.x, place.z, place.found)
    const button = h(
      'button',
      {
        type: 'button',
        class: `place-row${place.found ? ' is-known' : ''}`,
        'aria-pressed': String(followed),
        style: `--tone:${TONES[place.biome]}`,
        onclick: () => {
          places.follow(followed ? null : place.id)
          if (followed || !started) shell.swap({ kind: 'map' })
          else shell.close()
        }
      },
      drawing(icon(place.found ? 'pin' : 'question', { size: 17, stroke: place.found ? 2 : 2.8 }), 'place-icon'),
      h('span', { class: 'place-text' }, h('b', { text: place.found ? t(place.name) : '???', 'aria-label': !place.found && t(W.unknown) }), h('span', { text: t(place.found ? place.line : place.hint) }), h('span', { class: 'mono', text: way })),
      h('span', { class: 'place-do', text: t(followed ? W.following : W.follow) })
    )
    rows.set(place.id, button)
    const eye = h('button', { type: 'button', class: 'place-see', 'aria-label': `${t(M.see)}: ${t(place.found ? place.name : W.unknown)}`, onclick: () => see(place.id) }, drawing(icon('locate', { size: 16, stroke: 2.2 })))
    return h('li', { class: 'place' }, button, eye)
  }

  const region = (id: BiomeId) => {
    const here = spot.biome === id
    const { found, total } = places.count(id)
    const list = h('ul', { class: 'place-list', id: `places-${id}`, hidden: true }, ...places.of(id).map(row))
    const toggle = h(
      'button',
      { type: 'button', class: 'region-open', 'aria-expanded': 'false', 'aria-controls': `places-${id}`, onclick: () => expand(list.hidden ? id : null) },
      drawing(icon(biomeIcons[id], { size: 22 })),
      h('span', { class: 'region-name' }, h('b', { class: 'caps', text: `${t(biomes[id].name)}.` }), here && h('span', { class: 'mono', text: t(L.here) })),
      h('span', { class: 'mono' }, h('span', { text: `${found}/${total}` }), h('span', { class: 'sr', text: ` ${t(W.places)}` })),
      drawing(icon('right', { size: 15, stroke: 2.4 }), 'region-arrow')
    )
    regions.set(id, { toggle, list })
    const go = !here && h('button', { type: 'button', class: 'region-go', 'aria-label': `${t(L.travel)}: ${t(biomes[id].name)}`, onclick: () => shell.travel(id) }, h('span', { text: t(L.travel) }))
    return h('li', null, h('div', { class: 'region-row' }, toggle, go), list)
  }

  const crests = () => {
    const rowOf = ({ id, x, z, name, line, icon: mark, tone }: (typeof CRESTS)[number]) => {
      const button = h(
        'button',
        { type: 'button', class: 'place-row is-known', style: `--tone:${tone}`, onclick: () => see(id) },
        drawing(icon(mark, { size: 17, stroke: 2.2 }), 'place-icon'),
        h('span', { class: 'place-text' }, h('b', { text: t(name) }), h('span', { text: t(line) }), h('span', { class: 'mono', text: wayTo(x, z, true) })),
        h('span', { class: 'place-do', text: t(M.see) })
      )
      rows.set(id, button)
      return h('li', { class: 'place' }, button)
    }
    const list = h('ul', { class: 'place-list', id: 'places-crests', hidden: true }, ...CRESTS.map(rowOf))
    const toggle = h(
      'button',
      { type: 'button', class: 'region-open', 'aria-expanded': 'false', 'aria-controls': 'places-crests', onclick: () => expand(list.hidden ? 'crests' : null) },
      drawing(icon('crown', { size: 22 })),
      h('span', { class: 'region-name' }, h('b', { class: 'caps', text: t(M.crests) })),
      drawing(icon('right', { size: 15, stroke: 2.4 }), 'region-arrow')
    )
    regions.set('crests', { toggle, list })
    return h('li', null, h('div', { class: 'region-row' }, toggle), list)
  }

  const node = h('ul', { class: 'map-list' }, ...BIOMES.map(region), crests())
  expand(places.target?.biome ?? spot.biome)
  return {
    node,
    reveal(mark: Mark) {
      const place = mark.place && places.get(mark.place)
      const id = rows.has(mark.id) ? mark.id : place ? place.id : null
      for (const [key, row] of rows) row.classList.toggle('is-picked', key === id)
      if (!id) return
      expand(id === mark.id || !place ? 'crests' : place.biome)
      const side = node.parentElement
      if (side && getComputedStyle(side).overflowY === 'auto') rows.get(id)?.scrollIntoView({ block: 'nearest' })
    }
  }
}
