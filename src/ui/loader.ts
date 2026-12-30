import './styles/loader.css'
import type { Device } from '../input/mapping'
import type { Lang, Text } from '../types'
import { h, drawing, setText } from './dom'
import { hints } from '../input/guide'
import { drawGlyph } from './glyphs'
import { icon } from './icons'
import type { Locale } from './i18n'
import { L } from './labels'

export const SITE_URL = 'https://lucas-lima.xyz'
export const REPOSITORY = 'https://github.com/opZywl/lucas-lima-3d'

export function languageSwitch(locale: Locale, change: (lang: Lang) => void) {
  const buttons = (['en', 'pt'] as const).map((lang) =>
    h('button', { type: 'button', class: 'lang-option', lang: lang === 'pt' ? 'pt-BR' : 'en', 'aria-pressed': String(locale.lang === lang), 'aria-label': lang === 'pt' ? 'Português' : 'English', text: lang.toUpperCase(), onclick: () => change(lang) })
  )
  return h('div', { class: 'lang', role: 'group', 'aria-label': locale.t(L.language) }, ...buttons)
}

const OFFLINE: Text = { en: 'no connection, waiting for it to come back', pt: 'sem internet, esperando ela voltar' }

type State = 'loading' | 'lit' | 'held' | 'ready' | 'failed'

export class Loader {
  readonly element: HTMLElement
  onStart: () => void = () => {}
  onLang: (lang: Lang) => void = () => {}
  #locale: Locale
  #ratio = 0
  #label: Text = L.loading
  #state: State = 'loading'
  #device: Device
  #percent = h('b', { text: '000%' })
  #what = h('span', null)
  #bar = h('p', { class: 'mono loader-status', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, this.#percent, this.#what)
  #start = h('button', { type: 'button', class: 'button solid loader-start', disabled: true })
  #site = h('a', { class: 'button', href: SITE_URL })
  #top = h('header', { class: 'loader-top' })
  #hint = h('p', { class: 'loader-hint mono' })
  #line = new AbortController()

  constructor(locale: Locale, device: Device) {
    this.#locale = locale
    this.#device = device
    this.#start.addEventListener('click', () => (this.#state === 'failed' ? location.reload() : this.onStart()))
    this.element = h(
      'section',
      { class: 'loader', 'data-state': 'loading', 'aria-labelledby': 'loader-title' },
      this.#top,
      this.#hint,
      h('div', { class: 'loader-foot' }, h('div', { class: 'loader-name' }, h('h1', { class: 'title loader-title', id: 'loader-title', 'aria-label': 'Lucas Lima 3D' }, h('span', { text: 'LUCAS LIMA 3D' }), h('i', { class: 'loader-dot', text: '.' })), this.#bar), h('div', { class: 'loader-actions' }, this.#start, this.#site))
    )
    this.element.addEventListener('click', ({ target }) => {
      if (this.isLit && target instanceof Element && !target.closest('a, button')) this.onStart()
    })
    for (const turn of ['online', 'offline']) addEventListener(turn, () => this.#status(), { signal: this.#line.signal })
    this.write()
  }

  get isLit() {
    return this.#state !== 'loading' && this.#state !== 'failed'
  }

  write() {
    const { t } = this.#locale
    const { activeElement } = document
    const held = activeElement instanceof HTMLElement && this.#top.contains(activeElement) ? activeElement.lang : ''
    this.#top.replaceChildren(
      h('a', { class: 'loader-brand mono', href: SITE_URL, target: '_blank', rel: 'noopener' }, drawing(icon('brace', { size: 22 })), h('span', { text: 'lucas-lima.xyz' })),
      languageSwitch(this.#locale, (lang) => this.onLang(lang))
    )
    if (held) this.#top.querySelector<HTMLElement>(`[lang="${held}"]`)?.focus({ preventScroll: true })
    this.#start.replaceChildren(h('span', { text: t(this.#state === 'failed' ? L.retry : L.drive) }), drawing(icon(this.#state === 'failed' ? 'respawn' : 'right', { size: 18, stroke: 2.4 })))
    setText(this.#site, t(L.site))
    this.#bar.setAttribute('aria-label', t(L.loading))
    this.#invite()
    this.#status()
  }

  setDevice(device: Device) {
    this.#device = device
    this.#invite()
  }

  #invite() {
    const { t } = this.#locale
    const touch = this.#device === 'touch'
    const held = this.#state === 'held'
    const keys = held || touch ? [] : hints[this.#device][0].keys.map((glyph) => drawGlyph(glyph, t))
    this.#hint.replaceChildren(...(keys.length ? [h('span', { class: 'keys' }, ...keys)] : []), h('span', { text: t(held ? L.soon : touch ? L.tap : L.push) }))
  }

  progress(ratio: number, label?: Text) {
    if (this.#state === 'failed') return
    this.#ratio = Math.min(1, Math.max(this.#ratio, ratio))
    if (label) this.#label = label
    this.#bar.setAttribute('aria-valuenow', String(Math.floor(this.#ratio * 100)))
    this.#status()
  }

  #turn(state: State) {
    this.#state = state
    this.element.dataset.state = state
    this.write()
  }

  light() {
    if (this.#state !== 'loading') return
    this.#start.disabled = false
    this.#turn('lit')
    const idle = !document.activeElement || document.activeElement === document.body
    if (idle && this.#device !== 'touch') this.#start.focus({ preventScroll: true })
  }

  ready() {
    if (this.#state !== 'lit') return
    this.progress(1)
    this.#turn('ready')
  }

  hold() {
    if (this.#state !== 'lit') return false
    this.#start.disabled = true
    this.#turn('held')
    return true
  }

  fail() {
    this.#start.disabled = false
    this.#start.classList.remove('solid')
    this.#site.classList.add('solid')
    this.#turn('failed')
  }

  async leave() {
    this.#line.abort()
    this.element.classList.add('is-leaving')
    await Promise.allSettled(this.element.getAnimations().map((animation) => animation.finished))
    this.element.remove()
  }

  #status() {
    const { t } = this.#locale
    const failed = this.#state === 'failed'
    const ready = this.#state === 'ready'
    setText(this.#percent, failed ? t(L.failed) : `${String(ready ? 100 : Math.floor(this.#ratio * 100)).padStart(3, '0')}%`)
    setText(this.#what, t(failed ? L.failedLine : ready ? L.ready : navigator.onLine === false ? OFFLINE : this.#label))
  }
}
