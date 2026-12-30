import './banner.css'
import type { Text } from '../types'
import { h, setText } from '../ui/dom'
import type { Ui } from '../ui/ui'
import { happeningIcon } from './icons'
import type { Words } from './play'
import type { HappeningId } from './roster'

export type BannerPhase = 'soon' | 'run' | 'done'

const NEEDLE = '<svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor"><path d="M6 .5 10.5 11 6 8.6 1.5 11Z"/></svg>'
const SHOWN = 3400

const says = {
  won: { en: 'DONE.', pt: 'FEITO.' },
  lost: { en: 'NOT THIS TIME.', pt: 'NÃO FOI DESSA VEZ.' },
  first: { en: 'first time', pt: 'primeira vez' },
  times: (count: number): Text => ({ en: `${count} times so far`, pt: `${count} vezes até agora` }),
  ready: (name: string, task: string, seconds: number): Text => ({ en: `${name} ${task}. Starts in ${seconds} seconds.`, pt: `${name} ${task}. Começa em ${seconds} segundos.` })
}

const clock = (seconds: number) => {
  const whole = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export class Banner {
  readonly element: HTMLElement
  #ui: Ui
  #phase: BannerPhase | null = null
  #icon = h('span', { class: 'hap-icon', 'aria-hidden': 'true' })
  #name = h('b', { class: 'hap-name' })
  #task = h('span', { class: 'hap-task' })
  #count = h('b', { class: 'hap-count' })
  #clock = h('b', { class: 'hap-clock' })
  #far = h('span', { class: 'mono hap-far' })
  #needle = h('span', { 'aria-hidden': 'true' })
  #meters = h('span', null)
  #dash = h('i', null)
  #live = h('p', { class: 'sr', role: 'status', 'aria-live': 'polite' })
  #words: { name: Text; task: Text } | null = null
  #title: Text | null = null
  #detail: Text | null = null
  #share = -1
  #turn = 999
  #hide = 0

  constructor(ui: Ui) {
    this.#ui = ui
    this.#needle.innerHTML = NEEDLE
    this.#needle.style.display = 'inline-block'
    this.#far.append(this.#needle, this.#meters)
    const card = h('div', { class: 'hap-card frame', 'aria-hidden': 'true' }, this.#icon, h('div', { class: 'hap-text' }, this.#name, this.#task), this.#count, h('div', { class: 'hap-side' }, this.#clock, this.#far), h('div', { class: 'hap-line' }, this.#dash))
    this.element = h('div', { class: 'hap', hidden: true }, card, this.#live)
    ui.element.append(this.element)
  }

  get phase() {
    return this.#phase
  }

  #enter(phase: BannerPhase) {
    clearTimeout(this.#hide)
    this.#phase = phase
    this.element.hidden = false
    this.element.dataset.phase = phase
    this.#ui.element.dataset.happening = phase
    if (this.#ui.settings.reduced) return
    this.element.firstElementChild!.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
  }

  soon(id: HappeningId, words: { name: Text; task: Text }, seconds: number) {
    this.#words = words
    this.#title = words.name
    this.#detail = words.task
    this.#icon.innerHTML = happeningIcon(id, 24)
    this.element.classList.remove('is-won')
    this.write()
    this.#enter('soon')
    this.#ui.notes.hold(true)
    const { t } = this.#ui.locale
    setText(this.#live, t(says.ready(t(words.name), t(words.task), Math.round(seconds))))
  }

  run() {
    this.#enter('run')
  }

  done(won: boolean, wins: number, score: string, words: Words | null = null) {
    this.#title = words?.[0] ?? (won ? says.won : says.lost)
    this.#detail = words?.[1] ?? (won ? (wins <= 1 ? says.first : says.times(wins)) : { en: score, pt: score })
    this.element.classList.toggle('is-won', won)
    this.write()
    this.#enter('done')
    const { t } = this.#ui.locale
    setText(this.#live, `${t(this.#title)} ${t(this.#detail)}`)
    this.#hide = window.setTimeout(() => this.clear(), SHOWN)
  }

  clear() {
    clearTimeout(this.#hide)
    this.#phase = null
    this.element.hidden = true
    this.#ui.notes.hold(false)
    delete this.#ui.element.dataset.happening
  }

  write() {
    const { t } = this.#ui.locale
    if (this.#title) setText(this.#name, t(this.#title))
    if (this.#detail) setText(this.#task, t(this.#detail))
  }

  update(left: number, total: number, count: string, meters: number | null, turn: number) {
    const running = this.#phase === 'run'
    setText(this.#clock, running ? clock(left) : String(Math.max(0, Math.ceil(left))))
    this.#clock.classList.toggle('is-short', running && left < 10)
    setText(this.#count, count)
    const share = Math.round(Math.max(0, Math.min(1, left / total)) * 200) / 200
    if (share !== this.#share) {
      this.#share = share
      this.#dash.style.transform = `scaleX(${share})`
    }
    const shown = meters !== null
    if (this.#far.hidden === shown) this.#far.hidden = !shown
    if (!shown) return
    setText(this.#meters, `${Math.round(meters)} m`)
    const angle = Math.round(turn / 6) * 6
    if (angle === this.#turn) return
    this.#turn = angle
    this.#needle.style.transform = `rotate(${angle}deg)`
  }
}
