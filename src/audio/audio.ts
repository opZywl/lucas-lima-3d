import type { Camera } from 'three/webgpu'
import type { Events } from '../core/events.ts'
import type { Mere } from '../core/layout.ts'
import type { BiomeId, CarState, Climate, Frame } from '../types.ts'
import { CarVoice } from './car.ts'
import { Decks } from './decks.ts'
import { Falls } from './falls.ts'
import { Life } from './life.ts'
import { type Channel, Mixer } from './mixer.ts'
import { ease, hallsOf, type Hollow, Hollows } from './hollow.ts'
import { magic } from './magic.ts'
import { face, type Place } from './place.ts'
import { Reactions } from './reactions.ts'
import { type ClipName, type Load, type Sheet, Shelf } from './shelf.ts'
import { type PlayOptions, type Point, Voices } from './voices.ts'

export type { Channel, ClipName, Hollow, PlayOptions, Sheet }

export interface GameAudioOptions {
  events: Events
  camera: Camera
  hollows?: Hollow[]
  woods?: (x: number, z: number) => number
  mere?: Mere
  sounds?: Place[]
  carried?: () => boolean
  context?: BaseAudioContext
  load?: Load
}

interface Rig {
  context: BaseAudioContext
  mixer: Mixer
  shelf: Shelf
  decks: Decks
  voices: Voices
  car: CarVoice
  falls: Falls
}

const GESTURES = ['pointerdown', 'touchend', 'keydown'] as const
const IGNITION = 1.05
const DOZE = 260
const BARE = -1e3
const EDGE = 8
const DEEP = 24
const SETTLE = 2
const SOFT = 0.55

const fetched: Load = async (file) => {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/audio/${file}`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.arrayBuffer()
}

let device: BaseAudioContext | null = null

const open = (): BaseAudioContext | null => {
  const Context = globalThis.AudioContext
  if (!Context) return null
  try {
    return new Context({ latencyHint: 'balanced' })
  } catch {
    return null
  }
}

export const openEarly = () => void (device ??= open())

const smooth = (value: number, span: number) => {
  const t = Math.min(1, Math.max(0, value / span))
  return t * t * (3 - 2 * t)
}

const thrifty = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

export class GameAudio {
  tunnel = 0
  music = true
  #options: GameAudioOptions
  #rig: Rig | null = null
  #job: Promise<void> | null = null
  #reactions: Reactions
  #life: Life
  #hollows: Hollows
  #car: CarState | null = null
  #volume: Record<Channel, number> = { music: 0.6, effects: 0.8 }
  #levels: Record<BiomeId, number> = { lucas: 0, natal: 0, praia: 0, serra: 0, mistico: 0 }
  #muted = false
  #started = false
  #wanted = false
  #silent = false
  #crank = -1
  #doze: ReturnType<typeof setTimeout> | undefined
  #offs: (() => void)[] = []
  #sheets = new Set<Sheet>()
  #woods = 0
  #soft = 0
  #domes: Place[]
  #ear: Point = { x: 0, y: 0, z: 0 }

  constructor(options: GameAudioOptions) {
    this.#options = options
    this.#hollows = new Hollows([...(options.hollows ?? []), ...hallsOf(options.sounds)])
    this.#life = new Life(options.mere, options.sounds)
    this.#domes = (options.sounds ?? []).filter(({ name }) => name === 'dome')
    const self = this
    this.#reactions = new Reactions(options.events, {
      play: (name, more) => this.play(name, more),
      onOpen: (value) => this.#rig?.mixer.duck(value),
      car: () => this.#car,
      get front() {
        return self.#rig?.car.front ?? null
      }
    })
    this.#offs.push(
      options.events.on('start', () => {
        this.#started = true
        void this.unlock()
      }),
      options.events.on('travel', ({ biome }) => {
        this.#rig?.decks.prepare(biome)
        if (biome === 'mistico') magic.fetch()
      }),
      options.events.on('horn', () => this.#car && this.#life.startle(this.#car.position))
    )
    magic.bind(this)
  }

  get running() {
    return this.#rig?.context.state === 'running'
  }

  get levels() {
    return this.#rig?.decks.levels(this.#levels) ?? this.#levels
  }

  get monitor() {
    return this.#rig?.mixer.monitor ?? null
  }

  unlock(): Promise<void> {
    this.#wanted = true
    const job = this.prepare()
    this.#wake()
    return job
  }

  prepare(): Promise<void> {
    if (this.#silent) return Promise.resolve()
    if (this.#job) return this.#job
    const context = this.#options.context ?? device ?? open()
    device = null
    if (!context) {
      this.#silent = true
      return Promise.resolve()
    }
    const mixer = new Mixer(context)
    const shelf = new Shelf(context, this.#options.load ?? fetched, thrifty())
    const decks = new Decks(context, shelf, mixer.music, mixer.air)
    const voices = new Voices(context, shelf, mixer.scene, mixer.signal)
    const car = new CarVoice(context, mixer.scene)
    const falls = new Falls(context, mixer.scene, this.#options.sounds, mixer.stage)
    this.#rig = { context, mixer, shelf, decks, voices, car, falls }
    mixer.setVolume('music', this.#volume.music)
    mixer.setVolume('effects', this.#volume.effects)
    mixer.mute(this.#muted)
    if (this.#reactions.open) mixer.duck(true)
    if (this.#hollows.any) mixer.prepareTunnel()
    this.#watch(context)
    this.#job = Promise.all([shelf.sprites(), car.load()]).then(
      () => this.#teach(),
      (error) => console.warn(`[audio] ${error}`)
    )
    return this.#job
  }

  learn(sheet: Sheet) {
    this.#sheets.add(sheet)
    if (this.#job) void this.#job.then(() => this.#teach())
  }

  update(frame: Frame, car: CarState, climate: Climate) {
    this.#car = car
    const rig = this.#rig
    if (!rig) return
    const { dt } = frame
    const { elements } = this.#options.camera.matrixWorld
    face(rig.context.listener, elements)
    const tunnel = this.#hollows.update(car.position, this.tunnel, dt)
    const { shut, echo } = this.#hollows
    this.#ignite(rig, dt)
    rig.car.resting = this.#reactions.open
    rig.car.carried = this.#options.carried?.() ?? false
    rig.car.update(car, climate)
    if (this.music) rig.decks.update(climate.weights, tunnel, shut, dt)
    rig.mixer.tunnel(echo)
    this.#hush(rig, car.position, dt)
    this.#ear.x = elements[12]
    this.#ear.y = elements[13]
    this.#ear.z = elements[14]
    magic.update(this.#ear, car.position, climate.weights, shut, this.#woods, dt)
    rig.mixer.heed(magic.told)
    if (this.#awake(rig)) rig.falls.update(this.#ear, dt, shut, this.#reactions.open)
    rig.mixer.defer(rig.falls.tune)
    this.#reactions.update(car, dt, this.#play, rig.car.carried)
    this.#life.update(climate.weights, tunnel, shut, this.#woods, car.position, dt, this.#play)
  }

  setVolume(channel: Channel, value: number) {
    this.#volume[channel] = value
    this.#rig?.mixer.setVolume(channel, value)
  }

  mute(value: boolean) {
    this.#muted = value
    this.#rig?.mixer.mute(value)
    this.#wake()
  }

  play(name: ClipName, options?: PlayOptions) {
    return !!this.#rig && this.#awake(this.#rig) && this.#rig.voices.play(name, options)
  }

  dispose() {
    clearTimeout(this.#doze)
    this.#silent = true
    magic.leave(this)
    for (const off of this.#offs) off()
    this.#offs.length = 0
    this.#reactions.dispose()
    const rig = this.#rig
    this.#rig = null
    if (!rig) return
    rig.voices.dispose()
    rig.decks.dispose()
    rig.car.dispose()
    rig.falls.dispose()
    rig.mixer.dispose()
    if (rig.context !== this.#options.context) void (rig.context as AudioContext).close().catch(() => {})
  }

  hollow(at: Point) {
    return this.#hollows.at(at)
  }

  #play = (name: ClipName, options?: PlayOptions) => this.play(name, options)

  #teach() {
    if (!this.#rig) return
    for (const sheet of this.#sheets) void this.#rig.shelf.sheet(sheet)
    this.#sheets.clear()
  }

  #awake({ context }: Rig) {
    return context.state === 'running' || context === this.#options.context
  }

  #sheltered({ x, y, z }: Point) {
    for (const { at, radius = 0, height = radius } of this.#domes) if (Math.hypot((x - at[0]) / radius, Math.max(0, y - at[1]) / height, (z - at[2]) / radius) < 1) return true
    return false
  }

  #hush(rig: Rig, at: Point, dt: number) {
    this.#woods = ease(this.#woods, smooth((this.#options.woods?.(at.x, at.z) ?? BARE) + EDGE, EDGE + DEEP), dt, SETTLE)
    this.#soft = ease(this.#soft, this.#sheltered(at) ? SOFT : 0, dt, SETTLE)
    rig.mixer.hush(Math.max(this.#woods, this.#soft))
  }

  #ignite(rig: Rig, dt: number) {
    if (!this.#started || rig.car.running) return
    if (this.#muted) this.#crank = IGNITION
    else if (!this.#awake(rig)) return
    if (this.#crank < 0) {
      if (!rig.voices.play('ignition', { through: rig.car.front, volume: 0.34 })) return
      this.#crank = 0
    }
    this.#crank += dt
    if (this.#crank > IGNITION) rig.car.running = true
  }

  #watch(context: BaseAudioContext) {
    if (typeof document === 'undefined') return
    const wake = () => this.#wake()
    for (const name of GESTURES) document.addEventListener(name, wake, { capture: true, passive: true })
    document.addEventListener('visibilitychange', wake)
    context.addEventListener('statechange', wake)
    this.#offs.push(() => {
      for (const name of GESTURES) document.removeEventListener(name, wake, { capture: true })
      document.removeEventListener('visibilitychange', wake)
      context.removeEventListener('statechange', wake)
    })
  }

  #wake() {
    const rig = this.#rig
    if (!rig || !this.#wanted || rig.context === this.#options.context) return
    const context = rig.context as AudioContext
    const rest = this.#muted || (typeof document !== 'undefined' && document.hidden)
    clearTimeout(this.#doze)
    rig.mixer.mute(rest)
    if (rest) {
      if (context.state === 'running') this.#doze = setTimeout(() => void context.suspend().catch(() => {}), DOZE)
    } else if (context.state !== 'running' && context.state !== 'closed') void context.resume().catch(() => {})
  }
}
