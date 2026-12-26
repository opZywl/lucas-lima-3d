import { goals, groups, type Goal, type Group, type GroupId } from './catalogue.ts'
import type { Ledger } from './ledger.ts'

export interface Reading extends Goal {
  value: number
  done: boolean
}

export interface GroupReading extends Group {
  goals: Reading[]
  done: number
}

const LAST = 'all'

export class Board {
  onUnlock: (goal: Reading) => void = () => {}
  onStep: (goal: Reading) => void = () => {}
  onChange: (stat: string) => void = () => {}
  readonly ledger: Ledger
  #totals = new Map<string, number>()
  #byStat = new Map<string, Goal[]>()
  #known = new Map(goals.map((goal) => [goal.id, goal]))

  constructor(ledger: Ledger) {
    this.ledger = ledger
    for (const goal of goals) this.#byStat.set(goal.stat, [...(this.#byStat.get(goal.stat) ?? []), goal])
    ledger.onChange = (stat, before) => this.#moved(stat, before)
  }

  setTotal(id: string, total: number) {
    if (total > 0) this.#totals.set(id, total)
  }

  total(goal: Goal) {
    return goal.id === LAST ? goals.length - 1 : (this.#totals.get(goal.id) ?? goal.total)
  }

  read(goal: Goal): Reading {
    const total = this.total(goal)
    const done = this.ledger.done.includes(goal.id)
    const value = done ? total : Math.min(total, goal.id === LAST ? this.done : this.ledger.value(goal.stat))
    return { ...goal, total, value, done }
  }

  get(id: string) {
    const goal = this.#known.get(id)
    return goal ? this.read(goal) : null
  }

  get list(): Reading[] {
    return goals.map((goal) => this.read(goal))
  }

  get groups(): GroupReading[] {
    const list = this.list
    return groups.map((group) => {
      const own = list.filter((goal) => goal.group === group.id)
      return { ...group, goals: own, done: own.filter((goal) => goal.done).length }
    })
  }

  get done() {
    return this.ledger.done.reduce((sum, id) => sum + (this.#known.has(id) ? 1 : 0), 0)
  }

  doneIn(group: GroupId) {
    return this.ledger.done.reduce((sum, id) => sum + (this.#known.get(id)?.group === group ? 1 : 0), 0)
  }

  settle() {
    for (const goal of goals) this.#check(goal, true)
  }

  grant(id: string) {
    const goal = this.#known.get(id)
    if (goal) this.#finish(goal)
  }

  clear() {
    this.ledger.clear()
    this.onChange('*')
  }

  #moved(stat: string, before: number) {
    const now = this.ledger.value(stat)
    for (const goal of this.#byStat.get(stat) ?? []) {
      if (this.#check(goal)) continue
      if (this.ledger.done.includes(goal.id)) continue
      if (goal.tell?.some((step) => before < step && now >= step)) this.onStep(this.read(goal))
    }
    this.onChange(stat)
  }

  #check(goal: Goal, quiet = false) {
    if (goal.id === LAST || this.ledger.done.includes(goal.id)) return false
    if (this.ledger.value(goal.stat) < this.total(goal)) return false
    this.#finish(goal, quiet)
    return true
  }

  #finish(goal: Goal, quiet = false) {
    if (!this.ledger.finish(goal.id)) return
    if (!quiet) this.onUnlock(this.read(goal))
    if (goal.id !== LAST && this.done >= goals.length - 1) {
      this.ledger.finished = this.ledger.value('minutes')
      this.#finish(this.#known.get(LAST)!, quiet)
    }
  }
}
