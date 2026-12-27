import { heading as compass, type PlaceState } from '../../progress/places'
import { TONES } from '../../progress/tones'
import { BIOMES, type BiomeId, type Text } from '../../types'
import { biomeIcons } from '../chart'
import { drawing, h, setText } from '../dom'
import { icon, type IconName } from '../icons'
import { L, biomes } from '../labels'
import { isStand, type Mark } from '../map/marks'
import { CRESTS } from '../map/sites'
import { M, tally } from '../map/words'
import type { Shell } from '../shell'
import { W, winds } from '../words'

type Area = BiomeId | 'crests' | 'projects' | 'about'

interface Entry {
  id: string
  x: number
  z: number
  icon: IconName
  tone: string
  name: Text
  line?: Text | null
}

interface Row {
  node: HTMLButtonElement
  area: Area
  place: string | null
}

const tidy = (gap: number, exact: boolean) => (exact ? Math.max(5, Math.round(gap / 5) * 5) : Math.max(50, Math.round(gap / 50) * 50))

export function placeList(shell: Shell, see: (id: string) => void) {
  const { achievements, chart, locale, portfolio, spot, started } = shell
  const { places } = achievements
  const { t } = locale
  const areas = new Map<Area, { toggle: HTMLButtonElement; list: HTMLElement }>()
  const rows = new Map<string, Row>()

  const expand = (id: Area | null) => {
    for (const [area, { toggle, list }] of areas) {
      const open = area === id
      toggle.setAttribute('aria-expanded', String(open))
      list.hidden = !open
    }
  }

  const refresh = () => {
    for (const [id, { node, place }] of rows) {
      const followed = place ? places.target?.id === place : chart?.goal?.id === id
      node.classList.toggle('is-followed', followed)
      if (!place) continue
      node.setAttribute('aria-pressed', String(followed))
      setText(node.querySelector('.place-do')!, t(followed ? W.following : W.follow))
    }
  }

  const wayTo = (x: number, z: number, exact: boolean) => `${tidy(Math.hypot(x - spot.x, z - spot.z), exact)} m ${t(winds[compass(x - spot.x, z - spot.z)])}`

  const row = (place: PlaceState) => {
    const way = wayTo(place.x, place.z, place.found)
    const node = h(
      'button',
      {
        type: 'button',
        class: `place-row${place.found ? ' is-known' : ''}`,
        style: `--tone:${TONES[place.biome]}`,
        onclick: () => {
          const followed = places.target?.id === place.id
          places.follow(followed ? null : place.id)
          if (!followed && started) shell.close()
          else refresh()
        }
      },
      drawing(icon(place.found ? 'pin' : 'question', { size: 17, stroke: place.found ? 2 : 2.8 }), 'place-icon'),
      h('span', { class: 'place-text' }, h('b', { text: place.found ? t(place.name) : '???', 'aria-label': !place.found && t(W.unknown) }), h('span', { text: t(place.found ? place.line : place.hint) }), h('span', { class: 'mono', text: way })),
      h('span', { class: 'place-do' })
    )
    rows.set(place.id, { node, area: place.biome, place: place.id })
    const eye = h('button', { type: 'button', class: 'place-see', 'aria-label': `${t(M.see)}: ${t(place.found ? place.name : W.unknown)}`, onclick: () => see(place.id) }, drawing(icon('locate', { size: 16, stroke: 2.2 })))
    return h('li', { class: 'place' }, node, eye)
  }

  const section = (area: Area, look: IconName, title: Text, count: string, said: Text | null, items: HTMLElement[], ...more: (HTMLElement | false)[]) => {
    const here = spot.biome === area
    const list = h('ul', { class: 'place-list', id: `places-${area}`, hidden: true }, ...items)
    const toggle = h(
      'button',
      { type: 'button', class: 'region-open', 'aria-expanded': 'false', 'aria-controls': `places-${area}`, onclick: () => expand(list.hidden ? area : null) },
      drawing(icon(look, { size: 22 })),
      h('span', { class: 'region-name' }, h('b', { class: 'caps', text: t(title) }), here && h('span', { class: 'mono', text: t(L.here) })),
      h('span', { class: 'mono' }, h('span', { text: count }), said && h('span', { class: 'sr', text: ` ${t(said)}` })),
      drawing(icon('right', { size: 15, stroke: 2.4 }), 'region-arrow')
    )
    areas.set(area, { toggle, list })
    return h('li', null, h('div', { class: 'region-row' }, toggle, ...more), list)
  }

  const region = (id: BiomeId) => {
    const { found, total } = places.count(id)
    const name = t(biomes[id].name)
    const go = spot.biome !== id && h('button', { type: 'button', class: 'region-go', 'aria-label': `${t(L.travel)}: ${name}`, onclick: () => shell.travel(id) }, h('span', { text: t(L.travel) }))
    return section(id, biomeIcons[id], { en: `${biomes[id].name.en}.`, pt: `${biomes[id].name.pt}.` }, `${found}/${total}`, W.places, places.of(id).map(row), go)
  }

  const known = (area: Area, look: IconName, title: Text, entries: readonly Entry[]) => {
    const rowOf = ({ id, x, z, name, line, icon: mark, tone }: Entry) => {
      const node = h(
        'button',
        { type: 'button', class: 'place-row is-known', style: `--tone:${tone}`, onclick: () => see(id) },
        drawing(icon(mark, { size: 17, stroke: 2.2 }), 'place-icon'),
        h('span', { class: 'place-text' }, h('b', { text: t(name) }), line && h('span', { text: t(line) }), h('span', { class: 'mono', text: wayTo(x, z, true) })),
        h('span', { class: 'place-do', text: t(M.see) })
      )
      rows.set(id, { node, area, place: null })
      return h('li', { class: 'place' }, node)
    }
    return entries.length ? section(area, look, title, `${entries.length}`, null, entries.map(rowOf)) : false
  }

  const marks = chart?.marks ?? []
  const stands = marks.filter(({ id, kind }) => isStand(id, kind)).map(({ line, ...mark }) => mark)
  const about = marks.filter(({ id, kind }) => kind === 'contact' && id.startsWith('group:')).map((mark) => ({ ...mark, line: tally(mark.request, portfolio) }))
  const node = h('ul', { class: 'map-list' }, known('crests', 'crown', M.crests, CRESTS), known('projects', 'projects', M.portfolio, stands), known('about', 'about', M.about, about), ...BIOMES.map(region))
  const goal = chart?.goal
  expand((goal && rows.get(goal.id)?.area) ?? places.target?.biome ?? 'crests')
  refresh()

  return {
    node,
    refresh,
    reveal(mark: Mark) {
      const id = rows.has(mark.id) ? mark.id : mark.place && rows.has(mark.place) ? mark.place : null
      for (const [key, { node }] of rows) node.classList.toggle('is-picked', key === id)
      if (!id) return
      const { area, node: row } = rows.get(id)!
      expand(area)
      const side = node.parentElement
      if (side && getComputedStyle(side).overflowY === 'auto') row.scrollIntoView({ block: 'nearest' })
    }
  }
}
