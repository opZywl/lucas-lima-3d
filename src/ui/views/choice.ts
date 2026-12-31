import '../styles/choice.css'
import type { Text } from '../../types'
import { h } from '../dom'
import type { Shell } from '../shell'

let serial = 0

export function choice<T extends string>(shell: Shell, label: string, options: Record<T, Text>, value: T, change: (value: T) => void, notes?: Record<T, string>) {
  const name = `choice-${++serial}`
  return h(
    'div',
    { class: 'choice', role: 'radiogroup', 'aria-label': label },
    ...(Object.keys(options) as T[]).map((key) =>
      h('label', null, h('input', { type: 'radio', name, value: key, checked: key === value, onchange: () => change(key) }), h('span', null, shell.locale.t(options[key]), notes && h('i', { class: 'mono', text: notes[key] })))
    )
  )
}
