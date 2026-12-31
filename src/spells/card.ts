import './card.css'
import type { Text } from '../types'
import { h, setText } from '../ui/dom'
import type { Ui } from '../ui/ui'

const LEAVE = 0.24

export class Card {
  readonly element: HTMLElement
  #ui: Ui
  #name = h('b', { class: 'spell-name' })
  #hint = h('span', { class: 'spell-hint' })
  #live = h('p', { class: 'sr', role: 'status', 'aria-live': 'polite' })
  #bar = h('i', null)
  #text: Text | null = null
  #lang = ''
  #shown = false
  #gone = 0

  constructor(ui: Ui) {
    this.#ui = ui
    this.element = h('div', { class: 'spell', hidden: true }, h('div', { class: 'spell-card frame', 'aria-hidden': 'true' }, this.#name, this.#hint, h('div', { class: 'spell-line' }, this.#bar)), this.#live)
    ui.element.append(this.element)
  }

  show(name: string, hint: Text) {
    setText(this.#name, name)
    this.#text = hint
    this.#lang = ''
    this.#shown = true
    this.#gone = 0
    this.element.hidden = false
    this.element.style.opacity = ''
    setText(this.#live, `${name}. ${this.#ui.locale.t(hint)}`)
    if (this.#ui.settings.reduced) return
    this.element.firstElementChild!.animate([{ opacity: 0, transform: 'translateY(-10px) scale(0.94)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.2, 1.4, 0.4, 1)' })
  }

  hint(text: Text) {
    this.#text = text
  }

  hide() {
    if (!this.#shown) return
    this.#shown = false
    this.#gone = LEAVE
  }

  update(share: number, dt: number) {
    if (this.element.hidden) return
    if (!this.#shown) {
      this.#gone -= dt
      this.element.style.opacity = String(Math.max(0, this.#gone / LEAVE).toFixed(2))
      this.element.hidden = this.#gone <= 0
      return
    }
    const { t, lang } = this.#ui.locale
    if (this.#text && (lang !== this.#lang || this.#hint.textContent !== t(this.#text))) {
      this.#lang = lang
      setText(this.#hint, t(this.#text))
    }
    this.#bar.style.transform = `scaleX(${Math.max(0, Math.min(1, share)).toFixed(3)})`
  }

  dispose() {
    this.element.remove()
  }
}
