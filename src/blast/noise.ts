import type { Vector3 } from 'three/webgpu'
import type { World } from '../world/world'
import { Sounds } from './sound'

const any = (spread: number) => 1 + (Math.random() - 0.5) * spread

export class Noise {
  readonly #world: World
  readonly #sounds: Sounds
  #time = 0
  #boomed = -1
  #lit = -1
  #knocked = -1

  constructor(world: World) {
    this.#world = world
    this.#sounds = new Sounds(() => (world.audio as { scene?: AudioNode | null }).scene)
  }

  update(dt: number) {
    this.#time += dt
    this.#sounds.prepare()
  }

  click(at: Vector3) {
    if (this.#time - this.#lit < 0.05) return
    this.#lit = this.#time
    if (this.#sounds.play('hiss', at, { volume: 1.1, rate: any(0.16), near: 9 })) return
    this.#world.audio.play('tick', { position: at, volume: 1.4, rate: 0.75 * any(0.5), near: 12 })
  }

  boom(at: Vector3, size = 1) {
    if (this.#time - this.#boomed < 0.05) return
    this.#boomed = this.#time
    if (this.#sounds.play('boom', at, { volume: Math.min(2.6, 1.7 * size), rate: any(0.14) / Math.sqrt(Math.max(0.6, size)), near: 20 })) return
    const { audio } = this.#world
    audio.play('thump', { position: at, volume: 1.6 * size, rate: 0.42 * any(0.16), near: 24 })
    audio.play('stone', { position: at, volume: 1.3, rate: 0.48 * any(0.2), near: 22 })
    audio.play('snow', { position: at, volume: 1.1, rate: 0.5 * any(0.2), near: 20 })
  }

  wreck(at: Vector3) {
    if (this.#sounds.play('clang', at, { volume: 1.3, rate: any(0.08), near: 20 })) return
    const { audio } = this.#world
    audio.play('metal', { position: at, volume: 1.5, rate: 0.5 * any(0.1), near: 24 })
    audio.play('glass', { position: at, volume: 1.2, rate: 0.8 * any(0.1), near: 24 })
  }

  pop(at: Vector3) {
    if (this.#sounds.play('boing', at, { volume: 1.3, rate: any(0.08), near: 14 })) return
    this.#world.audio.play('ball', { position: at, volume: 1.3, rate: 1.5 * any(0.1), near: 14 })
  }

  knock(at: Vector3, kind: 'stone' | 'soft' | 'metal' | 'plastic', volume = 0.7, rate = 1) {
    if (this.#time - this.#knocked < 0.09) return
    this.#knocked = this.#time
    this.#world.audio.play(kind, { position: at, volume, rate: rate * any(0.2) })
  }
}
