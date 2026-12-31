import './styles/base.css'
import type { Events } from '../core/events'
import type { Input } from '../input/input'
import type { Device } from '../input/mapping'
import type { BiomeId, CarState, Frame, Lang, PanelRequest, Portfolio, Prompt, Text } from '../types'
import { localized } from '../portfolio/language'
import { Achievements } from './achievements'
import { Chart, type WorldMap } from './chart'
import { h } from './dom'
import { Hud } from './hud'
import type { IconName } from './icons'
import { Locale, htmlLang } from './i18n'
import { L, count as counted } from './labels'
import { Loader } from './loader'
import { Panel } from './panel'
import { PhotoBar, savePicture } from './photo'
import { stageBeside, type Stage } from './room'
import { SettingsStore } from './settings'
import type { Request, Shell } from './shell'
import { Toasts } from './toasts'

export { detectLang } from './i18n'
export { icon, iconImage, iconUrl, socialIcon, type IconName } from './icons'
export { worldFromLayout, type MapPoint, type WorldMap } from './chart'
export type { Settings, SettingsStore } from './settings'
export type { Request } from './shell'

const UNFOLD = 1700

export interface UiOptions {
  root: HTMLElement
  events: Events
  portfolio: Portfolio
  lang: Lang
  touch: boolean
}

const PINS = 10
const SCREENS = ['menu', 'map', 'settings', 'controls', 'achievements']
const isPortfolio = (request: Request): request is PanelRequest => !SCREENS.includes(request.kind)

export class Ui implements Shell {
  readonly element = h('div', { class: 'ui' })
  readonly locale: Locale
  readonly settings: SettingsStore
  readonly achievements: Achievements
  readonly spot = { x: 0, z: 0, yaw: 0, biome: null as BiomeId | null }
  chart: Chart | null = null
  device: Device
  started = false
  onCapture: (() => Promise<Blob | null> | Blob | null) | null = null
  onPhotoMode: (active: boolean) => void = () => {}
  onStage: (stage: Stage | null) => void = () => {}
  #portfolio: Portfolio
  #touch: boolean
  #events: Events
  #input: Input | null = null
  #loader: Loader | null
  #hud: Hud
  #panel: Panel
  #photo: PhotoBar
  #toasts: Toasts
  #shooting = false
  #riding = false
  #paused = false
  #awaited: Promise<unknown> | null = null
  #eager = false
  #echo = false
  #shown: PanelRequest | null = null
  #offs: (() => void)[] = []

  constructor(options: UiOptions) {
    const { root, events, portfolio, lang, touch } = options
    this.#portfolio = portfolio
    this.device = touch ? 'touch' : 'keyboard'
    this.#touch = touch
    this.#events = events
    this.locale = new Locale(lang)
    this.settings = new SettingsStore(lang)
    this.achievements = new Achievements(events, portfolio)
    const reduced = () => this.settings.reduced
    this.#loader = new Loader(this.locale, this.device)
    this.#loader.onStart = () => this.start()
    this.#loader.onLang = (next) => this.setLang(next)
    this.#hud = new Hud(this.locale, this.device, { map: () => this.open({ kind: 'map' }), menu: () => this.open({ kind: 'menu' }), camera: () => this.#input?.fire('camera'), mute: () => this.settings.set('muted', !this.settings.values.muted), interact: () => this.#input?.fire('interact'), respawn: () => this.respawn(), tell: ({ text, detail, icon }) => this.toast(text, detail, icon) }, reduced)
    this.#panel = new Panel(this, reduced)
    this.#panel.onChange = (request) => this.#changed(request)
    this.#photo = new PhotoBar(this.locale, this.device)
    this.#photo.onSave = () => void this.#shoot()
    this.#photo.onExit = () => this.#leavePhoto()
    this.#toasts = new Toasts(this.locale, reduced)
    this.element.append(this.#hud.element, this.#photo.element, this.#loader.element, this.#panel.element, this.#toasts.element, this.#toasts.side)
    this.element.dataset.device = this.device
    root.append(this.element)
    document.documentElement.lang = htmlLang(lang)
    this.#motion()
    this.#hud.setMuted(this.settings.values.muted)
    this.#screen()
    this.#listen()
  }

  get portfolio() {
    return localized(this.#portfolio, this.locale.lang)
  }

  get modal() {
    return this.#panel.current !== null
  }

  get photographing() {
    return this.#shooting
  }

  attach(input: Input) {
    this.#input = input
    input.setLang(this.locale.lang)
    for (const node of [this.#hud.element, this.#toasts.element, this.#toasts.side]) input.touch.share(node)
    const on = (action: Parameters<Input['on']>[0], run: () => void) => this.#offs.push(input.on(action, run))
    on('menu', () => (this.#shooting ? this.#leavePhoto() : this.modal ? this.#panel.back() : this.started && this.open({ kind: 'menu' })))
    on('map', () => {
      if (!this.started || !this.chart) return
      if (this.#panel.current?.kind === 'map') this.#panel.close()
      else this.open({ kind: 'map' })
    })
    on('photo', () => (this.#shooting ? this.#leavePhoto() : this.photo()))
    on('confirm', () => (this.#shooting ? void this.#shoot() : this.modal ? this.#panel.confirm() : this.start()))
    on('back', () => (this.#shooting ? this.#leavePhoto() : this.modal && this.#panel.back()))
    on('previous', () => this.modal && this.#panel.step(-1))
    on('next', () => this.modal && this.#panel.step(1))
    for (const direction of ['up', 'down', 'left', 'right'] as const) on(direction, () => this.modal && this.#panel.move(direction))
    input.onPush = () => !this.modal && this.start()
    this.#offs.push(input.onDevice((device) => this.#setDevice(device)))
    this.#setDevice(input.device)
    this.#screen()
  }

  progress(ratio: number, label?: Text) {
    this.#loader?.progress(ratio, label)
  }

  ready(whole: Promise<unknown> = Promise.resolve()) {
    this.#loader?.light()
    const awaited = whole.then(async () => {
      await this.#hud.rehearse()
      if (this.#awaited === awaited) this.#awaited = null
      this.#loader?.ready()
    })
    this.#awaited = awaited
    awaited.catch(() => {})
    if (this.#eager) this.start()
  }

  fail() {
    this.#loader?.fail()
  }

  start() {
    if (this.started || !this.#loader) return
    this.#eager = true
    if (!this.#loader.isLit) return
    if (!this.#awaited) return this.#begin()
    if (this.#loader.hold()) void this.#awaited.then(() => this.#begin()).catch(() => {})
  }

  #begin() {
    if (this.started || !this.#loader) return
    this.started = true
    this.#panel.close()
    const loader = this.#loader
    this.#loader = null
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    this.#screen()
    void Promise.all([loader.leave(), new Promise((done) => setTimeout(done, this.settings.reduced ? 0 : UNFOLD))]).then(() => this.#hud.show())
    this.#events.emit('start')
  }

  setPortfolio(portfolio: Portfolio) {
    this.#portfolio = portfolio
    this.achievements.setPortfolio(portfolio)
    this.#panel.refresh()
  }

  setWorld(world: WorldMap) {
    this.chart = new Chart(world, this.#touch)
    this.chart.onReady = () => this.#hud.minimap.redraw()
    this.chart.setPlaces(this.achievements.places)
    this.#hud.setChart(this.chart)
  }

  update(frame: Frame, car: CarState) {
    this.spot.x = car.position.x
    this.spot.z = car.position.z
    this.spot.yaw = Math.atan2(-car.forward.x, -car.forward.z)
    this.chart?.update(frame.dt, car.position.x, car.position.z, this.modal ? 3 : undefined)
    if (this.modal) {
      const scroll = this.#input?.scroll ?? 0
      if (scroll) this.#panel.scroll(scroll)
      return
    }
    if (this.started || !this.#hud.element.hidden) this.#hud.update(frame.dt, car)
  }

  carry(on: boolean) {
    if (this.#riding === on) return
    this.#riding = this.#hud.riding = on
    this.element.toggleAttribute('data-riding', on)
  }

  prompt(prompt: Prompt | null) {
    this.#hud.setPrompt(prompt)
  }

  counter(found: number, total: number) {
    this.#hud.setCounter(found, total, false)
  }

  lap(seconds: number | null, best?: number) {
    this.#hud.setLap(seconds, best)
  }

  toast(text: Text, detail?: Text, icon: IconName = 'info') {
    this.#toasts.show({ text, detail, icon })
  }

  get notes() {
    return this.#toasts
  }

  open(request: Request) {
    if (this.#shooting) this.#leavePhoto()
    this.#panel.open(request, this.modal)
  }

  swap(request: Request) {
    this.#panel.swap(request)
  }

  close() {
    this.#panel.close()
  }

  travel(biome: BiomeId, to?: string) {
    this.#panel.close()
    this.#events.emit('travel', { biome, to })
  }

  respawn() {
    this.#panel.close()
    if (this.#input) this.#input.fire('respawn')
    else this.#events.emit('respawn')
  }

  photo() {
    if (!this.started || this.#shooting) return
    this.#panel.close()
    this.#shooting = true
    this.#photo.show(true)
    this.#screen()
    this.onPhotoMode(true)
  }

  setLang(lang: Lang) {
    if (this.locale.lang === lang) return
    this.locale.set(lang)
    this.settings.set('lang', lang)
    document.documentElement.lang = htmlLang(lang)
    this.#loader?.write()
    this.#hud.write()
    this.#photo.write()
    this.#toasts.write()
    this.#input?.setLang(lang)
    this.#panel.refresh()
    this.#events.emit('language', { lang })
  }

  stage(panel: HTMLElement | null) {
    this.onStage(panel && stageBeside({ left: panel.offsetLeft, top: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight }, innerWidth, innerHeight))
  }

  visit(link: HTMLAnchorElement) {
    if (link.protocol === 'mailto:') {
      link.click()
      return true
    }
    const tab = window.open(link.href, '_blank')
    if (tab) tab.opener = null
    return !!tab
  }

  dispose() {
    for (const off of this.#offs) off()
    this.achievements.dispose()
    this.#panel.close()
    this.element.remove()
  }

  #listen() {
    const on: Events['on'] = (name, handler) => {
      const off = this.#events.on(name, handler)
      this.#offs.push(off)
      return off
    }
    on('panel', ({ request }) => {
      if (this.#echo) return
      if (request) this.open(request)
      else this.#panel.close()
    })
    on('biome', ({ id }) => {
      this.spot.biome = id
      this.#hud.setBiome(id)
    })
    on('collect', ({ found, total }) => this.#hud.setCounter(found, total))
    on('lap', ({ seconds, best }) => this.#hud.finishLap(seconds, best))
    on('gate', ({ passed, total }) => this.#hud.setGate(passed, total))
    on('jump', ({ meters, seconds, record }) => this.#toasts.show({ text: counted.leap(Math.round(meters)), detail: record ? L.farthest : counted.air(seconds), icon: 'car' }))
    on('goal', ({ count }) => this.#toasts.show({ text: L.goal, detail: counted.goals(count), icon: 'ball' }))
    on('strike', ({ pins }) => this.#toasts.show({ text: pins >= PINS ? L.strike : counted.pins(pins), detail: pins >= PINS ? L.allDown : counted.standing(PINS - pins), icon: 'pins' }))
    on('toast', ({ text, detail }) => this.toast(text, detail))
    on('hush', ({ seconds }) => this.#toasts.hush(seconds))
    this.achievements.onUnlock = (item) => this.#toasts.show({ text: item.title, detail: { en: `${L.unlocked.en}: ${item.hint.en}`, pt: `${L.unlocked.pt}: ${item.hint.pt}` }, icon: 'trophy' })
    this.#toasts.watch(this.achievements)
    this.#toasts.onOpen = (request) => this.started && !this.modal && this.open(request)
    this.#toasts.covered = () => !this.started || this.modal || this.#shooting || !!this.#hud.element.hidden || (this.device === 'touch' && this.#hud.arriving)
    this.#toasts.single = () => this.device === 'touch'
    this.#offs.push(
      this.settings.on((values, changed) => {
        if (changed === 'muted') this.#hud.setMuted(values.muted)
        if (changed === 'motion') this.#motion()
      })
    )
  }

  #setDevice(device: Device) {
    this.device = device
    this.element.dataset.device = device
    this.#hud.setDevice(device)
    this.#photo.setDevice(device)
    this.#loader?.setDevice(device)
  }

  #motion() {
    this.element.dataset.motion = this.settings.reduced ? 'reduced' : 'full'
  }

  #changed(request: Request | null) {
    this.#screen()
    const shown = request && isPortfolio(request) ? request : null
    if (shown !== this.#shown) {
      this.#shown = shown
      this.#echo = true
      this.#events.emit('panel', { request: shown })
      this.#echo = false
    }
    const open = request !== null
    if (open !== this.#paused) {
      this.#paused = open
      this.#events.emit('pause', { open })
    }
  }

  #screen() {
    const screen = this.modal ? 'panel' : this.#shooting ? 'photo' : this.started ? 'drive' : 'loader'
    this.element.dataset.screen = screen
    if (this.#input) this.#input.mode = screen === 'drive' ? 'drive' : screen === 'photo' ? 'photo' : 'panel'
  }

  #leavePhoto() {
    if (!this.#shooting) return
    this.#shooting = false
    this.#photo.show(false)
    this.#screen()
    this.onPhotoMode(false)
  }

  #tell(text: Text, icon: IconName) {
    this.#toasts.show({ text, icon, key: 'photo', over: true })
  }

  async #shoot() {
    this.#photo.busy(true)
    try {
      const blob = await this.onCapture?.()
      if (!blob) throw new Error('no picture')
      savePicture(blob)
      this.achievements.photo()
      this.#tell(L.saved, 'photo')
    } catch {
      this.#tell(L.notSaved, 'info')
    } finally {
      this.#photo.busy(false)
    }
  }
}
