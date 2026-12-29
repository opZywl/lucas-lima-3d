import './styles/toasts.css'
import { groupOf } from '../progress/catalogue'
import type { Reading } from '../progress/board'
import type { PlaceData } from '../progress/places'
import type { Reward } from '../progress/rewards'
import type { Text } from '../types'
import type { Achievements } from './achievements'
import { amount } from './amounts'
import { drawing, h } from './dom'
import { icon, type IconName } from './icons'
import type { Locale } from './i18n'
import type { Request } from './shell'

export type EntryKind = 'plain' | 'unlock' | 'step' | 'place' | 'reward'

export interface Entry {
  text: Text
  detail?: Text
  icon: IconName
  kind?: EntryKind
  value?: number
  total?: number
  unit?: string
  key?: string
  open?: Request
}

const VISIBLE = 2
const WAITING = 14
const STAY: Record<EntryKind, number> = { plain: 3600, unlock: 4800, step: 2800, place: 3600, reward: 4200 }
const RANK: Record<EntryKind, number> = { unlock: 0, reward: 1, place: 2, step: 3, plain: 2 }
const SPOKEN: Partial<Record<EntryKind, Text>> = { unlock: { en: 'Achievement', pt: 'Conquista' }, place: { en: 'New place', pt: 'Lugar novo' }, reward: { en: 'New in the wardrobe', pt: 'Novo no guarda-roupa' } }

const iconOf = (goal: Reading) => (goal.icon ?? groupOf.get(goal.group)!.icon) as IconName

export const goalNote = (goal: Reading): Entry => ({ kind: goal.done ? 'unlock' : 'step', text: goal.title, detail: goal.done ? goal.hint : undefined, icon: iconOf(goal), value: goal.value, total: goal.total, unit: goal.unit, key: goal.id, open: { kind: 'achievements' } })

export const placeNote = (place: PlaceData, found: number, total: number): Entry => ({ kind: 'place', text: place.name, detail: place.line, icon: 'pin', value: found, total, key: `place ${place.id}`, open: { kind: 'map' } })

export const rewardNote = (reward: Reward): Entry => ({
  kind: 'reward',
  text: reward.name,
  detail: reward.kind === 'hat' ? { en: 'new hat in the wardrobe', pt: 'chapéu novo no guarda-roupa' } : { en: 'new paint in the wardrobe', pt: 'pintura nova no guarda-roupa' },
  icon: reward.kind === 'hat' ? 'hat' : 'paint',
  key: `reward ${reward.id}`,
  open: { kind: 'achievements', part: 'wardrobe' }
})

export const arrivalNote = (place: PlaceData): Entry => ({ text: { en: 'YOU MADE IT.', pt: 'CHEGOU.' }, detail: place.name, icon: 'locate', key: 'arrival' })

interface Shown {
  entry: Entry
  node: HTMLElement
  left: number
  held: boolean
}

export class Toasts {
  readonly element = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' })
  onOpen: (request: Request) => void = () => {}
  #locale: Locale
  #reduced: () => boolean
  #queue: Entry[] = []
  #shown: Shown[] = []
  #timer: ReturnType<typeof setInterval> | undefined
  #quiet = 0

  constructor(locale: Locale, reduced: () => boolean) {
    this.#locale = locale
    this.#reduced = reduced
  }

  watch(achievements: Achievements) {
    achievements.onUnlock = (goal) => this.show(goalNote(goal))
    achievements.onStep = (goal) => this.show(goalNote(goal))
    achievements.wardrobe.onUnlock = (reward) => this.show(rewardNote(reward))
  }

  show(entry: Entry) {
    const same = entry.key && this.#shown.find((item) => item.entry.key === entry.key)
    if (same) return this.#renew(same, entry)
    const waiting = entry.key ? this.#queue.findIndex((item) => item.key === entry.key) : -1
    if (waiting >= 0) this.#queue[waiting] = entry
    else {
      const rank = RANK[entry.kind ?? 'plain']
      if (this.#queue.length >= WAITING && rank > 0) return
      const at = this.#queue.findIndex((item) => RANK[item.kind ?? 'plain'] > rank)
      this.#queue.splice(at < 0 ? this.#queue.length : at, 0, entry)
    }
    this.#next()
  }

  hush(seconds: number) {
    this.#quiet = performance.now() + seconds * 1000
  }

  #next() {
    if (this.#shown.length >= VISIBLE || !this.#queue.length) return
    this.#timer ??= setInterval(() => this.#tick(), 100)
    if (performance.now() < this.#quiet) return
    const entry = this.#queue.shift()!
    const node = this.#draw(entry)
    this.#shown.push({ entry, node, left: this.#stay(entry), held: false })
    this.element.append(node)
    this.#enter(node, entry)
    this.#next()
  }

  #stay(entry: Entry) {
    return STAY[entry.kind ?? 'plain'] * (this.#queue.length > 3 ? 0.6 : 1)
  }

  #tick() {
    for (const item of [...this.#shown]) {
      if (item.held || document.hidden) continue
      item.left -= 100
      if (item.left <= 0) void this.#leave(item)
    }
    this.#next()
  }

  #draw(entry: Entry) {
    const { t, lang } = this.#locale
    const kind = entry.kind ?? 'plain'
    const { value, total } = entry
    const counted = value !== undefined && total !== undefined
    const full = counted && value >= total
    const spoken = SPOKEN[kind]
    const node = h(
      'div',
      { class: `note frame is-${kind}${full ? ' is-full' : ''}` },
      drawing(icon(entry.icon, { size: kind === 'unlock' ? 22 : 20 }), 'note-icon'),
      h('div', { class: 'note-text' }, h('b', null, spoken && h('span', { class: 'sr', text: `${t(spoken)}: ` }), t(entry.text)), entry.detail && h('span', { text: t(entry.detail) })),
      counted && h('span', { class: 'note-count mono' }, full && kind === 'unlock' && drawing(icon('check', { size: 13, stroke: 3.4 })), amount(value, total, lang, entry.unit)),
      counted && kind !== 'place' && h('i', { class: 'note-line', 'aria-hidden': 'true', style: `--share:${Math.min(1, value / total).toFixed(3)}` })
    )
    node.addEventListener('click', () => {
      if (entry.open) this.onOpen(entry.open)
      const item = this.#shown.find((shown) => shown.node === node)
      if (item) void this.#leave(item)
    })
    node.addEventListener('pointerenter', (event) => event.pointerType === 'mouse' && this.#hold(node, true))
    node.addEventListener('pointerleave', () => this.#hold(node, false))
    return node
  }

  #hold(node: HTMLElement, held: boolean) {
    const item = this.#shown.find((shown) => shown.node === node)
    if (item) item.held = held
  }

  #renew(item: Shown, entry: Entry) {
    const node = this.#draw(entry)
    item.node.replaceWith(node)
    item.node = node
    item.entry = entry
    item.left = this.#stay(entry)
    if (!this.#reduced()) node.animate([{ transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
  }

  #enter(node: HTMLElement, entry: Entry) {
    if (this.#reduced()) return
    const big = entry.kind === 'unlock' || entry.kind === 'reward'
    node.animate(
      [
        { opacity: 0, transform: `translateY(${big ? -26 : -14}px) scale(0.94)`, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
        { opacity: 1, transform: `translateY(${big ? 5 : 2}px) scale(${big ? 1.03 : 1.01})`, offset: 0.55, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
        { opacity: 1, transform: 'none' }
      ],
      { duration: big ? 420 : 280 }
    )
    if (!big) return
    node.querySelector('.note-icon')?.animate([{ transform: 'scale(0.2) rotate(-40deg)' }, { transform: 'scale(1.3) rotate(8deg)', offset: 0.6 }, { transform: 'none' }], { duration: 460, delay: 90, fill: 'backwards', easing: 'cubic-bezier(0.2, 0, 0.2, 1)' })
    node.querySelector('.note-line')?.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(var(--share))' }], { duration: 700, delay: 160, fill: 'backwards', easing: 'cubic-bezier(0.2, 0, 0, 1)' })
  }

  async #leave(item: Shown) {
    this.#shown = this.#shown.filter((shown) => shown !== item)
    if (!this.#shown.length && !this.#queue.length) {
      clearInterval(this.#timer)
      this.#timer = undefined
    }
    if (!this.#reduced()) await item.node.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-10px)' }], { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished.catch(() => {})
    item.node.remove()
    this.#next()
  }
}
