import '../styles/options.css'
import type { Device } from '../../input/mapping'
import type { Lang, Text } from '../../types'
import { controls as table } from '../../input/guide'
import { mixer } from '../art/mixer'
import { wheel } from '../art/wheel'
import { drawing, h, type Child } from '../dom'
import { drawGlyph } from '../glyphs'
import { icon, type IconName } from '../icons'
import { same } from '../i18n'
import { L, distances, motions, tiers } from '../labels'
import { split, type Shell, type View } from '../shell'
import { eraser } from './eraser'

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
  const steps = Object.keys(tiers)
  const art = mixer([values.music, values.effects, steps.indexOf(values.quality) / (steps.length - 1)])
  const body: Child[] = [
    line(t(L.language), choice(shell, t(L.language), languages, values.lang, (lang) => shell.setLang(lang))),
    line(t(L.audio), choice(shell, t(L.audio), { on: L.on, off: L.off }, values.muted ? 'off' : 'on', (value) => store.set('muted', value === 'off'))),
    line(t(L.music), slider(t(L.music), values.music, (value) => {
      store.set('music', value)
      art.set(0, value)
    })),
    line(t(L.effects), slider(t(L.effects), values.effects, (value) => {
      store.set('effects', value)
      art.set(1, value)
    })),
    line(t(L.quality), choice(shell, t(L.quality), tiers, values.quality, (value) => {
      store.set('quality', value)
      art.set(2, steps.indexOf(value) / (steps.length - 1))
    })),
    line(t(L.distance), choice(shell, t(L.distance), distances, values.camera, (value) => store.set('camera', value))),
    line(t(L.motion), choice(shell, t(L.motion), motions, values.motion, (value) => store.set('motion', value)))
  ]
  if (document.fullscreenEnabled) {
    const full = () => !!document.fullscreenElement
    const button = h('button', { type: 'button', class: 'button' }, drawing(icon('expand', { size: 16 })), h('span', null))
    const name = () => {
      const label = t(full() ? L.leave : L.enter)
      button.lastElementChild!.textContent = label
      button.setAttribute('aria-label', `${t(L.screen)}: ${label}`)
    }
    button.addEventListener('click', async () => {
      await (full() ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
      name()
    })
    name()
    body.push(line(t(L.screen), button))
  }
  body.push(line(t(L.progress), eraser(shell), `${achievements.done}/${achievements.list.length}`))
  return { node: split(shell, 'settings', [h('div', { class: 'options' }, ...body)], art), layout: 'split' }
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
  return { node: split(shell, 'controls', [h('div', { class: 'keys-choice' }, choice(shell, t(L.driving), labels, shell.device, show)), list], wheel()), layout: 'split' }
}
