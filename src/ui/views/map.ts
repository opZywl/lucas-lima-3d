import { rest } from '../../core/rest'
import { carousel } from '../../portfolio/carousel'
import type { Lang } from '../../types'
import '../styles/map.css'
import type { Chart } from '../chart'
import { h, setText } from '../dom'
import { Atlas } from '../map/atlas'
import { isStand } from '../map/marks'
import { HINTS } from '../map/words'
import { heading, type Shell, type View } from '../shell'
import { placeList } from './places'

let made: { chart: Chart; lang: Lang; atlas: Atlas; left: boolean } | null = null

const bound = (shell: Shell) => {
  const { lang } = shell.locale
  const chart = shell.chart!
  if (made?.chart !== chart || made.lang !== lang) made = { chart, lang, atlas: new Atlas(shell), left: true }
  return made
}

export async function readyMap(shell: Shell, root: HTMLElement) {
  const { atlas } = bound(shell)
  await atlas.prepare()
  if (shell.started) return
  const pause = rest()
  if (pause) await pause
  const { node } = map(shell)
  node.classList.add('is-rehearsal')
  node.inert = true
  root.append(node)
  atlas.rehearse()
  node.remove()
}

export function map(shell: Shell): View {
  const { locale, device } = shell
  const own = bound(shell)
  const { atlas } = own
  const deeper = !!document.querySelector('.panel[open]')
  const title = heading('map', locale)
  const hint = h('p', { class: 'mono map-hint', text: locale.t(HINTS[device]) })
  const side = h('div', { class: 'map-side', 'data-scroll': true }, title, hint)
  let listed = false
  const enlist = () => {
    if (listed) return
    listed = true
    const list = placeList(shell, (id) => atlas.see(id))
    atlas.onPick = (mark) => list.reveal(mark)
    atlas.onAim = () => list.refresh()
    hint.after(list.node)
    if (atlas.picked) list.reveal(atlas.picked)
  }
  atlas.onSettled = enlist
  atlas.onDevice = (now) => setText(hint, locale.t(HINTS[now]))
  const node = h('div', { class: 'map', 'data-scroll': true }, atlas.node, side)
  const standing = () => !!shell.chart?.goal?.stand
  let kept = carousel.held && !standing()
  atlas.onGo = (mark) => (kept ||= isStand(mark.id, mark.kind))
  return {
    node,
    layout: 'map',
    mounted() {
      carousel.held = true
      node.closest('dialog')?.addEventListener('close', () => (own.left = true), { once: true })
      atlas.open(!own.left)
      own.left = false
      if (deeper) enlist()
    },
    dispose() {
      carousel.held = kept || standing()
      atlas.close()
    },
    key: (code) => atlas.key(code),
    back: () => atlas.fold()
  }
}
