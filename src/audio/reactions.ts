import type { Events } from '../core/events.ts'
import type { CarState, ImpactKind } from '../types.ts'
import type { PlayOptions } from './voices.ts'
import type { ClipName } from './shelf.ts'

export interface Stage {
  play(name: ClipName, options?: PlayOptions): unknown
  onOpen(open: boolean): void
  car(): CarState | null
  front: AudioNode | null
}

const SCALE = [0, 2, 4, 7, 9]
const PINS = 10
const HARD = 10
const RELAX = 20
const APART = 0.045
const LADDER = [0, 2, 4, 7, 9, 12]
const JOURNEY = 4
const UNFOLD = [[0.02, 0], [0.22, 2], [0.39, 4], [0.54, 7], [0.67, 9], [0.79, 12], [0.9, 14], [1.0, 16], [1.12, 19]]
const FOLD = [[0, 16], [0.11, 12], [0.23, 9], [0.37, 7], [0.54, 4], [0.76, 0]]
const PRESSABLE = 'button, a[href], select, summary, input[type="checkbox"], input[type="radio"]'
const PEDALS = '.touch'

const HEFT: Record<ImpactKind, number> = { metal: 1, wood: 0.9, stone: 1, snow: 0.8, sand: 0.8, plastic: 0.75, ball: 0.85, glass: 0.8, soft: 0.85 }

const step = (semitones: number) => 2 ** (semitones / 12)
const loose = (spread: number) => 1 + (Math.random() - 0.5) * spread

export class Reactions {
  #offs: (() => void)[] = []
  #last = new Map<string, number>()
  #panel = false
  #pause = false
  #hang = 0
  #fall = 0
  #time = 0
  #left = 0
  #notes: { at: number; note: number }[] = []

  constructor(events: Events, stage: Stage) {
    const fresh = (key: string) => {
      if (this.#time - (this.#last.get(key) ?? -1) < APART) return false
      this.#last.set(key, this.#time)
      return true
    }
    const toggle = (change: () => void, opening: ClipName = 'open') => {
      const before = this.open
      change()
      const after = this.open
      if (before === after) return
      stage.play(after ? opening : 'close', { volume: 0.7 })
      stage.onOpen(after)
    }
    this.#offs = [
      events.on('impact', ({ kind, force, position }) => {
        if (!fresh(kind)) return
        const size = Math.min(1, Math.max(0, force))
        stage.play(kind, { position, volume: HEFT[kind] * (0.1 + 0.9 * size ** 0.85), rate: loose(0.12) * (1.1 - 0.18 * size), tone: 1500 + 17000 * size ** 0.7 })
      }),
      events.on('splash', ({ force, position }) => {
        const size = Math.min(1, Math.max(0, force))
        const big = size > 0.42
        stage.play('splash', { position, take: (big ? 2 : 0) + Math.round(Math.random()), volume: 0.18 + 0.5 * size, rate: loose(0.14) * (big ? 1.05 - 0.15 * size : 1.12), near: 10 })
      }),
      events.on('collect', ({ found, total }) => {
        const note = Math.max(0, found - 1)
        stage.play('collect', { rate: step(SCALE[note % SCALE.length] + (note % 10 >= 5 ? 12 : 0) - 5), volume: 0.65 })
        if (found >= total && total > 0) stage.play('lapBest', { volume: 0.8 })
      }),
      events.on('horn', () => fresh('horn') && stage.play('horn', { take: 0, volume: 0.5, through: stage.front ?? undefined })),
      events.on('goal', () => stage.play('goal', { volume: 0.9 })),
      events.on('strike', ({ pins }) => {
        const position = stage.car()?.position
        stage.play('strike', { position, volume: 0.35 + 0.65 * Math.min(1, pins / PINS), near: 14 })
        if (pins >= PINS) stage.play('goal', { volume: 0.8 })
      }),
      events.on('gate', ({ passed, total }) => {
        const rung = LADDER[Math.round((Math.max(0, passed - 1) / Math.max(1, total - 1)) * (LADDER.length - 1))]
        stage.play(passed > 0 ? 'checkpoint' : 'lapStart', { rate: step(rung), volume: 0.75 })
      }),
      events.on('lap', ({ seconds, best }) => stage.play(seconds <= best ? 'lapBest' : 'lapFinish', { volume: 0.85 })),
      events.on('jump', ({ record }) => stage.play(record ? 'lapBest' : 'leap', { volume: 0.6 })),
      events.on('erase', () => stage.play('close', { rate: 0.7, volume: 0.9 })),
      events.on('travel', () => (this.#left = this.#time)),
      events.on('wave', ({ open }) => {
        this.#notes = (open ? UNFOLD : FOLD).map(([at, note]) => ({ at: this.#time + at, note }))
        stage.play('leap', { rate: open ? 0.5 : 0.72, volume: 0.5 })
      }),
      events.on('biome', () => this.#time - this.#left > JOURNEY && stage.play('gate', { volume: 0.22, rate: 1.2 })),
      events.on('respawn', () => fresh('respawn') && stage.play('gate', { volume: 0.35, rate: 1.5 })),
      events.on('panel', ({ request }) => toggle(() => (this.#panel = request !== null), request?.kind === 'downloads' && request.id ? 'gift' : 'open')),
      events.on('pause', ({ open }) => toggle(() => (this.#pause = open))),
      this.#presses(() => stage.play('tick', { volume: 0.5 }))
    ]
  }

  get open() {
    return this.#panel || this.#pause
  }

  update(car: CarState, dt: number, play: Stage['play'], carried = false) {
    this.#time += dt
    while (this.#notes.length && this.#notes[0].at <= this.#time) play('collect', { rate: step(this.#notes.shift()!.note - 7), volume: 0.42 })
    if (this.open) return
    if (carried) this.#hang = 0
    else if (car.airborne) {
      this.#hang += dt
      this.#fall = Math.min(this.#fall + RELAX * dt, car.velocity.y)
      return
    }
    if (this.#hang > 0.1) {
      const size = Math.min(1, -this.#fall / HARD)
      if (size > 0.08) play('thump', { position: car.position, volume: 0.25 + 0.75 * size, rate: loose(0.1) * (1.12 - 0.22 * size), near: 11 })
    }
    this.#hang = this.#fall = 0
  }

  dispose() {
    for (const off of this.#offs) off()
    this.#offs.length = 0
  }

  #presses(tick: () => void) {
    if (typeof document === 'undefined') return () => {}
    const press = ({ target }: Event) => target instanceof Element && target.closest(PRESSABLE) && !target.closest(PEDALS) && tick()
    document.addEventListener('click', press, { capture: true, passive: true })
    return () => document.removeEventListener('click', press, { capture: true })
  }
}
