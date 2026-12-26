import { readStore, writeStore } from '../ui/storage.ts'

export type Entry = number | string[]

interface Saved {
  version: 2
  entries: Record<string, Entry>
  done: string[]
  finished: number
}

export interface Store {
  read(): unknown
  write(value: unknown): void
}

const NAME = 'achievements'
const REST = 4

const browser: Store = { read: () => readStore(NAME), write: (value) => writeStore(NAME, value) }

const clean = (value: unknown): Entry | null => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value
  if (Array.isArray(value)) return [...new Set(value.filter((item): item is string => typeof item === 'string'))]
  return null
}

const OLD: Record<string, [name: string, scale: number]> = { lap: ['laps', 1], leap: ['leap', 25], tour: ['tour', 1], gallery: ['gallery', 1], trail: ['trail', 1], gems: ['gems', 1], gift: ['gift', 1], goal: ['goal', 1], strike: ['strike', 1], splash: ['splash', 1], horn: ['horn', 1], photo: ['photo', 1] }

function revive(value: unknown): Saved {
  const saved: Saved = { version: 2, entries: {}, done: [], finished: 0 }
  if (!value || typeof value !== 'object') return saved
  const known = value as Partial<Saved> & Record<string, unknown>
  if (known.version === 2) {
    for (const [name, entry] of Object.entries(known.entries ?? {})) {
      const kept = clean(entry)
      if (kept !== null) saved.entries[name] = kept
    }
    if (Array.isArray(known.done)) saved.done = clean(known.done) as string[]
    if (typeof known.finished === 'number') saved.finished = known.finished
    return saved
  }
  for (const [name, [stat, scale]] of Object.entries(OLD)) {
    const kept = clean(known[name])
    if (kept !== null) saved.entries[stat] = typeof kept === 'number' ? kept * scale : kept
  }
  return saved
}

export class Ledger {
  onChange: (stat: string, before: number) => void = () => {}
  #saved: Saved
  #store: Store
  #dirty = false
  #age = 0

  constructor(store: Store = browser) {
    this.#store = store
    this.#saved = revive(store.read())
  }

  value(stat: string) {
    const entry = this.#saved.entries[stat]
    return Array.isArray(entry) ? entry.length : (entry ?? 0)
  }

  items(stat: string): readonly string[] {
    const entry = this.#saved.entries[stat]
    return Array.isArray(entry) ? entry : []
  }

  has(stat: string, item: string) {
    return this.items(stat).includes(item)
  }

  add(stat: string, amount = 1) {
    if (amount > 0) this.#set(stat, this.value(stat) + amount)
  }

  reach(stat: string, value: number) {
    if (value > this.value(stat)) this.#set(stat, value)
  }

  mark(stat: string, item: string) {
    if (this.has(stat, item)) return false
    this.#set(stat, [...this.items(stat), item])
    return true
  }

  get done(): readonly string[] {
    return this.#saved.done
  }

  finish(id: string) {
    if (this.#saved.done.includes(id)) return false
    this.#saved.done.push(id)
    this.#dirty = true
    this.#age = REST
    return true
  }

  get finished() {
    return this.#saved.finished
  }

  set finished(minutes: number) {
    this.#saved.finished = minutes
    this.#dirty = true
  }

  update(dt: number) {
    this.#age += dt
    if (this.#dirty && this.#age > REST) this.flush()
  }

  flush() {
    if (!this.#dirty) return
    this.#dirty = false
    this.#age = 0
    this.#store.write(this.#saved)
  }

  clear() {
    this.#saved = { version: 2, entries: {}, done: [], finished: 0 }
    this.#dirty = true
    this.flush()
  }

  #set(stat: string, value: Entry) {
    const before = this.value(stat)
    this.#saved.entries[stat] = value
    this.#dirty = true
    this.onChange(stat, before)
  }
}
