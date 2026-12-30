import type { GameEvents } from '../../types.ts'
import { mix, settle } from '../maths.ts'

export interface Beast {
  readonly about: boolean
  readonly x: number
  readonly y: number
  readonly z: number
  readonly home?: boolean
  readonly name?: string
}

type Listen = { on(name: 'dragon', heard: (tale: GameEvents['dragon']) => void): () => void }

const SWIFT = 6
const EARSHOT = 190
const MOST = 60

export class Dread {
  home = false
  flying = false
  calm = 1e3
  heard = 1e3
  roarX = 0
  roarZ = 0
  x = 0
  y = -1e4
  z = 0
  readonly #beast: () => Beast | null | undefined
  readonly #off: () => void
  readonly #at: { readonly x: number; readonly z: number }
  #pace = 0

  constructor(events: Listen, at: { readonly x: number; readonly z: number }, beast: () => Beast | null | undefined) {
    this.#beast = beast
    this.#at = at
    this.#off = events.on('dragon', ({ act, position }) => {
      if (act !== 'roar') return
      this.heard = 0
      this.roarX = position.x
      this.roarZ = position.z
      if (Math.hypot(position.x - this.#at.x, position.z - this.#at.z) < EARSHOT) this.calm = 0
    })
  }

  step(dt: number) {
    this.calm += dt
    this.heard += dt
    const beast = this.#beast()
    this.home = beast ? (beast.home ?? (beast.about && beast.name === 'home')) : false
    if (!beast?.about || dt <= 0) {
      this.flying = false
      this.y = -1e4
      this.#pace = 0
      return
    }
    const { x, y, z } = beast
    const pace = this.y < -1e3 ? 0 : Math.min(MOST, Math.hypot(x - this.x, y - this.y, z - this.z) / dt)
    this.#pace = mix(this.#pace, pace, settle(4, dt))
    this.x = x
    this.y = y
    this.z = z
    this.flying = this.#pace > SWIFT
  }

  over(x: number, z: number, reach: number) {
    return this.flying && Math.hypot(this.x - x, this.z - z) < reach
  }

  dispose() {
    this.#off()
  }
}
