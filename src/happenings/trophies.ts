import { readStore, writeStore } from '../ui/storage.ts'

export interface Saved {
  won: Record<string, number>
  seen: Record<string, number>
}

const STORE = 'happenings'

const counts = (value: unknown): Record<string, number> => {
  if (!value || typeof value !== 'object') return {}
  return Object.fromEntries(Object.entries(value).filter((pair): pair is [string, number] => typeof pair[1] === 'number' && pair[1] > 0 && Number.isFinite(pair[1])))
}

export class Trophies {
  #saved: Saved

  constructor(saved: Partial<Record<keyof Saved, unknown>> | null = readStore(STORE)) {
    this.#saved = { won: counts(saved?.won), seen: counts(saved?.seen) }
  }

  get seen() {
    return this.#saved.seen
  }

  won(id: string) {
    return this.#saved.won[id] ?? 0
  }

  get wins() {
    return Object.keys(this.#saved.won).length
  }

  watch(id: string) {
    this.#saved.seen[id] = (this.#saved.seen[id] ?? 0) + 1
    this.#save()
  }

  win(id: string) {
    this.#saved.won[id] = this.won(id) + 1
    this.#save()
    return this.won(id)
  }

  erase() {
    this.#saved = { won: {}, seen: {} }
    this.#save()
  }

  #save() {
    writeStore(STORE, this.#saved)
  }
}
