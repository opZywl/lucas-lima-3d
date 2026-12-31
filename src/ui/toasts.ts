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
import { Shelf, type Bundle } from './shelf'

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
  over?: boolean
}

const VISIBLE = 2
const WAITING = 6
const STAY: Record<EntryKind, number> = { plain: 3600, unlock: 4400, step: 2600, place: 3400, reward: 4000 }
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
  open: { kind: 'achievements', part: 'wardrobe', reward: reward.id }
})

export const arrivalNote = (place: PlaceData): Entry => ({ text: { en: 'YOU MADE IT.', pt: 'CHEGOU.' }, detail: place.name, icon: 'locate', key: 'arrival' })

const spoken = (title: string) => title.charAt(0) + title.slice(1).toLowerCase().replace(/\.$/, '')

const named = (list: Entry[]): Text => {
  const more = list.length - 2
  const names = (lang: 'en' | 'pt') => list.slice(0, 2).map(({ text }) => spoken(text[lang])).join(', ')
  if (more <= 0) return { en: names('en'), pt: names('pt') }
  return { en: `${names('en')} and\u00a0${more}\u00a0more`, pt: `${names('pt')} e\u00a0mais\u00a0${more}` }
}

export const bundleNote = ({ kind, list }: Bundle<Entry>): Entry =>
  kind === 'unlock'
    ? { kind, text: { en: `${list.length} ACHIEVEMENTS.`, pt: `${list.length} CONQUISTAS.` }, detail: named(list), icon: 'trophy', key: 'bundle unlock', open: { kind: 'achievements' } }
    : { kind, text: { en: `${list.length} NEW THINGS TO WEAR.`, pt: `${list.length} NOVIDADES NO GUARDA-ROUPA.` }, detail: named(list), icon: 'hat', key: 'bundle reward', open: { kind: 'achievements', part: 'wardrobe' } }

const seconds = () => performance.now() / 1000

interface Shown {
  entry: Entry
  node: HTMLElement
  left: number
  held: boolean
  side: boolean
}

export class Toasts {
  readonly element = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' })
  readonly side = h('div', { class: 'shelf', role: 'status', 'aria-live': 'polite' })
  onOpen: (request: Request) => void = () => {}
  onPrize: () => void = () => {}
  covered: () => boolean = () => false
  single: () => boolean = () => false
  #locale: Locale
  #reduced: () => boolean
  #queue: Entry[] = []
  #shelf = new Shelf<Entry>()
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
    this.onPrize = () => achievements.onParty()
  }

  show(entry: Entry) {
    const same = entry.key && this.#shown.find((item) => item.entry.key === entry.key && item.left !== Infinity)
    if (same && same.entry.kind === entry.kind) return this.#renew(same, entry)
    if (entry.over) return this.#put(entry, false)
    if ((entry.kind ?? 'plain') !== 'plain') this.#shelf.push(entry, seconds())
    else {
      const waiting = entry.key ? this.#queue.findIndex((item) => item.key === entry.key) : -1
      if (waiting >= 0) this.#queue[waiting] = entry
      else if (this.#queue.length < WAITING) this.#queue.push(entry)
    }
    this.#next()
  }

  write() {
    for (const item of this.#shown) this.#redraw(item, item.entry)
  }

  hold(on: boolean) {
    this.#shelf.hold(on, seconds())
    if (on) for (const item of this.#shown) if (item.side) item.left = Math.min(item.left, 900)
  }

  hush(wait: number) {
    this.#quiet = seconds() + wait
    this.#shelf.rest(this.#quiet)
  }

  #full(side: boolean) {
    if (this.single()) return this.#shown.length > 0
    let count = 0
    for (const item of this.#shown) if (item.side === side) count++
    return count >= (side ? 1 : VISIBLE)
  }

  #next() {
    if (!this.#queue.length && !this.#shelf.length) return
    this.#run()
    const now = seconds()
    if (now < this.#quiet || this.covered()) return
    while (this.#queue.length && !this.#full(false)) this.#put(this.#queue.shift()!, false)
    if (this.#full(true)) return
    const prize = this.#shelf.take(now)
    if (!prize) return
    const entry = 'list' in prize ? bundleNote(prize) : prize
    this.#put(entry, true)
    if (entry.kind === 'unlock') this.onPrize()
  }

  #run() {
    this.#timer ??= setInterval(() => this.#tick(), 100)
  }

  #put(entry: Entry, side: boolean) {
    this.#run()
    const node = this.#draw(entry)
    this.#shown.push({ entry, node, left: this.#stay(entry), held: false, side })
    ;(side ? this.side : this.element).append(node)
    this.#enter(node, entry, side)
  }

  #stay(entry: Entry) {
    return STAY[entry.kind ?? 'plain'] * (this.#shelf.length > 1 ? 0.75 : 1)
  }

  #tick() {
    const covered = this.covered()
    for (const item of [...this.#shown]) {
      if (item.held || document.hidden || (covered && !item.entry.over)) continue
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
      { class: `note frame is-${kind}${full ? ' is-full' : ''}${entry.over ? ' is-over' : ''}` },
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

  #redraw(item: Shown, entry: Entry) {
    const node = this.#draw(entry)
    item.node.replaceWith(node)
    item.node = node
    item.entry = entry
  }

  #renew(item: Shown, entry: Entry) {
    this.#redraw(item, entry)
    item.left = this.#stay(entry)
    if (!this.#reduced()) item.node.animate([{ transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
  }

  #enter(node: HTMLElement, entry: Entry, side: boolean) {
    if (this.#reduced()) return
    const big = entry.kind === 'unlock' || entry.kind === 'reward'
    const [from, past] = side ? ['translateX(34px)', 'translateX(-4px)'] : ['translateY(-14px)', 'translateY(2px)']
    node.animate(
      [
        { opacity: 0, transform: `${from} scale(0.94)`, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
        { opacity: 1, transform: `${past} scale(1.01)`, offset: 0.55, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
        { opacity: 1, transform: 'none' }
      ],
      { duration: big ? 420 : 280 }
    )
    if (!big) return
    node.querySelector('.note-icon')?.animate([{ transform: 'scale(0.2) rotate(-40deg)' }, { transform: 'scale(1.3) rotate(8deg)', offset: 0.6 }, { transform: 'none' }], { duration: 460, delay: 90, fill: 'backwards', easing: 'cubic-bezier(0.2, 0, 0.2, 1)' })
    node.querySelector('.note-line')?.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(var(--share))' }], { duration: 700, delay: 160, fill: 'backwards', easing: 'cubic-bezier(0.2, 0, 0, 1)' })
  }

  async #leave(item: Shown) {
    if (!this.#shown.includes(item)) return
    item.held = true
    item.left = Infinity
    if (!this.#reduced()) await item.node.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: item.side ? 'translateX(24px)' : 'translateY(-10px)' }], { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished.catch(() => {})
    this.#shown = this.#shown.filter((shown) => shown !== item)
    item.node.remove()
    if (!this.#shown.length && !this.#queue.length && !this.#shelf.length) {
      clearInterval(this.#timer)
      this.#timer = undefined
    }
    this.#next()
  }
}
