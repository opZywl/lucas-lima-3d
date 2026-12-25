import type { Text } from '../types'
import { drawing, h } from './dom'
import { icon, type IconName } from './icons'
import type { Locale } from './i18n'

const STAY = 4200
const VISIBLE = 2

interface Entry {
  text: Text
  detail?: Text
  icon: IconName
}

export class Toasts {
  readonly element = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' })
  #locale: Locale
  #reduced: () => boolean
  #queue: Entry[] = []
  #shown = 0

  constructor(locale: Locale, reduced: () => boolean) {
    this.#locale = locale
    this.#reduced = reduced
  }

  show(entry: Entry) {
    if (this.#queue.length < 6) this.#queue.push(entry)
    this.#next()
  }

  #next() {
    if (this.#shown >= VISIBLE) return
    const entry = this.#queue.shift()
    if (!entry) return
    this.#shown++
    const { t } = this.#locale
    const node = h('div', { class: 'toast frame' }, drawing(icon(entry.icon, { size: 22 })), h('div', { class: 'toast-text' }, h('b', { text: t(entry.text) }), entry.detail && h('span', { class: 'mono', text: t(entry.detail) })))
    this.element.append(node)
    const moving = !this.#reduced()
    if (moving) node.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
    setTimeout(async () => {
      if (moving) await node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.catch(() => {})
      node.remove()
      this.#shown--
      this.#next()
    }, STAY)
  }
}
