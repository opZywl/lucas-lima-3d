import './styles/loader.css'
import type { Device } from '../input/mapping'
import type { Lang, Text } from '../types'
import { h, drawing, setText } from './dom'
import { drawHints } from './glyphs'
import { icon } from './icons'
import type { Locale } from './i18n'
import { L } from './labels'

export const SITE_URL = 'https://lucas-lima.xyz'
export const REPOSITORY = 'https://github.com/opZywl/lucas-lima-3d'

const CELLS = [
  [2, 1, 7], [5, 0, 4], [9, 3, 9], [12, 1, 5], [14, 5, 8], [7, 6, 4], [3, 8, 8], [11, 9, 5], [16, 8, 9], [18, 3, 4], [6, 11, 6], [13, 12, 7]
]

export function languageSwitch(locale: Locale, change: (lang: Lang) => void) {
  const buttons = (['en', 'pt'] as const).map((lang) =>
    h('button', { type: 'button', class: 'lang-option', lang: lang === 'pt' ? 'pt-BR' : 'en', 'aria-pressed': String(locale.lang === lang), 'aria-label': lang === 'pt' ? 'Português' : 'English', text: lang.toUpperCase(), onclick: () => change(lang) })
  )
  return h('div', { class: 'lang', role: 'group', 'aria-label': locale.t(L.language) }, ...buttons)
}

export class Loader {
  readonly element: HTMLElement
  onStart: () => void = () => {}
  onLang: (lang: Lang) => void = () => {}
  #locale: Locale
  #ratio = 0
  #label: Text = L.loading
  #state: 'loading' | 'ready' | 'held' | 'failed' = 'loading'
  #device: Device
  #percent = h('b', { text: '000%' })
  #what = h('span', null)
  #line = h('i', null)
  #bar = h('div', { class: 'loader-line', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, this.#line)
  #start = h('button', { type: 'button', class: 'button solid loader-start', disabled: true })
  #site = h('a', { class: 'button', href: SITE_URL })
  #top = h('header', { class: 'loader-top' })
  #tag = h('p', { class: 'mono' })
  #keys = h('ul', { class: 'loader-keys mono' })

  constructor(locale: Locale, device: Device) {
    this.#locale = locale
    this.#device = device
    this.#start.addEventListener('click', () => (this.#state === 'failed' ? location.reload() : this.onStart()))
    this.element = h(
      'section',
      { class: 'loader', 'data-state': 'loading', 'aria-labelledby': 'loader-title' },
      h('div', { class: 'loader-cells', 'aria-hidden': 'true' }, ...CELLS.map(([x, y, strength], index) => h('i', { style: `left:${x * 40}px;top:${y * 40}px;--o:${strength / 60};--d:${-index * 0.83}s` }))),
      this.#top,
      h('div', { class: 'loader-main' }, this.#tag, h('h1', { class: 'title loader-title', id: 'loader-title', 'aria-label': 'Lucas Lima 3D' }, h('span', { text: 'LUCAS' }), h('span', { text: 'LIMA 3D' }, h('i', { class: 'loader-dot', text: '.' })))),
      h('div', { class: 'loader-foot' }, this.#bar, h('div', { class: 'loader-row' }, h('p', { class: 'mono loader-status' }, this.#percent, this.#what), h('div', { class: 'loader-actions' }, this.#start, this.#site)), this.#keys)
    )
    this.write()
  }

  get isReady() {
    return this.#state === 'ready'
  }

  write() {
    const { t } = this.#locale
    this.#top.replaceChildren(
      h('a', { class: 'loader-brand mono', href: SITE_URL, target: '_blank', rel: 'noopener' }, drawing(icon('brace', { size: 22 })), h('span', { text: 'lucas-lima.xyz' })),
      languageSwitch(this.#locale, (lang) => this.onLang(lang))
    )
    setText(this.#tag, t(L.tag))
    this.#start.replaceChildren(h('span', { text: t(this.#state === 'failed' ? L.retry : L.drive) }), drawing(icon(this.#state === 'failed' ? 'respawn' : 'right', { size: 18, stroke: 2.4 })))
    setText(this.#site, t(L.site))
    this.#bar.setAttribute('aria-label', t(L.loading))
    this.#keys.replaceChildren(...drawHints(this.#device, t, 5))
    this.#status()
  }

  setDevice(device: Device) {
    this.#device = device
    this.#keys.replaceChildren(...drawHints(device, this.#locale.t, 5))
  }

  progress(ratio: number, label?: Text) {
    if (this.#state === 'failed') return
    this.#ratio = Math.min(1, Math.max(this.#ratio, ratio))
    if (label) this.#label = label
    if (this.#state === 'ready') return
    this.#show()
  }

  #show() {
    this.#line.style.transform = `scaleX(${this.#ratio.toFixed(3)})`
    this.#bar.setAttribute('aria-valuenow', String(Math.floor(this.#ratio * 100)))
    this.#status()
  }

  ready() {
    if (this.#state !== 'loading') return
    this.progress(1)
    this.#state = 'ready'
    this.#ratio = 0
    this.element.dataset.state = 'ready'
    this.#start.disabled = false
    this.write()
    const idle = !document.activeElement || document.activeElement === document.body
    if (idle && this.#device !== 'touch') this.#start.focus({ preventScroll: true })
  }

  hold() {
    if (this.#state !== 'ready') return
    this.#state = 'held'
    this.element.dataset.state = 'held'
    this.#start.disabled = true
    this.#show()
  }

  fail() {
    this.#state = 'failed'
    this.element.dataset.state = 'failed'
    this.#start.disabled = false
    this.#start.classList.remove('solid')
    this.#site.classList.add('solid')
    this.write()
  }

  async leave() {
    this.element.classList.add('is-leaving')
    await Promise.allSettled(this.element.getAnimations().map((animation) => animation.finished))
    this.element.remove()
  }

  #status() {
    const { t } = this.#locale
    const failed = this.#state === 'failed'
    const ready = this.#state === 'ready'
    setText(this.#percent, failed ? t(L.failed) : `${String(ready ? 100 : Math.floor(this.#ratio * 100)).padStart(3, '0')}%`)
    setText(this.#what, failed ? t(L.failedLine) : t(ready ? L.ready : this.#label))
  }
}
