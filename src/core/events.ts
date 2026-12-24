import type { GameEvents } from '../types'

type Handler<K extends keyof GameEvents> = (payload: GameEvents[K]) => void

export class Events {
  #map = new Map<keyof GameEvents, Set<Handler<any>>>()

  on<K extends keyof GameEvents>(name: K, handler: Handler<K>) {
    let set = this.#map.get(name)
    if (!set) this.#map.set(name, (set = new Set()))
    set.add(handler)
    return () => {
      set.delete(handler)
    }
  }

  emit<K extends keyof GameEvents>(name: K, ...payload: GameEvents[K] extends void ? [] : [GameEvents[K]]) {
    for (const handler of this.#map.get(name) ?? []) handler(payload[0])
  }
}
