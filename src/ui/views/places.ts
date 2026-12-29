import { heading as compass, type PlaceState } from '../../progress/places'
import { TONES } from '../../progress/tones'
import { BIOMES, type BiomeId, type Text } from '../../types'
import { biomeIcons } from '../chart'
import { drawing, h, setText } from '../dom'
import { icon, type IconName } from '../icons'
import { L, biomes } from '../labels'
import { isStand, wholeOf, type Mark } from '../map/marks'
import { CRESTS } from '../map/sites'
import { M, tally, whole } from '../map/words'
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
  area: Area
  mark: string | null
  place: string | null
  node: HTMLButtonElement | null
}

type Item = () => HTMLElement

const named = new Map(CRESTS.flatMap((crest) => (crest.place ? [[crest.place, crest] as const] : [])))

const tidy = (gap: number, exact: boolean) => (exact ? Math.max(5, Math.round(gap / 5) * 5) : Math.max(50, Math.round(gap / 50) * 50))

export function placeList(shell: Shell, see: (id: string) => void) {
  const { achievements, chart, locale, portfolio, spot, started } = shell
  const { places } = achievements
  const { t } = locale
  const areas = new Map<Area, { toggle: HTMLButtonElement; list: HTMLElement; items: Item[] }>()
  const rows: Row[] = []

  const expand = (id: Area | null) => {
    for (const [area, { toggle, list, items }] of areas) {
      const open = area === id
      if (open && items.length) {
        list.append(...items.splice(0).map((make) => make()))
        refresh()
      }
      toggle.setAttribute('aria-expanded', String(open))
      list.hidden = !open
    }
  }

  const rowsOf = ({ id, place, request }: Mark) => {
    const own = rows.filter((row) => row.mark === id || (!!place && row.place === place))
    return own.length || !request ? own : rows.filter(({ mark }) => mark === `group:${wholeOf(request)}`)
  }

  const refresh = () => {
    for (const { node, mark, place } of rows) {
      if (!node) continue
      const followed = place ? places.target?.id === place : chart?.goal?.id === mark
      node.classList.toggle('is-followed', followed)
      if (!place) continue
      node.setAttribute('aria-pressed', String(followed))
      setText(node.querySelector('.place-do')!, t(followed ? W.following : W.follow))
    }
  }

  const wayTo = (x: number, z: number, exact: boolean) => `${tidy(Math.hypot(x - spot.x, z - spot.z), exact)} m ${t(winds[compass(x - spot.x, z - spot.z)])}`

  const row = (place: PlaceState): Item => {
    const own: Row = { area: place.biome, mark: null, place: place.id, node: null }
    rows.push(own)
    return () => {
      const crest = named.get(place.id)
      const told = place.found || !!crest
      const name = crest?.name ?? place.name
      const way = wayTo(place.x, place.z, told)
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
        drawing(icon(place.found ? 'pin' : (crest?.icon ?? 'question'), { size: 17, stroke: told ? 2 : 2.8 }), 'place-icon'),
        h('span', { class: 'place-text' }, h('b', { text: told ? t(name) : '???', 'aria-label': !told && t(W.unknown) }), h('span', { text: t(place.found ? place.line : place.hint) }), h('span', { class: 'mono', text: way })),
        h('span', { class: 'place-do' })
      )
      own.node = node
      const eye = h('button', { type: 'button', class: 'place-see', 'aria-label': `${t(M.see)}: ${t(told ? name : W.unknown)}`, onclick: () => see(place.id) }, drawing(icon('locate', { size: 16, stroke: 2.2 })))
      return h('li', { class: 'place' }, node, eye)
    }
  }

  const section = (area: Area, look: IconName, title: Text, count: string, said: Text | null, items: Item[], ...more: (HTMLElement | false)[]) => {
    const here = spot.biome === area
    const list = h('ul', { class: 'place-list', id: `places-${area}`, hidden: true })
    const toggle = h(
      'button',
      { type: 'button', class: 'region-open', 'aria-expanded': 'false', 'aria-controls': `places-${area}`, onclick: () => expand(list.hidden ? area : null) },
      drawing(icon(look, { size: 22 })),
      h('span', { class: 'region-name' }, h('b', { class: 'caps', text: t(title) }), here && h('span', { class: 'mono', text: t(L.here) })),
      h('span', { class: 'mono' }, h('span', { text: count }), said && h('span', { class: 'sr', text: ` ${t(said)}` })),
      drawing(icon('right', { size: 15, stroke: 2.4 }), 'region-arrow')
    )
    areas.set(area, { toggle, list, items })
    return h('li', null, h('div', { class: 'region-row' }, toggle, ...more), list)
  }

  const region = (id: BiomeId) => {
    const { found, total } = places.count(id)
    const name = t(biomes[id].name)
    const go = spot.biome !== id && h('button', { type: 'button', class: 'region-go', 'aria-label': `${t(L.travel)}: ${name}`, onclick: () => shell.travel(id) }, h('span', { text: t(L.travel) }))
    return section(id, biomeIcons[id], { en: `${biomes[id].name.en}.`, pt: `${biomes[id].name.pt}.` }, `${found}/${total}`, W.places, places.of(id).map(row), go)
  }

  const all = (): HTMLElement =>
    h('li', { class: 'place' }, h('button', { type: 'button', class: 'place-row is-known', onclick: () => shell.open({ kind: 'projects' }) }, drawing(icon('projects', { size: 17, stroke: 2.2 }), 'place-icon'), h('span', { class: 'place-text' }, h('b', { text: t(whole(portfolio.projects.length)) }))))

  const known = (area: Area, look: IconName, title: Text, entries: readonly Entry[], ...more: Item[]) => {
    const rowOf = ({ id, x, z, name, line, icon: mark, tone }: Entry): Item => {
      const own: Row = { area, mark: id, place: null, node: null }
      rows.push(own)
      return () => {
        const node = h(
          'button',
          { type: 'button', class: 'place-row is-known', style: `--tone:${tone}`, onclick: () => see(id) },
          drawing(icon(mark, { size: 17, stroke: 2.2 }), 'place-icon'),
          h('span', { class: 'place-text' }, h('b', { text: t(name) }), line && h('span', { text: t(line) }), h('span', { class: 'mono', text: wayTo(x, z, true) })),
          h('span', { class: 'place-do', text: t(M.see) })
        )
        own.node = node
        return h('li', { class: 'place' }, node)
      }
    }
    return entries.length ? section(area, look, title, `${entries.length}`, null, [...entries.map(rowOf), ...more]) : false
  }

  const marks = chart?.marks ?? []
  const stands = marks.filter(({ id, kind }) => isStand(id, kind)).map(({ line, ...mark }) => mark)
  const about = marks.filter(({ id, kind }) => kind === 'contact' && id.startsWith('group:')).map((mark) => ({ ...mark, line: tally(mark.request, portfolio) }))
  const node = h('ul', { class: 'map-list' }, known('crests', 'crown', M.crests, CRESTS), known('projects', 'projects', M.portfolio, stands, ...(portfolio.projects.length > stands.length ? [all] : [])), known('about', 'about', M.about, about), ...BIOMES.map(region))
  const aimed = marks.find(({ id }) => id === chart?.goal?.id)
  expand((aimed && rowsOf(aimed)[0]?.area) ?? places.target?.biome ?? 'crests')
  refresh()

  return {
    node,
    refresh,
    reveal(mark: Mark | null) {
      const own = mark ? rowsOf(mark) : []
      const shown = own.find(({ area }) => !areas.get(area)!.list.hidden) ?? own[0]
      if (shown) expand(shown.area)
      else if (mark?.kind === 'project') expand('projects')
      for (const row of rows) row.node?.classList.toggle('is-picked', own.includes(row))
      if (!shown) return
      const side = node.parentElement
      if (side && getComputedStyle(side).overflowY === 'auto') shown.node?.scrollIntoView({ block: 'nearest' })
    }
  }
}
