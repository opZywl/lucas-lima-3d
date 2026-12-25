import type { Device } from '../input/mapping'
import { photoHints } from './controls'
import { drawing, h, setText } from './dom'
import { icon } from './icons'
import type { Locale } from './i18n'
import { L } from './labels'

export class PhotoBar {
  readonly element: HTMLElement
  onSave: () => void = () => {}
  onExit: () => void = () => {}
  #locale: Locale
  #device: Device
  #save = h('button', { type: 'button', class: 'button solid' }, drawing(icon('photo', { size: 18 })), h('span', null))
  #exit = h('button', { type: 'button', class: 'button' })
  #hint = h('span', { class: 'mono' })

  constructor(locale: Locale, device: Device) {
    this.#locale = locale
    this.#device = device
    this.#save.addEventListener('click', () => this.onSave())
    this.#exit.addEventListener('click', () => this.onExit())
    this.element = h('div', { class: 'photo', hidden: true }, h('div', { class: 'photo-frame', 'aria-hidden': 'true' }, h('i', null), h('i', null), h('i', null), h('i', null)), h('div', { class: 'photo-bar frame', role: 'group' }, this.#save, this.#exit, this.#hint))
    this.write()
  }

  write() {
    const { t } = this.#locale
    setText(this.#save.lastElementChild!, t(L.savePhoto))
    setText(this.#exit, t(L.exit))
    setText(this.#hint, t(photoHints[this.#device]))
    this.element.lastElementChild!.setAttribute('aria-label', t(L.photo))
  }

  setDevice(device: Device) {
    if (device === this.#device) return
    this.#device = device
    this.write()
  }

  show(visible: boolean) {
    this.element.hidden = !visible
    if (visible) this.#save.focus({ preventScroll: true })
  }

  busy(value: boolean) {
    this.#save.disabled = value
  }
}

export function savePicture(blob: Blob) {
  const now = new Date()
  const stamp = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')
  const link = h('a', { href: URL.createObjectURL(blob), download: `lucas-lima-3d-${stamp}.png` })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 20000)
}
