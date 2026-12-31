import placeData from '@shared/places.json'
import type { Events } from '../core/events'
import { Board, type GroupReading, type Reading } from '../progress/board'
import { feed } from '../progress/feed'
import { Ledger } from '../progress/ledger'
import { PlaceBook, type PlaceData } from '../progress/places'
import { Wardrobe } from '../progress/rewards'
import type { BiomeId, Portfolio, Vec3Like } from '../types'
import { readStore } from './storage'

export type Achievement = Reading
export type { GroupReading }

export interface Tally {
  minutes: number
  km: number
  best: number
  jump: number
  speed: number
}

const REGIONS: Partial<Record<BiomeId, string>> = { natal: 'winterAll', praia: 'beachAll', serra: 'peaksAll', mistico: 'etherAll' }

export class Achievements {
  onUnlock: (achievement: Reading) => void = () => {}
  onStep: (achievement: Reading) => void = () => {}
  onParty: () => void = () => {}
  onChange: () => void = () => {}
  near: (position: Vec3Like) => boolean = () => true
  sees: (position: Vec3Like) => boolean = () => false
  readonly ledger = new Ledger()
  readonly board = new Board(this.ledger)
  readonly places = new PlaceBook(placeData as PlaceData[], this.ledger)
  readonly wardrobe = new Wardrobe(this.board)
  #events: Events
  #offs: (() => void)[]

  constructor(events: Events, portfolio: Portfolio) {
    const { board, places } = this
    this.#events = events
    board.setTotal('placesAll', places.list.length)
    for (const [biome, goal] of Object.entries(REGIONS)) board.setTotal(goal, places.count(biome as BiomeId).total)
    this.setPortfolio(portfolio)
    board.settle()
    board.onUnlock = (goal) => {
      this.onUnlock(goal)
      this.wardrobe.review()
      events.emit('unlock', { id: goal.id })
    }
    board.onStep = (goal) => this.onStep(goal)
    board.onChange = () => this.onChange()
    const save = () => this.ledger.flush()
    const hide = () => document.hidden && save()
    addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', hide)
    this.#offs = [feed(events, board, undefined, (position) => this.near(position), (position) => this.sees(position)), () => removeEventListener('pagehide', save), () => document.removeEventListener('visibilitychange', hide)]
  }

  setPortfolio(portfolio: Portfolio) {
    this.board.setTotal('gallery', portfolio.projects.length)
    this.board.setTotal('trail', portfolio.jobs.length)
  }

  photo() {
    this.ledger.add('photo')
  }

  projectSeen(id: string) {
    this.ledger.mark('gallery', id)
  }

  get list(): Reading[] {
    return this.board.list
  }

  get groups(): GroupReading[] {
    return this.board.groups
  }

  get done() {
    return this.board.done
  }

  get tally(): Tally {
    const { ledger } = this
    const best = readStore<{ best?: unknown }>('progress')?.best
    return { minutes: ledger.value('minutes'), km: ledger.value('km'), best: typeof best === 'number' ? best : 0, jump: ledger.value('leap'), speed: ledger.value('speed') }
  }

  reset() {
    this.places.follow(null)
    this.board.clear()
    this.wardrobe.review()
    this.#events.emit('erase')
    this.onChange()
  }

  dispose() {
    this.ledger.flush()
    for (const off of this.#offs) off()
  }
}
