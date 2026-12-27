import { carousel } from '../../portfolio/carousel'
import '../styles/map.css'
import { mapHints } from '../controls'
import { h } from '../dom'
import { Atlas } from '../map/atlas'
import { isStand } from '../map/marks'
import { heading, type Shell, type View } from '../shell'
import { placeList } from './places'

export function map(shell: Shell): View {
  const { locale, device } = shell
  const atlas = new Atlas(shell)
  const list = placeList(shell, (id) => atlas.see(id))
  atlas.onPick = (mark) => mark && list.reveal(mark)
  atlas.onAim = () => list.refresh()
  const side = h('div', { class: 'map-side', 'data-scroll': true }, heading('map', locale), list.node, h('p', { class: 'mono map-hint', text: locale.t(mapHints[device]) }))
  const node = h('div', { class: 'map', 'data-scroll': true }, atlas.node, side)
  const bound = () => !!shell.chart?.goal?.stand
  let kept = carousel.held && !bound()
  atlas.onGo = (mark) => (kept ||= isStand(mark.id, mark.kind))
  return {
    node,
    layout: 'map',
    mounted() {
      carousel.held = true
      atlas.open()
    },
    dispose() {
      carousel.held = kept || bound()
      atlas.close()
    },
    key: (code) => atlas.key(code)
  }
}
