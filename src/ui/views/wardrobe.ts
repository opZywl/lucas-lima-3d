import '../styles/wardrobe.css'
import { groupOf } from '../../progress/catalogue'
import type { Reward, RewardKind } from '../../progress/rewards'
import { drawing, h } from '../dom'
import { icon } from '../icons'
import { heading, type Shell, type View } from '../shell'
import { W, missing, missingAny } from '../words'
import { drawHat, drawPaint } from './samples'

const RANGES: { kind: RewardKind; title: keyof typeof W }[] = [
  { kind: 'hat', title: 'hats' },
  { kind: 'paint', title: 'paints' }
]

export function wardrobe(shell: Shell): View {
  const { locale, achievements } = shell
  const { t } = locale
  const { wardrobe: model } = achievements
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
  const node = h(
    'div',
    { class: 'wardrobe', 'data-scroll': true },
    heading('wardrobe', locale),
    ...RANGES.map(({ kind, title }) => {
      const own = model.list.filter((reward) => reward.kind === kind)
      return h('section', null, h('h3', null, h('span', { text: t(W[title]) }), h('span', { class: 'mono', text: `${own.filter((reward) => model.open(reward.id)).length}/${own.length}` })), h('ul', null, ...own.map(card)))
    })
  )
  refresh()
  return { node, layout: 'wardrobe', grid: true }
}
