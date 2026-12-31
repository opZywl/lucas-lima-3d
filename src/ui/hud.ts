import './styles/hud.css'
import { controls, hints, sailing, stuckHint, tricks, type Lesson, type Tip, type Written } from '../input/guide'
import type { Device } from '../input/mapping'
import type { BiomeId, CarState, Prompt, Text } from '../types'
import { amount, clock } from './amounts'
import { biomeIcons, type Chart } from './chart'
import { drawing, h, setText } from './dom'
import { drawGlyph } from './glyphs'
import { icon, type IconName } from './icons'
import type { Locale } from './i18n'
import { L, biomes, count, placeName, sections } from './labels'
import { Minimap } from './minimap'

const TOP_SPEED = 200
const BAR_STEPS = 120
const BAR_PACE = 11
const HINT_SECONDS = 16
const TRICK_SECONDS = 12
const TRICKS_AFTER = 16
const STUCK_SECONDS = 3
const STUCK_SHOWS = 5
const ARRIVAL = 2600
const FAINT = { duration: 260 }
const PATIENCE = 1500

const INTERACT = controls.find((control) => control.id === 'interact')!

const RESCUE: Prompt = { id: 'stuck', label: L.respawn, hint: L.stuck }

export interface HudActions {
  map(): void
  menu(): void
  camera(): void
  mute(): void
  interact(): void
  respawn(): void
  tell(tip: Tip): void
}

export class Hud {
  readonly element: HTMLElement
  readonly minimap = new Minimap()
  #locale: Locale
  #device: Device
  #reduced: () => boolean
  #tell: (tip: Tip) => void
  #biome: BiomeId | null = null
  #place = h('span', { class: 'caps' })
  #placeIcon = h('span', { class: 'icon' })
  #badge = h('p', { class: 'badge frame', hidden: true }, this.#placeIcon, this.#place)
  #card = h('div', { class: 'arrival-card frame' })
  #arrival = h('div', { class: 'arrival', 'aria-hidden': 'true', hidden: true }, this.#card)
  #arriving = 0
  #count = h('span', { class: 'mono' })
  #gems = h('p', { class: 'gems frame', hidden: true }, drawing(icon('gem', { size: 14, stroke: 2.4 })), this.#count)
  #speed = h('b', { class: 'speed-value', text: '0' })
  #dash = h('i', null)
  #prompt = h('button', { type: 'button', class: 'prompt frame', hidden: true, tabindex: '-1' })
  #shown: Prompt | null = null
  #hints = h('ul', { class: 'hints mono', hidden: true })
  #hintTime = HINT_SECONDS
  #hintMoved = 0
  #tricksIn = TRICKS_AFTER
  #lesson: Written = hints
  #sailed = false
  #riding = false
  #stuck = 0
  #stuckShown = 0
  #lap = h('div', { class: 'lap frame', hidden: true })
  #lapTime = h('b', { class: 'lap-time' })
  #lapNote = h('span', { class: 'mono' })
  #lapSeconds: number | null = null
  #lapHold = 0
  #best = 0
  #mute: HTMLButtonElement
  #kmh = -1
  #bar = 0
  #step = 0
  #live = h('p', { class: 'sr', 'aria-live': 'polite' })

  constructor(locale: Locale, device: Device, actions: HudActions, reduced: () => boolean) {
    this.#locale = locale
    this.#device = device
    this.#reduced = reduced
    this.#tell = actions.tell
    this.#mute = this.#tile('sound', L.mute, actions.mute)
    this.#prompt.addEventListener('click', () => {
      if (this.#shown) return actions.interact()
      this.#stuck = this.#stuckShown = 0
      this.#writePrompt()
      actions.respawn()
    })
    this.#dash.style.transition = 'none'
    this.minimap.element.addEventListener('click', () => actions.map())
    locale.bind(this.minimap.element, sections.map, 'aria-label')
    this.minimap.setLang(locale.lang)
    this.#lap.append(this.#lapTime, this.#lapNote)
    this.element = h(
      'div',
      { class: 'hud', hidden: true },
      h('div', { class: 'hud-place' }, this.#badge, this.#gems, this.#arrival),
      this.#lap,
      locale.bind(h('div', { class: 'hud-tiles', role: 'toolbar' }, this.#tile('map', sections.map, actions.map, 'M'), this.#tile('camera', L.switchCamera, actions.camera, 'C'), this.#mute, this.#tile('menu', sections.menu, actions.menu, 'ESC')), L.shortcuts, 'aria-label'),
      this.minimap.element,
      h('div', { class: 'speed frame', 'aria-hidden': 'true' }, h('p', null, this.#speed, h('span', { class: 'mono', text: 'km/h' })), h('div', { class: 'speed-line' }, this.#dash)),
      h('div', { class: 'hud-bottom' }, this.#hints, this.#prompt),
      this.#live
    )
  }

  show() {
    this.element.hidden = false
    this.#badge.hidden = !this.#biome
    if (this.#reduced()) return
    this.element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
  }

  async rehearse() {
    const { element } = this
    if (this.#reduced() || !element.hidden) return
    element.hidden = false
    element.inert = true
    this.#badge.hidden = !this.#biome
    const veil = element.animate([{ opacity: 0.01 }, { opacity: 0.02 }], { duration: PATIENCE, fill: 'forwards' })
    await Promise.race([this.#play(), new Promise((done) => setTimeout(done, PATIENCE))])
    veil.cancel()
    element.inert = false
    element.hidden = true
  }

  async #play() {
    const { t, lang } = this.#locale
    const prompt = this.#prompt
    const words = (kind: string) => h('div', { class: kind }, h('b', { text: '.' }), h('span', { class: 'mono', text: '.' }))
    const mark = drawing(icon('gem', { size: 22 }), 'note-icon')
    const line = h('i', { class: 'note-line', style: '--share:0.5' })
    const note = h('div', { class: 'note frame is-unlock', 'aria-hidden': 'true', style: 'position:absolute;top:0;left:50%;width:300px;pointer-events:none' }, mark, words('note-text'), h('span', { class: 'note-count mono', text: amount(1, 2, lang) }), line)
    const pieces: HTMLElement[] = [note]
    this.element.append(note)
    if (!this.#shown) {
      prompt.replaceChildren(drawGlyph(INTERACT[this.#device][0], t), words('prompt-text'))
      prompt.inert = true
      prompt.hidden = false
      pieces.push(prompt)
    }
    mark.animate([{ transform: 'scale(0.2) rotate(-40deg)' }, { transform: 'none' }], FAINT)
    line.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(0.5)' }], FAINT)
    await Promise.allSettled(pieces.map((piece) => piece.animate([{ opacity: 0.01, transform: 'translateY(-26px) scale(0.94)' }, { opacity: 0.01, transform: 'none' }], FAINT).finished))
    note.remove()
    prompt.inert = false
    prompt.hidden = !this.#shown
  }

  setDevice(device: Device) {
    this.#device = device
    this.#writePrompt()
  }

  write() {
    this.minimap.setLang(this.#locale.lang)
    this.#greet()
    this.#writePrompt()
    if (this.#lapSeconds !== null) this.#lapNote.textContent = this.#bestLine()
  }

  setChart(chart: Chart) {
    this.minimap.setChart(chart)
  }

  setMuted(muted: boolean) {
    this.#mute.firstElementChild!.replaceWith(drawing(icon(muted ? 'mute' : 'sound', { size: 20 })))
    this.#mute.setAttribute('aria-pressed', String(muted))
    this.#locale.bind(this.#mute, muted ? L.unmute : L.mute, 'aria-label')
    this.#locale.bind(this.#mute.querySelector('.tip b')!, muted ? L.unmute : L.mute)
  }

  setBiome(id: BiomeId) {
    if (this.#biome === id) return
    this.#biome = id
    this.#placeIcon.innerHTML = icon(biomeIcons[id], { size: 18 })
    this.#greet()
    void this.#arrive()
  }

  get arriving() {
    return !this.#arrival.hidden
  }

  set riding(on: boolean) {
    this.#riding = on
    if (on && this.arriving) void this.#arrive()
  }

  #greet() {
    const { t } = this.#locale
    const id = this.#biome
    if (!id) return
    const name = `${t(placeName(id))}.`
    setText(this.#place, name)
    this.#card.replaceChildren(h('b', { class: 'title', text: name }), h('span', { class: 'mono', text: t(biomes[id].line) }))
  }

  setCounter(found: number, total: number, pulse = true) {
    this.#gems.hidden = total <= 0
    setText(this.#count, `${found}/${total}`)
    this.#gems.setAttribute('aria-label', `${this.#locale.t(L.collectibles)}: ${found}/${total}`)
    if (pulse && !this.#reduced()) this.#gems.firstElementChild!.animate([{ transform: 'none' }, { transform: 'scale(1.6)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' })
  }

  setPrompt(prompt: Prompt | null) {
    if (this.#shown === prompt || (prompt && this.#shown && prompt.id === this.#shown.id && prompt.label === this.#shown.label && prompt.hint === this.#shown.hint)) return
    this.#shown = prompt
    this.#writePrompt()
  }

  get prompt() {
    return this.#shown
  }

  setLap(seconds: number | null, best = this.#best) {
    this.#best = best
    if (seconds === null) {
      this.#lapSeconds = null
      if (this.#lapHold <= 0) this.#lap.hidden = true
      return
    }
    if (this.#lapSeconds === null) {
      this.#lapHold = 0
      this.#lap.hidden = false
      this.#lap.classList.remove('is-done')
      this.#lapNote.textContent = this.#bestLine()
    }
    this.#lapSeconds = seconds
    this.#lapTime.textContent = clock(seconds, this.#locale.lang)
  }

  setGate(passed: number, total: number) {
    this.#lapNote.textContent = this.#locale.t(count.gates(passed, total))
  }

  finishLap(seconds: number, best: number) {
    const record = seconds <= best + 1e-6
    this.#best = best
    this.#lapSeconds = null
    this.#lapHold = 5
    this.#lap.hidden = false
    this.#lap.classList.add('is-done')
    this.#lapTime.textContent = clock(seconds, this.#locale.lang)
    this.#lapNote.textContent = record ? this.#locale.t(L.record) : this.#bestLine()
  }

  showHints() {
    this.#hintTime = HINT_SECONDS
    this.#lesson = hints
    this.#writeHints()
  }

  update(dt: number, car: CarState) {
    const kmh = Math.round(Math.abs(car.speed) * 3.6)
    if (kmh !== this.#kmh) {
      this.#kmh = kmh
      this.#speed.textContent = String(kmh)
    }
    this.#bar += (Math.min(1, kmh / TOP_SPEED) - this.#bar) * (1 - Math.exp(-dt * BAR_PACE))
    const step = Math.round(this.#bar * BAR_STEPS)
    if (step !== this.#step) {
      this.#step = step
      this.#dash.style.transform = `scaleX(${step / BAR_STEPS})`
    }
    this.minimap.still = this.#reduced()
    this.minimap.update(dt, car.position.x, car.position.z, Math.atan2(-car.forward.x, -car.forward.z), car.speed, car.afloat)
    if (this.#hintTime > 0) {
      this.#hintTime -= dt
      if (kmh > 12) this.#hintMoved += dt
      if (this.#hintTime <= 0 || this.#hintMoved > 9) {
        this.#hintTime = 0
        this.#writeHints()
      }
    } else if (this.#tricksIn > 0 && kmh > 20 && !this.#riding) {
      this.#tricksIn -= dt
      if (this.#tricksIn <= 0) this.#teach(tricks)
    }
    if (car.afloat && !this.#sailed && !this.#riding) {
      this.#sailed = true
      this.#teach(sailing)
    }
    this.#watch(dt, kmh, car)
    if (this.#lapHold > 0) {
      this.#lapHold -= dt
      if (this.#lapHold <= 0 && this.#lapSeconds === null) this.#lap.hidden = true
    }
  }

  #teach(lesson: Lesson) {
    if (this.#device === 'touch') return this.#tell(lesson.touch)
    this.#lesson = lesson
    this.#hintTime = TRICK_SECONDS
    this.#hintMoved = 0
    this.#writeHints()
  }

  #watch(dt: number, kmh: number, car: CarState) {
    this.#stuck = kmh < 4 && car.throttle > 0.5 && !this.#riding ? this.#stuck + dt : 0
    const before = this.#stuckShown
    this.#stuckShown = this.#stuck > STUCK_SECONDS ? STUCK_SHOWS : kmh > 25 ? 0 : Math.max(0, before - dt)
    if (!this.#shown && before > 0 !== this.#stuckShown > 0) this.#writePrompt()
  }

  #bestLine() {
    return this.#best > 0 ? `${this.#locale.t(L.best)} ${clock(this.#best, this.#locale.lang)}` : this.#locale.t(L.lap)
  }

  #tile(name: IconName, label: Text, action: () => void, key = '') {
    const tip = h('span', { class: 'tip', 'aria-hidden': 'true' }, this.#locale.bind(h('b', null), label), key && h('kbd', { text: key }))
    const button = h('button', { type: 'button', class: 'tile' }, drawing(icon(name, { size: 20 })), tip)
    button.addEventListener('click', (event) => {
      if (event.detail) button.blur()
      action()
    })
    return this.#locale.bind(button, label, 'aria-label')
  }

  get #offer() {
    return this.#shown ?? (this.#device === 'touch' && this.#stuckShown > 0 ? RESCUE : null)
  }

  #writeHints() {
    const { t } = this.#locale
    const device = this.#device
    const stuck = this.#stuckShown > 0
    const show = device !== 'touch' && !this.#shown && (stuck || this.#hintTime > 0)
    this.#hints.hidden = !show
    if (!show) return
    this.#hints.replaceChildren(...(stuck ? stuckHint : this.#lesson)[device].map(({ keys, label }) => h('li', null, h('span', { class: 'keys' }, ...keys.map((glyph) => drawGlyph(glyph, t))), h('span', { text: t(label) }))))
  }

  #writePrompt() {
    const prompt = this.#offer
    this.#prompt.hidden = !prompt
    this.#prompt.inert = false
    this.#writeHints()
    if (!prompt) return
    const { t } = this.#locale
    const touch = this.#device === 'touch'
    const mark = touch ? drawing(icon('touch', { size: 20 })) : drawGlyph(INTERACT[this.#device][0], t)
    this.#prompt.classList.toggle('is-touch', touch)
    this.#prompt.replaceChildren(mark, h('span', { class: 'prompt-text' }, h('b', { text: t(prompt.label) }), prompt.hint && h('span', { class: 'mono', text: t(prompt.hint) })))
    setText(this.#live, prompt.hint ? `${t(prompt.label)}, ${t(prompt.hint)}` : t(prompt.label))
    for (const animation of this.#prompt.getAnimations()) animation.cancel()
    if (!this.#reduced()) this.#prompt.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 150, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
  }

  async #arrive() {
    const ticket = ++this.#arriving
    const card = this.#card
    const badge = this.#badge
    badge.hidden = false
    const crowded = (this.#lapSeconds !== null && innerHeight <= 480) || (this.#riding && this.#device === 'touch')
    if (crowded || this.#reduced() || this.element.hidden) {
      this.#arrival.hidden = true
      badge.style.opacity = ''
      return
    }
    for (const animation of card.getAnimations()) animation.cancel()
    badge.style.opacity = '0'
    this.#arrival.hidden = false
    card.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
    await new Promise((resolve) => setTimeout(resolve, ARRIVAL))
    if (ticket !== this.#arriving) return
    const from = card.getBoundingClientRect()
    const to = badge.getBoundingClientRect()
    const landing = `translate(${(to.left - from.left).toFixed(1)}px, ${(to.top - from.top).toFixed(1)}px) scale(${(to.height / Math.max(1, from.height)).toFixed(3)})`
    await card.animate([{ opacity: 1, transform: 'none' }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: landing }], { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }).finished.catch(() => {})
    if (ticket !== this.#arriving) return
    this.#arrival.hidden = true
    badge.style.opacity = ''
    badge.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 })
  }
}
