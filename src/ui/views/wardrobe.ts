import '../styles/wardrobe.css'
import { groupOf } from '../../progress/catalogue'
import type { Reward, RewardKind } from '../../progress/rewards'
import { drawing, h } from '../dom'
import { icon } from '../icons'
import { sections } from '../labels'
import { heading, type Shell, type View } from '../shell'
import { W, missing, missingAny } from '../words'
import { choice } from './choice'
import { drawHat, drawPaint } from './samples'

const TITLES = { hat: W.hats, paint: W.paints }
const KINDS = Object.keys(TITLES) as RewardKind[]

let shown: RewardKind = 'hat'

export function wardrobe(shell: Shell, wanted?: string): View {
  const { locale, achievements } = shell
  const { t } = locale
  const { wardrobe: model } = achievements
  const fresh = wanted ? model.get(wanted) : null
  if (fresh) shown = fresh.kind
  const buttons = new Map<string, HTMLButtonElement>()
  const refresh = () => {
    for (const reward of model.list) {
      const button = buttons.get(reward.id)
      const worn = model.worn[reward.kind] === reward.id
      if (!button) continue
      button.setAttribute('aria-pressed', String(worn))
      const state = button.querySelector('.garment-state')
      if (state && model.open(reward.id)) state.textContent = t(worn ? W.wearing : W.wear)
    }
  }
  const need = (reward: Reward) => {
    const left = Math.max(1, reward.need - model.count(reward))
    return t(reward.group && reward.group !== 'total' ? missing(left, groupOf.get(reward.group)!.name) : missingAny(left))
  }
  const card = (reward: Reward) => {
    const open = model.open(reward.id)
    const button = h(
      'button',
      { type: 'button', class: `garment${open ? '' : ' is-locked'}`, 'aria-disabled': open ? null : 'true', onclick: () => open && model.wear(reward.id) && refresh() },
      reward.kind === 'paint' ? drawPaint(reward, open) : drawHat(reward, open),
      h('b', { text: t(reward.name) }),
      h('span', { class: 'garment-state', text: open ? '' : need(reward) }),
      !open && h('i', { class: 'garment-line', 'aria-hidden': 'true', style: `--share:${Math.min(1, model.count(reward) / reward.need).toFixed(3)}` }),
      !open && drawing(icon('lock', { size: 14, stroke: 2.6 }), 'garment-lock')
    )
    buttons.set(reward.id, button)
    return h('li', null, button)
  }
  const own = (kind: RewardKind) => model.list.filter((reward) => reward.kind === kind)
  const tally = (kind: RewardKind) => `${own(kind).filter((reward) => model.open(reward.id)).length}/${own(kind).length}`
  const center = () => {
    const item = buttons.get(fresh?.kind === shown ? fresh.id : model.worn[shown])!.parentElement!
    const list = item.parentElement!
    const [inner, outer] = [item, list].map((box) => box.getBoundingClientRect())
    list.scrollLeft += inner.left + inner.width / 2 - outer.left - outer.width / 2
  }
  const show = (kind: RewardKind) => {
    shown = node.dataset.shown = kind
    center()
  }
  const node = h(
    'div',
    { class: 'wardrobe', 'data-shown': shown, 'data-scroll': true },
    heading('wardrobe', locale),
    h('div', { class: 'wardrobe-parts' }, choice(shell, t(sections.wardrobe), TITLES, shown, show, { hat: tally('hat'), paint: tally('paint') })),
    ...KINDS.map((kind) => h('section', { 'data-kind': kind }, h('h3', null, h('span', { text: t(TITLES[kind]) }), h('span', { class: 'mono', text: tally(kind) })), h('ul', null, ...own(kind).map(card))))
  )
  const watch = new ResizeObserver(() => shell.stage(node.closest<HTMLElement>('.panel')))
  refresh()
  return {
    node,
    layout: 'wardrobe',
    note: t(sections.wardrobe),
    grid: true,
    focus: fresh ? buttons.get(fresh.id) : undefined,
    mounted: () => {
      center()
      if (fresh) buttons.get(fresh.id)!.scrollIntoView({ block: 'nearest' })
      const panel = node.closest('.panel')!
      for (const box of [panel, panel.parentElement!]) watch.observe(box)
    },
    dispose: () => {
      watch.disconnect()
      shell.stage(null)
    }
  }
}
