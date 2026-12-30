import '../styles/achievements.css'
import { groupOf } from '../../progress/catalogue'
import type { GroupReading } from '../achievements'
import { amount, clock, hours, kilometres } from '../amounts'
import { cup } from '../art/cup'
import { drawing, h, type Child } from '../dom'
import { icon, type IconName } from '../icons'
import { sections } from '../labels'
import { split, type Shell, type View } from '../shell'
import { W } from '../words'
import { eraser } from './eraser'

export function achievements(shell: Shell): View {
  const { locale, achievements: model } = shell
  const { t, lang } = locale
  const { list, done, tally, groups, wardrobe } = model
  const total = list.length
  const share = total ? done / total : 0
  const finished = model.ledger.finished
  const facts: [string, string | false][] = [
    [t(W.time), hours(tally.minutes)],
    [t(W.distance), kilometres(tally.km, lang)],
    [t(W.lap), tally.best > 0 && clock(tally.best, lang)],
    [t(W.jump), tally.jump > 0 && `${tally.jump} m`],
    [t(W.speed), tally.speed > 0 && `${tally.speed} km/h`],
    [t(W.finished), finished > 0 && hours(finished)]
  ]
  const worn = wardrobe.list.filter((reward) => reward.need > 0)
  let again: ReturnType<typeof setTimeout> | undefined
  const side: Child[] = [
    h(
      'div',
      { class: 'tally' },
      h('p', { class: 'tally-count' }, h('b', { text: String(done) }), h('span', { text: `/${total}` }), h('span', { class: 'mono', text: `${Math.floor(share * 100)}% ${t(W.percent)}` })),
      h('i', { class: 'tally-line', 'aria-hidden': 'true', style: `--share:${share.toFixed(3)}` }),
      h('dl', { class: 'tally-facts' }, ...facts.map(([label, value]) => value && h('div', null, h('dt', { text: label }), h('dd', { text: value })))),
      h(
        'div',
        { class: 'tally-buttons' },
        h('button', { type: 'button', class: 'button solid', 'aria-label': t(sections.wardrobe), onclick: () => shell.open({ kind: 'achievements', part: 'wardrobe' }) }, drawing(icon('hat', { size: 17 })), h('span', { text: t(W.wardrobe) }), h('span', { class: 'tally-share', text: `${worn.filter((reward) => wardrobe.open(reward.id)).length}/${worn.length}` })),
        eraser(shell, () => {
          again = setTimeout(() => shell.swap({ kind: 'achievements' }), 900)
        })
      )
    ),
    cup(share).node
  ]

  const item = (goal: GroupReading['goals'][number]) => {
    const secret = goal.hidden && !goal.done
    const name = (secret ? 'question' : (goal.icon ?? groupOf.get(goal.group)!.icon)) as IconName
    const counted = goal.total > 1 && !secret
    return h(
      'li',
      { class: `goal${goal.done ? ' is-done' : ''}${secret ? ' is-secret' : ''}` },
      drawing(icon(name, { size: 18 }), 'goal-icon'),
      h('div', { class: 'goal-text' }, h('b', { text: secret ? '???' : t(goal.title), 'aria-label': secret && t(W.hidden) }), h('p', { text: t(secret ? W.secret : goal.hint) }), goal.done && h('span', { class: 'sr', text: t(W.done) })),
      counted && !goal.done && h('span', { class: 'mono goal-count', text: amount(goal.value, goal.total, lang, goal.unit) }),
      goal.done && drawing(icon('check', { size: 15, stroke: 3.2 }), 'goal-check'),
      counted && !goal.done && goal.value > 0 && h('i', { class: 'goal-line', 'aria-hidden': 'true', style: `--share:${Math.min(1, goal.value / goal.total).toFixed(3)}` })
    )
  }

  const body = groups.map((group) =>
    h(
      'section',
      { class: `goals${group.done === group.goals.length ? ' is-full' : ''}` },
      h('h3', null, drawing(icon(group.icon as IconName, { size: 18 })), h('span', { text: t(group.name) }), h('span', { class: 'mono', text: `${group.done}/${group.goals.length}` }), h('i', { 'aria-hidden': 'true', style: `--share:${(group.done / group.goals.length).toFixed(3)}` })),
      h('ul', null, ...group.goals.map(item))
    )
  )
  return { node: split(shell, 'achievements', body, side), layout: 'split', dispose: () => clearTimeout(again) }
}
