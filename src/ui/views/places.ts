import { heading as compass, type PlaceState } from '../../progress/places'
import { TONES } from '../../progress/tones'
import { BIOMES, type BiomeId } from '../../types'
import { biomeIcons } from '../chart'
import { drawing, h } from '../dom'
import { icon } from '../icons'
import { L, biomes } from '../labels'
import type { Shell } from '../shell'
import { W, winds } from '../words'

const tidy = (gap: number, exact: boolean) => (exact ? Math.max(5, Math.round(gap / 5) * 5) : Math.max(50, Math.round(gap / 50) * 50))

export function placeMarks(shell: Shell, at: (x: number, z: number) => string, pick: (id: string) => void) {
  const { achievements, locale } = shell
  const { places } = achievements
  return places.list.map((place) => {
    const known = places.known(place.id)
    const followed = places.target === place
    return h(
      'button',
      { type: 'button', class: `map-spot${known ? ' is-known' : ''}${followed ? ' is-followed' : ''}`, style: `${at(place.x, place.z)};--tone:${TONES[place.biome]}`, tabindex: '-1', 'aria-hidden': 'true', onclick: () => pick(place.id) },
      h('i', null, drawing(icon(known ? 'pin' : 'question', { size: known ? 12 : 11, stroke: known ? 2.4 : 3.2 }))),
      h('span', { class: 'tip' }, h('b', { text: locale.t(known ? place.name : W.unknown) }))
    )
  })
}

export function placeList(shell: Shell) {
  const { achievements, locale, spot, started } = shell
  const { places } = achievements
  const { t } = locale
  const regions = new Map<BiomeId, { toggle: HTMLButtonElement; list: HTMLElement }>()
  const rows = new Map<string, HTMLButtonElement>()

  const expand = (id: BiomeId | null) => {
    for (const [biome, { toggle, list }] of regions) {
      const open = biome === id
      toggle.setAttribute('aria-expanded', String(open))
      list.hidden = !open
    }
  }

  const row = (place: PlaceState) => {
    const followed = places.target?.id === place.id
    const dx = place.x - spot.x
    const dz = place.z - spot.z
    const way = `${tidy(Math.hypot(dx, dz), place.found)} m ${t(winds[compass(dx, dz)])}`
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
    return h('li', null, button)
  }

  const region = (id: BiomeId) => {
    const here = spot.biome === id
    const { found, total } = places.count(id)
    const list = h('ul', { class: 'place-list', id: `places-${id}`, hidden: true }, ...places.of(id).map(row))
    const toggle = h(
      'button',
      { type: 'button', class: 'region-open', 'aria-expanded': 'false', 'aria-controls': `places-${id}`, onclick: () => expand(list.hidden ? id : null) },
      drawing(icon(biomeIcons[id], { size: 22 })),
      h('b', { class: 'caps', text: `${t(biomes[id].name)}.` }),
      h('span', { class: 'mono' }, h('span', { text: `${found}/${total}` }), h('span', { class: 'sr', text: ` ${t(W.places)}` })),
      drawing(icon('right', { size: 15, stroke: 2.4 }), 'region-arrow')
    )
    regions.set(id, { toggle, list })
    const go = here ? h('span', { class: 'mono region-here', text: t(L.here) }) : h('button', { type: 'button', class: 'region-go', 'aria-label': `${t(L.travel)}: ${t(biomes[id].name)}`, onclick: () => shell.travel(id) }, h('span', { text: t(L.travel) }))
    return h('li', null, h('div', { class: 'region-row' }, toggle, go), list)
  }

  const node = h('ul', { class: 'map-list' }, ...BIOMES.map(region))
  expand(places.target?.biome ?? spot.biome)
  return {
    node,
    reveal(id: string) {
      const place = places.get(id)
      if (!place) return
      expand(place.biome)
      const target = rows.get(id)
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'center' })
    }
  }
}
