import '../styles/options.css'
import type { Device } from '../../input/mapping'
import type { Lang, Text } from '../../types'
import { controls as table } from '../controls'
import { drawing, h, type Child } from '../dom'
import { drawGlyph } from '../glyphs'
import { icon, type IconName } from '../icons'
import { same } from '../i18n'
import { L, count, distances, motions, tiers } from '../labels'
import { split, type Shell, type View } from '../shell'

let serial = 0

function choice<T extends string>(shell: Shell, label: string, options: Record<T, Text>, value: T, change: (value: T) => void) {
  const name = `choice-${++serial}`
  return h(
    'div',
    { class: 'choice', role: 'radiogroup', 'aria-label': label },
    ...(Object.keys(options) as T[]).map((key) =>
      h('label', null, h('input', { type: 'radio', name, value: key, checked: key === value, onchange: () => change(key) }), h('span', { text: shell.locale.t(options[key]) }))
    )
  )
}

const line = (label: string, control: Child, note?: string) => h('div', { class: 'option' }, h('span', { class: 'option-name', 'aria-hidden': 'true', text: label }), note && h('span', { class: 'mono option-note', text: note }), control)

function slider(label: string, value: number, change: (value: number) => void) {
  const shown = h('output', { class: 'mono', text: String(Math.round(value * 100)) })
  const input = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(value * 100), 'aria-label': label })
  const paint = () => input.style.setProperty('--fill', `${input.value}%`)
  input.addEventListener('input', () => {
    shown.textContent = input.value
    paint()
    change(Number(input.value) / 100)
  })
  paint()
  return h('div', { class: 'slider' }, input, shown)
}

export function settings(shell: Shell): View {
  const { locale, settings: store, achievements } = shell
  const { t } = locale
  const { values } = store
  const languages: Record<Lang, Text> = { en: same('English'), pt: same('Português') }
  const erase = h('button', { type: 'button', class: 'button', text: t(L.erase), disabled: achievements.done === 0 && achievements.list.every((item) => item.value === 0) })
  erase.addEventListener('click', () => {
    achievements.reset()
    erase.textContent = t(L.erased)
    erase.disabled = true
  })
  const body: Child[] = [
    line(t(L.language), choice(shell, t(L.language), languages, values.lang, (lang) => shell.setLang(lang))),
    line(t(L.audio), choice(shell, t(L.audio), { on: L.on, off: L.off }, values.muted ? 'off' : 'on', (value) => store.set('muted', value === 'off'))),
    line(t(L.music), slider(t(L.music), values.music, (value) => store.set('music', value))),
    line(t(L.effects), slider(t(L.effects), values.effects, (value) => store.set('effects', value))),
    line(t(L.quality), choice(shell, t(L.quality), tiers, values.quality, (value) => store.set('quality', value))),
    line(t(L.distance), choice(shell, t(L.distance), distances, values.camera, (value) => store.set('camera', value))),
    line(t(L.motion), choice(shell, t(L.motion), motions, values.motion, (value) => store.set('motion', value)))
  ]
  if (document.fullscreenEnabled) {
    const full = () => !!document.fullscreenElement
    const button = h('button', { type: 'button', class: 'button' }, drawing(icon('expand', { size: 16 })), h('span', { text: t(full() ? L.leave : L.enter) }))
    button.addEventListener('click', async () => {
      await (full() ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
      button.lastElementChild!.textContent = t(full() ? L.leave : L.enter)
    })
    body.push(line(t(L.screen), button))
  }
  body.push(line(t(L.progress), erase, `${achievements.done}/${achievements.list.length}`))
  return { node: split(shell, 'settings', null, [h('div', { class: 'options' }, ...body)]), layout: 'split' }
}

const devices: Record<Device, { label: Text; icon: IconName }> = {
  keyboard: { label: L.keyboard, icon: 'keyboard' },
  gamepad: { label: L.gamepad, icon: 'gamepad' },
  touch: { label: L.touch, icon: 'touch' }
}

export function controls(shell: Shell): View {
  const { t } = shell.locale
  const list = h('dl', { class: 'keys-table' })
  const show = (device: Device) => list.replaceChildren(...table.map((control) => h('div', null, h('dt', { text: t(control.label) }), h('dd', null, ...control[device].map((glyph) => drawGlyph(glyph, t))))))
  show(shell.device)
  const labels = { keyboard: devices.keyboard.label, gamepad: devices.gamepad.label, touch: devices.touch.label }
  return { node: split(shell, 'controls', null, [h('div', { class: 'keys-choice' }, choice(shell, t(L.driving), labels, shell.device, show)), list]), layout: 'split' }
}

export function achievements(shell: Shell): View {
  const { t } = shell.locale
  const { list, done } = shell.achievements
  const items = list.map((item) =>
    h(
      'li',
      { class: item.done ? 'is-done' : '' },
      drawing(icon(item.done ? 'check' : 'lock', { size: 18, stroke: 2.4 })),
      h('div', { class: 'trophy-text' }, h('b', { text: t(item.title) }), h('p', { text: t(item.hint) })),
      item.total > 1 && h('span', { class: 'mono', text: `${item.value}/${item.total}` }),
      item.total > 1 && !item.done && h('i', { class: 'trophy-line', style: `--share:${(item.value / item.total).toFixed(3)}` })
    )
  )
  return { node: split(shell, 'achievements', count.done(done, list.length), [h('ul', { class: 'trophies' }, ...items)]), layout: 'split' }
}
