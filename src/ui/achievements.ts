import type { Events } from '../core/events'
import type { PanelRequest, Portfolio, Text } from '../types'
import { BIOMES } from '../types'
import { readStore, writeStore } from './storage'

export interface Achievement {
  id: string
  title: Text
  hint: Text
  value: number
  total: number
  done: boolean
}

interface Goal {
  id: string
  title: Text
  hint: Text
  total: number
}

const goals: Goal[] = [
  { id: 'tour', title: { en: 'FOUR CORNERS.', pt: 'QUATRO CANTOS.' }, hint: { en: 'Drive into all four biomes.', pt: 'Passe pelos quatro biomas.' }, total: BIOMES.length },
  { id: 'gallery', title: { en: 'WINDOW SHOPPER.', pt: 'SÓ OLHANDO.' }, hint: { en: 'Open every project.', pt: 'Abra todos os projetos.' }, total: 1 },
  { id: 'trail', title: { en: 'THE LONG WAY UP.', pt: 'SUBIDA LONGA.' }, hint: { en: 'Read every stop of the career trail.', pt: 'Leia todas as paradas da trilha da carreira.' }, total: 1 },
  { id: 'gems', title: { en: 'POCKETS FULL.', pt: 'BOLSOS CHEIOS.' }, hint: { en: 'Find every collectible.', pt: 'Ache todos os colecionáveis.' }, total: 1 },
  { id: 'lap', title: { en: 'AROUND AND BACK.', pt: 'VOLTA COMPLETA.' }, hint: { en: 'Finish a lap.', pt: 'Complete uma volta.' }, total: 1 },
  { id: 'gift', title: { en: 'UNWRAPPED.', pt: 'DESEMBRULHADO.' }, hint: { en: 'Open a gift in the village.', pt: 'Abra um presente na vila.' }, total: 1 },
  { id: 'leap', title: { en: 'NO RUNWAY.', pt: 'SEM PISTA.' }, hint: { en: 'Fly 25 metres with the car.', pt: 'Voe 25 metros com o carro.' }, total: 1 },
  { id: 'goal', title: { en: 'NICE SHOT.', pt: 'BELO CHUTE.' }, hint: { en: 'Score a goal with the car.', pt: 'Faça um gol com o carro.' }, total: 1 },
  { id: 'strike', title: { en: 'TEN DOWN.', pt: 'DEZ NO CHÃO.' }, hint: { en: 'Knock down all ten pins at once.', pt: 'Derrube os dez pinos de uma vez.' }, total: 1 },
  { id: 'splash', title: { en: 'NOT A BOAT.', pt: 'NÃO É BARCO.' }, hint: { en: 'Take the car into the water.', pt: 'Entre na água com o carro.' }, total: 1 },
  { id: 'horn', title: { en: 'SORRY, NEIGHBORS.', pt: 'FOI MAL, VIZINHOS.' }, hint: { en: 'Honk 25 times.', pt: 'Buzine 25 vezes.' }, total: 25 },
  { id: 'photo', title: { en: 'HOLD STILL.', pt: 'NÃO SE MEXE.' }, hint: { en: 'Save a picture in photo mode.', pt: 'Salve uma foto no modo foto.' }, total: 1 }
]

type Saved = Record<string, string[] | number>

export class Achievements {
  onUnlock: (achievement: Achievement) => void = () => {}
  onChange: () => void = () => {}
  #saved: Saved
  #events: Events
  #totals = new Map(goals.map((goal) => [goal.id, goal.total]))
  #offs: (() => void)[]

  constructor(events: Events, portfolio: Portfolio) {
    this.#events = events
    this.#saved = readStore<Saved>('achievements') ?? {}
    this.setPortfolio(portfolio)
    this.#offs = [
      events.on('biome', ({ id }) => this.#mark('tour', id)),
      events.on('panel', ({ request }) => request && this.#panel(request)),
      events.on('collect', ({ found, total }) => {
        this.#totals.set('gems', Math.max(1, total))
        this.#reach('gems', found)
      }),
      events.on('lap', () => this.#reach('lap', 1)),
      events.on('goal', () => this.#reach('goal', 1)),
      events.on('jump', ({ meters }) => meters >= 25 && this.#reach('leap', 1)),
      events.on('strike', ({ pins }) => pins >= 10 && this.#reach('strike', 1)),
      events.on('splash', ({ force }) => force > 0.35 && this.#reach('splash', 1)),
      events.on('horn', () => this.#reach('horn', this.#value('horn') + 1))
    ]
  }

  setPortfolio(portfolio: Portfolio) {
    this.#totals.set('gallery', Math.max(1, portfolio.projects.length))
    this.#totals.set('trail', Math.max(1, portfolio.jobs.length))
  }

  photo() {
    this.#reach('photo', 1)
  }

  projectSeen(id: string) {
    this.#mark('gallery', id)
  }

  get list(): Achievement[] {
    return goals.map((goal) => this.#read(goal))
  }

  get done() {
    return goals.filter((goal) => this.#read(goal).done).length
  }

  reset() {
    this.#saved = {}
    writeStore('achievements', this.#saved)
    this.#events.emit('erase')
    this.onChange()
  }

  dispose() {
    for (const off of this.#offs) off()
  }

  #panel(request: PanelRequest) {
    if (request.kind === 'jobs' && request.index !== undefined) this.#mark('trail', String(request.index))
    if (request.kind === 'downloads' && request.id) this.#reach('gift', 1)
  }

  #value(id: string) {
    const saved = this.#saved[id]
    return Array.isArray(saved) ? saved.length : typeof saved === 'number' ? saved : 0
  }

  #read(goal: Goal): Achievement {
    const total = this.#totals.get(goal.id) ?? goal.total
    const value = Math.min(total, this.#value(goal.id))
    return { id: goal.id, title: goal.title, hint: goal.hint, value, total, done: value >= total }
  }

  #mark(id: string, item: string) {
    const known = this.#saved[id]
    const list = Array.isArray(known) ? known : []
    if (!list.includes(item)) this.#store(id, [...list, item])
  }

  #reach(id: string, value: number) {
    if (value > this.#value(id)) this.#store(id, value)
  }

  #store(id: string, value: string[] | number) {
    const goal = goals.find((item) => item.id === id)!
    const before = this.#read(goal).done
    this.#saved[id] = value
    writeStore('achievements', this.#saved)
    const now = this.#read(goal)
    if (now.done && !before) this.onUnlock(now)
    this.onChange()
  }
}
