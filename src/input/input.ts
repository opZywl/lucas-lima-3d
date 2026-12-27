import type { Events } from '../core/events'
import type { Lang } from '../types'
import { Hands, Repeater, awake, clamp, createDrive, curve, deadzone, fromKeys, fromPad, keyActions, keyDrive, keyLift, merge, padDriving, padMenus, pinchZoom, release, smooth, wheelZoom, type Action, type Device, type Drive } from './mapping'
import { Rumble } from './rumble'
import { TouchControls } from './touch'

export type { Action, Device, Drive } from './mapping'

export interface InputOptions {
  target: HTMLElement
  root: HTMLElement
  events?: Events
  touch?: boolean
  lang?: Lang
}

export type Mode = 'drive' | 'photo' | 'panel'

const KEYS: Record<Exclude<Mode, 'drive'>, Action[]> = {
  photo: ['photo', 'menu'],
  panel: ['map', 'menu']
}
const LOOK = Math.PI / 720
const PUSH = new Set(['throttle', 'brake', 'left', 'right'])
const stay = (event: BeforeUnloadEvent) => event.preventDefault()
const WRITING = 'input, select, textarea, [contenteditable="true"]'

export class Input implements Drive {
  throttle = 0
  brake = 0
  steer = 0
  handbrake = 0
  boost = false
  hop = 0
  lift = [0, 0, 0, 0]
  lookX = 0
  lookY = 0
  zoom = 1
  scroll = 0
  device: Device
  readonly touch: TouchControls
  readonly rumble?: Rumble
  onPush: () => void = () => {}
  #mode: Mode = 'panel'
  #target: HTMLElement
  #events?: Events
  #command = createDrive()
  #pad = createDrive()
  #held = new Set<string>()
  #early = new Set<string>()
  #hands = new Hands()
  #guarded = false
  #handlers = new Map<Action, Set<() => void>>()
  #devices = new Set<(device: Device) => void>()
  #pointers = new Map<number, { x: number; y: number }>()
  #pinch = 0
  #look = { x: 0, y: 0, zoom: 1 }
  #buttons: boolean[] = []
  #repeater = new Repeater()
  #connected = false
  #stop = new AbortController()

  constructor(options: InputOptions) {
    this.#target = options.target
    this.#events = options.events
    this.device = options.touch ? 'touch' : 'keyboard'
    this.touch = new TouchControls(options.lang ?? 'en')
    if (options.events) this.rumble = new Rumble(options.events, () => this.device)
    this.touch.onAction = (action) => this.fire(action)
    this.touch.onUse = () => this.#use('touch')
    options.root.append(this.touch.element)
    this.#listen()
    this.#show()
  }

  get mode() {
    return this.#mode
  }

  set mode(value: Mode) {
    if (this.#mode === value) return
    this.#mode = value
    const early = value === 'drive' ? [...this.#early] : []
    this.#drop()
    for (const code of early) this.#held.add(code)
    this.#repeater.reset()
    this.#show()
  }

  on(action: Action, handler: () => void) {
    let set = this.#handlers.get(action)
    if (!set) this.#handlers.set(action, (set = new Set()))
    set.add(handler)
    return () => {
      set.delete(handler)
    }
  }

  onDevice(handler: (device: Device) => void) {
    this.#devices.add(handler)
    return () => {
      this.#devices.delete(handler)
    }
  }

  fire(action: Action) {
    for (const handler of this.#handlers.get(action) ?? []) handler()
    if (action === 'horn') this.#events?.emit('horn')
    if (action === 'respawn') this.#events?.emit('respawn')
  }

  setLang(lang: Lang) {
    this.touch.setLang(lang)
  }

  update(dt: number) {
    const command = fromKeys(this.#held, this.#command, this.#hands.step(this.#held, dt))
    merge(command, this.touch.drive)
    this.lookX = this.#look.x
    this.lookY = this.#look.y
    this.zoom = this.#look.zoom
    this.#look.x = this.#look.y = 0
    this.#look.zoom = 1
    this.scroll = 0
    if (this.#connected) this.#readPad(command, dt)
    if (this.#mode !== 'drive') release(command)
    smooth(this, command, this.device, dt)
  }

  dispose() {
    this.#stop.abort()
    this.#guard(false)
    this.rumble?.dispose()
    this.touch.element.remove()
    this.#handlers.clear()
    this.#devices.clear()
  }

  #use(device: Device) {
    if (this.device === device) return
    this.device = device
    this.#show()
    for (const handler of this.#devices) handler(device)
  }

  #show() {
    this.touch.element.hidden = this.#mode !== 'drive' || this.device !== 'touch'
  }

  #drop() {
    this.#held.clear()
    this.#early.clear()
    this.#guard(false)
    this.#pointers.clear()
    this.#pinch = 0
    this.touch.release()
  }

  #readPad(command: Drive, dt: number) {
    let pad: Gamepad | null = null
    for (const candidate of navigator.getGamepads()) {
      if (candidate?.connected && candidate.buttons.length > 9) {
        pad = candidate
        break
      }
    }
    if (!pad) return
    const actions = this.#mode === 'drive' ? padDriving : padMenus
    let touched = false
    for (let index = 0; index < pad.buttons.length; index++) {
      const now = pad.buttons[index].pressed
      if (now && !this.#buttons[index]) {
        touched = true
        for (const [button, action] of actions) if (button === index) this.fire(action)
      }
      this.#buttons[index] = now
    }
    const wanted = fromPad(pad, this.#pad)
    const x = curve(deadzone(pad.axes[2] ?? 0), 1.8)
    const y = curve(deadzone(pad.axes[3] ?? 0), 1.8)
    if (touched || awake(wanted) || x || y) this.#use('gamepad')
    if (this.#mode !== 'panel') {
      merge(command, wanted)
      this.lookX -= x * 2.7 * dt
      this.lookY -= y * 1.7 * dt
      if (this.#mode === 'photo') this.zoom *= Math.exp((wanted.brake - wanted.throttle) * dt)
      return
    }
    if (wanted.throttle > 0.4) this.onPush()
    this.scroll = y * 1100 * dt
    const direction = this.#repeater.step(pad, dt)
    if (direction) this.fire(direction)
  }

  #listen() {
    const signal = this.#stop.signal
    addEventListener('keydown', (event) => this.#keyDown(event), { signal })
    addEventListener('keyup', (event) => this.#keyUp(event), { signal })
    document.addEventListener('fullscreenchange', () => this.#lockKeys(), { signal })
    addEventListener('blur', () => this.#drop(), { signal })
    document.addEventListener('visibilitychange', () => document.hidden && this.#drop(), { signal })
    addEventListener('gamepadconnected', () => (this.#connected = true), { signal })
    addEventListener('gamepaddisconnected', () => (this.#connected = navigator.getGamepads().some((pad) => pad?.connected)), { signal })
    this.#connected = navigator.getGamepads?.().some((pad) => pad?.connected) ?? false

    const target = this.#target
    target.style.touchAction = 'none'
    target.addEventListener('contextmenu', (event) => event.preventDefault(), { signal })
    target.addEventListener('pointerdown', (event) => this.#pointerDown(event), { signal })
    target.addEventListener('pointermove', (event) => this.#pointerMove(event), { signal })
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      target.addEventListener(name, (event) => {
        this.#pointers.delete(event.pointerId)
        this.#pinch = 0
      }, { signal })
    }
    target.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        this.#look.zoom *= wheelZoom(event.deltaY, event.deltaMode, event.ctrlKey)
      },
      { signal, passive: false }
    )
  }

  #keyDown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.metaKey || event.altKey || event.isComposing) return
    const origin = event.target instanceof Element ? event.target : null
    if (origin?.closest(WRITING) && event.code !== 'Escape') return
    const pedal = keyDrive[event.code] || keyLift[event.code]
    const action = keyActions[event.code]
    if (!pedal && !action) return
    if (event.ctrlKey && (this.#mode !== 'drive' || !(pedal || action === 'horn'))) return
    this.#use('keyboard')
    if (this.#mode === 'panel' && PUSH.has(keyDrive[event.code]!)) this.#push(event.code)
    if (this.#mode !== 'drive' && (!action || !KEYS[this.#mode].includes(action))) return
    const pressing = event.code === 'Space' || event.code === 'Enter' || event.code === 'NumpadEnter'
    if (pressing && origin?.closest('a, button, summary')) return
    event.preventDefault()
    if (pedal) {
      this.#held.add(event.code)
      if (event.ctrlKey) this.#guard(this.#held.size > 1)
    } else if (action && !event.repeat) this.fire(action)
  }

  #push(code: string) {
    this.#early.add(code)
    this.onPush()
  }

  #keyUp(event: KeyboardEvent) {
    this.#held.delete(event.code)
    this.#early.delete(event.code)
    if (event.code === 'ControlLeft' || event.code === 'ControlRight') this.#guard(false)
  }

  #guard(on: boolean) {
    if (on === this.#guarded) return
    this.#guarded = on
    if (on) addEventListener('beforeunload', stay)
    else removeEventListener('beforeunload', stay)
  }

  #lockKeys() {
    const { keyboard } = navigator as Navigator & { keyboard?: { lock?(codes: string[]): Promise<void>; unlock?(): void } }
    if (document.fullscreenElement) keyboard?.lock?.(Object.keys(keyDrive)).catch(() => {})
    else keyboard?.unlock?.()
  }

  #pointerDown(event: PointerEvent) {
    if (event.pointerType === 'touch') this.#use('touch')
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur()
    this.#pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    this.#pinch = 0
    try {
      this.#target.setPointerCapture(event.pointerId)
    } catch {}
  }

  #pointerMove(event: PointerEvent) {
    const point = this.#pointers.get(event.pointerId)
    if (!point) return
    const share = 1 / this.#pointers.size
    const scale = LOOK * clamp(720 / Math.min(innerWidth, innerHeight), 0.8, 1.6) * share
    this.#look.x -= (event.clientX - point.x) * scale
    this.#look.y -= (event.clientY - point.y) * scale
    point.x = event.clientX
    point.y = event.clientY
    if (this.#pointers.size !== 2) return
    const [a, b] = [...this.#pointers.values()]
    const distance = Math.hypot(a.x - b.x, a.y - b.y)
    if (this.#pinch) this.#look.zoom *= pinchZoom(this.#pinch, distance)
    this.#pinch = distance
  }
}
